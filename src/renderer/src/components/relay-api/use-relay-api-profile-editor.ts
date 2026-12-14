import { useId, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { useRelayConnectionTest } from '@/components/settings/relay-keys/use-relay-connection-test'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { MAX_RELAY_MODELS } from '../../../../shared/relay-keys/relay-keys-validation'
import {
  LOCKED_RELAY_ORIGIN,
  RELAY_CHANNEL_ENDPOINTS,
  type RelayChannelId,
  type RelayKeySlotPublic,
  type RelayReasoningEffort
} from '../../../../shared/relay-keys'
import {
  createRelayApiModelDraft,
  parseRelayTokens,
  relayApiModelIsValid,
  serializeRelayApiModel
} from './relay-api-model-draft'

export type RelayApiProfileEditor = {
  channel: RelayChannelId
  slot?: RelayKeySlotPublic
  activate?: boolean
  active?: boolean
  agentName?: string
}

export function useRelayApiProfileEditor(editor: RelayApiProfileEditor, onClose: () => void) {
  const { channel, slot, activate, active } = editor
  const id = useId()
  const t = useTranslate()
  const mounted = useMountedRef()
  const test = useRelayConnectionTest()
  const requestInFlight = useRef(false)
  const isCodex = channel === 'codex'
  const agentName = editor.agentName ?? RELAY_CHANNEL_ENDPOINTS[channel].label
  const [label, setLabel] = useState(slot?.label ?? 'RelayX API')
  const [key, setKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [website, setWebsite] = useState(slot?.website ?? LOCKED_RELAY_ORIGIN)
  const [note, setNote] = useState(slot?.note ?? '')
  const [defaultModel, setDefaultModel] = useState(slot?.defaultModel ?? '')
  const [context, setContext] = useState(slot?.contextWindow?.toString() ?? '')
  const [output, setOutput] = useState(slot?.maxOutputTokens?.toString() ?? '')
  const [reasoning, setReasoning] = useState<RelayReasoningEffort | 'default'>(
    slot?.reasoningEffort ?? 'default'
  )
  const [models, setModels] = useState(
    () =>
      slot?.codexModels?.map(createRelayApiModelDraft) ??
      (slot?.defaultModel
        ? [
            createRelayApiModelDraft({
              model: slot.defaultModel,
              contextWindow: slot.contextWindow,
              defaultReasoningLevel: slot.reasoningEffort ?? 'high'
            })
          ]
        : [])
  )
  const [validateForm, setValidateForm] = useState(false)
  const [validateKey, setValidateKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [modelListError, setModelListError] = useState(false)
  const [modelListStatus, setModelListStatus] = useState<string | null>(null)
  const [saveError, setSaveError] = useState(false)
  const apiKey = key.trim()
  const invalidKey = apiKey ? !/^[!-~]+$/.test(apiKey) || apiKey.length > 8192 : !slot
  const keyError = validateKey && invalidKey
  const contextWindow = parseRelayTokens(context)
  const maxOutputTokens = parseRelayTokens(output)
  const invalidContext =
    Boolean(context.trim()) && (contextWindow === null || contextWindow > 10000000)
  const invalidOutput =
    Boolean(output.trim()) && (maxOutputTokens === null || maxOutputTokens > 2000000)
  const busy = saving || loadingModels || test.pending
  const modelLimitReached = models.length >= MAX_RELAY_MODELS
  const invalidWebsite = website.trim() !== '' && !isHttpWebsite(website.trim())
  const revealLabel = showKey
    ? t('relayApi.editor.hideKey', 'Hide API key')
    : t('relayApi.editor.showKey', 'Show API key')

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy || requestInFlight.current) {
      return
    }
    setValidateForm(true)
    setValidateKey(true)
    if (
      !label.trim() ||
      invalidKey ||
      invalidWebsite ||
      (isCodex
        ? models.some((model) => !relayApiModelIsValid(model))
        : invalidContext || invalidOutput)
    ) {
      const form = event.currentTarget
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    requestInFlight.current = true
    setSaving(true)
    setSaveError(false)
    try {
      await window.api.relayKeys.upsertSlot({
        id: slot?.id,
        channel,
        label: label.trim(),
        apiKey: apiKey || undefined,
        activate,
        website: website.trim() || null,
        note: note.trim() || null,
        ...(isCodex
          ? {
              codexModels: models.map(serializeRelayApiModel),
              defaultModel: null,
              contextWindow: null,
              reasoningEffort: null
            }
          : {
              defaultModel: defaultModel.trim() || null,
              contextWindow,
              maxOutputTokens,
              reasoningEffort: reasoning === 'default' ? null : reasoning
            })
      })
      toast.success(t('relayApi.editor.saved', 'Profile saved'))
      if (mounted.current) {
        onClose()
      }
    } catch {
      if (mounted.current) {
        setSaveError(true)
        setSaving(false)
      }
    } finally {
      requestInFlight.current = false
    }
  }

  function testKey(): void {
    setValidateKey(true)
    if (!busy && !invalidKey) {
      void test.run(apiKey ? { channel, rawApiKey: apiKey } : { channel, slotId: slot?.id })
    }
  }

  async function fetchModels(): Promise<void> {
    setValidateKey(true)
    if (busy || invalidKey || requestInFlight.current) {
      return
    }
    requestInFlight.current = true
    setLoadingModels(true)
    setModelListError(false)
    setModelListStatus(null)
    try {
      const result = await window.api.relayKeys.listModels(
        apiKey ? { channel, rawApiKey: apiKey } : { channel, slotId: slot?.id }
      )
      if (!mounted.current) {
        return
      }
      const names = [...new Set(result.map((name) => name.trim()).filter(Boolean))]
      setModels((current) => {
        const existing = new Set(current.map(({ model }) => model.trim()))
        return [
          ...current,
          ...names
            .filter((name) => !existing.has(name))
            .slice(0, Math.max(0, MAX_RELAY_MODELS - current.length))
            .map((model) => createRelayApiModelDraft({ model }))
        ]
      })
      setModelListStatus(
        names.length
          ? t(
              'relayApi.editor.modelsFetched',
              '{{count}} models returned. Your existing settings were kept.',
              { count: names.length }
            )
          : t(
              'relayApi.editor.noModelsReturned',
              'The provider returned no models. You can add a model manually.'
            )
      )
    } catch {
      if (mounted.current) {
        setModelListError(true)
      }
    } finally {
      requestInFlight.current = false
      if (mounted.current) {
        setLoadingModels(false)
      }
    }
  }

  async function copyKey(): Promise<void> {
    if (!apiKey) {
      return
    }
    try {
      await window.api.ui.writeClipboardText(apiKey)
      toast.success(t('relayApi.editor.copied', 'API key copied'))
    } catch {
      toast.error(t('relayApi.editor.copyFailed', 'Could not copy the API key.'))
    }
  }

  return {
    id,
    t,
    slot,
    active,
    isCodex,
    agentName,
    label,
    setLabel,
    key,
    setKey,
    showKey,
    setShowKey,
    website,
    setWebsite,
    note,
    setNote,
    defaultModel,
    setDefaultModel,
    context,
    setContext,
    output,
    setOutput,
    reasoning,
    setReasoning,
    models,
    setModels,
    validateForm,
    saving,
    loadingModels,
    modelListError,
    setModelListError,
    modelListStatus,
    setModelListStatus,
    modelLimitReached,
    saveError,
    apiKey,
    keyError,
    invalidContext,
    invalidOutput,
    invalidWebsite,
    busy,
    revealLabel,
    test,
    save,
    testKey,
    fetchModels,
    copyKey
  }
}

export type RelayApiProfileState = ReturnType<typeof useRelayApiProfileEditor>

function isHttpWebsite(value: string): boolean {
  try {
    const url = new URL(value)
    return value.length <= 2048 && (url.protocol === 'https:' || url.protocol === 'http:')
  } catch {
    return false
  }
}
