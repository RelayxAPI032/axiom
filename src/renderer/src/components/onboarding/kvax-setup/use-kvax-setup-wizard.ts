import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { toast } from 'sonner'
import { openRelayKeysSettings } from '@/components/settings/relay-keys/relay-keys-navigation'
import { useRelayConnectionTest } from '@/components/settings/relay-keys/use-relay-connection-test'
import { useRelayKeysState } from '@/components/settings/relay-keys/use-relay-keys-state'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { addAppKeyListener, removeAppKeyListener } from '@/lib/keyboard/app-keyboard-router'
import { isScreenSubmitShortcut } from '@/lib/keyboard/screen-submit-shortcut'
import { isEditableTarget } from '@/lib/text-input/focus/editable-target'
import { getLocalAgentPreflightContext } from '@/runtime/hosts/preflight/local-preflight-context'
import { localAgentInventoryContextKey } from '@/runtime/hosts/preflight/local-preflight-context-key'
import { useAppStore } from '@/store'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import { resolveRelayChannelForAgent } from '../../../../../shared/relay-keys/relay-endpoint-config'
import {
  ONBOARDING_FINAL_STEP,
  ONBOARDING_FLOW_VERSION
} from '../../../../../shared/onboarding/onboarding-defaults'
import type { OnboardingState } from '../../../../../shared/onboarding/onboarding-state-types'
import { KVAX_SETUP_AGENTS } from './kvax-agent-install-catalog'

export type KvaxSetupStep = 0 | 1
type Action = 'preferences' | 'save-key' | 'finish' | 'skip' | 'key-settings'

const NATIVE_AGENT_CONTEXT = localAgentInventoryContextKey(undefined)

export function useKvaxSetupWizard(
  onboarding: OnboardingState,
  onOnboardingChange: (state: OnboardingState) => void
) {
  const t = useTranslate()
  const settings = useAppStore((state) => state.settings)
  const updateSettingsOrThrow = useAppStore((state) => state.updateSettingsOrThrow)
  const detectedAgentIds = useAppStore((state) => state.detectedAgentIds)
  const nativeAgentIds = useAppStore(
    (state) => state.localDetectedAgentIdsByContext[NATIVE_AGENT_CONTEXT]
  )
  const detectingInStore = useAppStore(
    (state) =>
      state.isDetectingAgents ||
      state.isRefreshingAgents ||
      state.isDetectingLocalAgentsByContext[NATIVE_AGENT_CONTEXT] === true
  )
  const { state: relayState, loading: relayLoading } = useRelayKeysState()
  const connectionTest = useRelayConnectionTest()
  const mounted = useMountedRef()
  const previousStep = useRef<KvaxSetupStep | null>(null)
  const agentDetection = useRef<Promise<void> | undefined>(undefined)
  const actionInProgress = useRef(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [checkingAgents, setCheckingAgents] = useState(true)
  const [step, setStep] = useState<KvaxSetupStep>(onboarding.lastCompletedStep >= 1 ? 1 : 0)
  const [agentChoice, setAgentChoice] = useState<TuiAgent | null>(null)
  const [surfaceChoice, setSurfaceChoice] = useState<'chat' | 'terminal' | null>(null)
  const [apiKeyDraft, setApiKeyDraft] = useState('')
  const [labelDraft, setLabelDraft] = useState('')
  const [action, setAction] = useState<Action | null>(null)
  const [languagePickerOpen, setLanguagePickerOpen] = useState(false)
  const [skipConfirmOpen, setSkipConfirmOpen] = useState(false)

  const detectedSet = new Set([...(detectedAgentIds ?? []), ...(nativeAgentIds ?? [])])
  const firstDetected = KVAX_SETUP_AGENTS.find(({ id }) => detectedSet.has(id))
  const configuredAgent = settings?.defaultTuiAgent
  const selectedAgent =
    agentChoice ??
    firstDetected?.id ??
    (configuredAgent && configuredAgent !== 'blank' ? configuredAgent : 'claude')
  const agentSurface = surfaceChoice ?? settings?.agentDefaultSurface ?? 'chat'
  const relayChannel = resolveRelayChannelForAgent(selectedAgent)
  const busy = action !== null || connectionTest.pending
  const isDetecting = checkingAgents || detectingInStore

  const checkAgents = useCallback(
    (userInitiated: boolean): void => {
      setCheckingAgents(true)
      const request = (agentDetection.current ?? Promise.resolve())
        .then(async () => {
          const state = useAppStore.getState()
          const key = localAgentInventoryContextKey(getLocalAgentPreflightContext(state))
          const options = { wakeWslDistro: true, userInitiated }
          const refreshes = [state.refreshDetectedAgents(undefined, options)]
          if (key !== NATIVE_AGENT_CONTEXT) {
            refreshes.push(state.refreshNativeDetectedAgents())
          }
          await Promise.allSettled(refreshes)
        })
        .catch(() => undefined)
      agentDetection.current = request
      void request.then(() => {
        if (mounted.current && agentDetection.current === request) {
          setCheckingAgents(false)
        }
      })
    },
    [mounted]
  )

  useEffect(() => {
    const lastStep = previousStep.current
    if (lastStep !== step && lastStep !== null) {
      headingRef.current?.focus({ preventScroll: true })
    }
    if (lastStep !== step && (lastStep === null || step === 0)) {
      checkAgents(false)
    }
    previousStep.current = step
  }, [checkAgents, step])

  function requestSkipConfirmation(): void {
    if (!busy && !actionInProgress.current && !skipConfirmOpen && !languagePickerOpen) {
      setSkipConfirmOpen(true)
    }
  }

  async function runAction(kind: Action, work: () => Promise<boolean>): Promise<boolean> {
    if (actionInProgress.current || connectionTest.pending) {
      return false
    }
    actionInProgress.current = true
    setAction(kind)
    try {
      return await work()
    } finally {
      actionInProgress.current = false
      if (mounted.current) {
        setAction(null)
      }
    }
  }

  async function handleNextFromAgentStep(): Promise<void> {
    await runAction('preferences', async () => {
      try {
        await updateSettingsOrThrow({
          defaultTuiAgent: selectedAgent,
          agentDefaultSurface: agentSurface
        })
        const nextState = await window.api.onboarding.update({
          flowVersion: ONBOARDING_FLOW_VERSION,
          lastCompletedStep: 1
        })
        onOnboardingChange(nextState)
        setStep(1)
        return true
      } catch {
        toast.error(
          t('kvaxSetup.errors.preferences', 'Could not save your agent preferences. Try again.')
        )
        return false
      }
    })
  }

  async function saveKey({ testAfterSave }: { testAfterSave: boolean }): Promise<boolean> {
    const apiKey = apiKeyDraft.trim()
    if (!apiKey) {
      return false
    }
    connectionTest.reset()
    try {
      const next = await window.api.relayKeys.upsertSlot({
        channel: relayChannel,
        label: labelDraft.trim() || t('kvaxSetup.relay.defaultLabel', 'Default'),
        apiKey,
        activate: true
      })
      setApiKeyDraft('')
      setLabelDraft('')
      toast.success(t('relayKeys.dialog.saved', 'API key saved'))
      if (testAfterSave) {
        await connectionTest.run({
          channel: relayChannel,
          slotId: next.channels[relayChannel].activeSlotId ?? undefined
        })
      }
      return true
    } catch {
      toast.error(t('relayKeys.dialog.saveFailed', 'Could not save this API key. Try again.'))
      return false
    }
  }

  async function closeWizard(outcome: 'completed' | 'dismissed'): Promise<boolean> {
    const dismissed = outcome === 'dismissed'
    try {
      const nextState = await window.api.onboarding.update({
        flowVersion: ONBOARDING_FLOW_VERSION,
        closedAt: Date.now(),
        outcome,
        lastCompletedStep: dismissed ? step : ONBOARDING_FINAL_STEP,
        checklist: {
          ...onboarding.checklist,
          dismissed,
          ...(dismissed ? {} : { choseAgent: selectedAgent !== null })
        }
      })
      onOnboardingChange(nextState)
      return true
    } catch {
      toast.error(t('kvaxSetup.errors.close', 'Could not close setup. Try again.'))
      return false
    }
  }

  async function handleFinish(): Promise<void> {
    await runAction('finish', async () => {
      if (apiKeyDraft.trim() && !(await saveKey({ testAfterSave: false }))) {
        return false
      }
      return closeWizard('completed')
    })
  }

  function handleOpenFullKeySettings(): void {
    void runAction('key-settings', async () => {
      if (!(await closeWizard('completed'))) {
        return false
      }
      openRelayKeysSettings()
      return true
    })
  }

  function handleConfirmSkip(): void {
    setSkipConfirmOpen(false)
    void runAction('skip', () => closeWizard('dismissed'))
  }

  const handleScreenSubmit = useEffectEvent((event: KeyboardEvent) => {
    if (
      !settings ||
      busy ||
      (step === 0 && isDetecting) ||
      skipConfirmOpen ||
      languagePickerOpen ||
      event.defaultPrevented ||
      event.repeat ||
      isEditableTarget(event.target) ||
      !isScreenSubmitShortcut(event)
    ) {
      return
    }
    event.preventDefault()
    void (step === 0 ? handleNextFromAgentStep() : handleFinish())
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => handleScreenSubmit(event)
    addAppKeyListener('keydown', onKeyDown)
    return () => removeAppKeyListener('keydown', onKeyDown)
  }, [])

  return {
    settings,
    headingRef,
    step,
    setStep,
    detectedSet,
    isDetecting,
    selectedAgent,
    relayChannel,
    setAgentChoice,
    agentSurface,
    setSurfaceChoice,
    apiKeyDraft,
    setApiKeyDraft,
    labelDraft,
    setLabelDraft,
    savingKey: action === 'save-key' || (action === 'finish' && Boolean(apiKeyDraft.trim())),
    busy,
    relayState,
    relayLoading,
    connectionTest,
    languagePickerOpen,
    setLanguagePickerOpen,
    skipConfirmOpen,
    setSkipConfirmOpen,
    redetect: () => checkAgents(true),
    requestSkipConfirmation,
    handleNextFromAgentStep,
    handleSaveKey: (options: { testAfterSave: boolean }) =>
      runAction('save-key', () => saveKey(options)),
    handleFinish,
    handleOpenFullKeySettings,
    handleConfirmSkip
  }
}
