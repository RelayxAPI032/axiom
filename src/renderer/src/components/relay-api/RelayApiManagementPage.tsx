import { useRef, useState } from 'react'
import { Compass, Info, Loader2, Lock, Plus, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { showOnboardingFromRenderer } from '@/components/onboarding/show-onboarding-event'
import {
  SettingsBadge,
  SettingsSegmentedControl
} from '@/components/settings/form-controls/SettingsFormControls'
import { DeleteRelayKeyDialog } from '@/components/settings/relay-keys/RelayKeySlots'
import { useRelayKeysState } from '@/components/settings/relay-keys/use-relay-keys-state'
import { Button } from '@/components/ui/button'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import {
  LOCKED_RELAY_ORIGIN,
  RELAY_CHANNEL_ENDPOINTS,
  type RelayChannelMode,
  type RelayKeySlotPublic
} from '../../../../shared/relay-keys'
import { RelayApiAgentBar } from './RelayApiAgentBar'
import { RelayApiLocalCard, useRelayApiLocalScan } from './RelayApiLocalCard'
import { RelayApiProfileCard } from './RelayApiProfileCard'
import { RelayApiProfileDialog, type RelayApiProfileEditor } from './RelayApiProfileDialog'
import { RELAY_API_TABS, type RelayApiTabId } from './relay-api-agents'

export default function RelayApiManagementPage(): React.JSX.Element {
  const t = useTranslate()
  return isWebClientLocation() ? (
    <section className="space-y-2 p-6">
      <h1 className="text-lg font-semibold">RelayX API</h1>
      <p className="text-sm text-muted-foreground">
        {t('relayKeys.desktopOnly', 'Manage relay API keys in the Axiom desktop app.')}
      </p>
    </section>
  ) : (
    <DesktopRelayApiManagementPage />
  )
}

function DesktopRelayApiManagementPage(): React.JSX.Element {
  const t = useTranslate()
  const mounted = useMountedRef()
  const { state, loading, error, reload } = useRelayKeysState()
  const { report, scanning, scanFailed, rescan } = useRelayApiLocalScan()
  const [selected, setSelected] = useState<RelayApiTabId>('global')
  const [importingAgent, setImportingAgent] = useState<RelayApiTabId | null>(null)
  const [updatingMode, setUpdatingMode] = useState(false)
  const [noticeDismissed, setNoticeDismissed] = useState(false)
  const [editor, setEditor] = useState<RelayApiProfileEditor | null>(null)
  const [deleting, setDeleting] = useState<RelayKeySlotPublic | null>(null)
  const dialogTrigger = useRef<HTMLElement | null>(null)
  const addButton = useRef<HTMLButtonElement | null>(null)

  const tab = RELAY_API_TABS.find(({ id }) => id === selected) ?? RELAY_API_TABS[0]
  const agentName = t(tab.labelKey, tab.fallbackLabel)
  const channel = tab.channel === 'global' ? null : state?.channels[tab.channel]
  const endpoint = tab.channel === 'global' ? null : RELAY_CHANNEL_ENDPOINTS[tab.channel]
  const lockedEndpoint = endpoint?.officialBaseUrl ?? LOCKED_RELAY_ORIGIN
  const snapshot = report?.agents.find(({ agentId }) => agentId === tab.localInspectAgentId)
  const canSave = state?.encryptionAvailable === true
  const slots = tab.channel === 'global' ? state?.globalSlots : channel?.slots
  const activeSlotId = tab.channel === 'global' ? state?.globalActiveSlotId : channel?.activeSlotId
  const activeGlobal = state?.globalSlots.find(({ id }) => id === state.globalActiveSlotId)
  const routingLabel = t('relayApi.routing.label', 'Profile routing')

  async function importKey(): Promise<void> {
    if (!snapshot?.canImportKey || importingAgent || !canSave) {
      return
    }
    setImportingAgent(tab.id)
    try {
      await window.api.relayKeys.importLocalKey({
        agentId: snapshot.agentId,
        targetChannel: tab.channel
      })
      toast.success(t('relayApi.local.imported', 'Local key imported'))
    } catch {
      toast.error(t('relayApi.local.importFailed', 'Could not import the local key. Try again.'))
    } finally {
      if (mounted.current) {
        setImportingAgent(null)
      }
    }
  }

  async function changeMode(mode: RelayChannelMode): Promise<void> {
    if (!channel || channel.mode === mode || updatingMode) {
      return
    }
    setUpdatingMode(true)
    try {
      await window.api.relayKeys.setChannelMode(channel.channel, mode)
    } catch {
      toast.error(t('relayApi.routing.failed', 'Could not change profile routing. Try again.'))
    } finally {
      if (mounted.current) {
        setUpdatingMode(false)
      }
    }
  }

  function rememberDialogTrigger(): void {
    const active = document.activeElement
    dialogTrigger.current = active instanceof HTMLElement ? active : null
  }

  function restoreDialogFocus(event: Event): void {
    const trigger = dialogTrigger.current
    const target = trigger?.isConnected ? trigger : addButton.current
    if (target) {
      event.preventDefault()
      target.focus()
    }
  }

  function openEditor(slot?: RelayKeySlotPublic): void {
    rememberDialogTrigger()
    setEditor({ channel: tab.channel, lockedEndpoint, slot, activate: !slot && !activeSlotId })
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold">RelayX API</h1>
          <SettingsBadge tone="muted">
            <Lock className="size-3" aria-hidden="true" />
            {t('relayApi.locked', 'Locked')}
            <span className="font-mono">{LOCKED_RELAY_ORIGIN}</span>
          </SettingsBadge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={scanning} onClick={rescan}>
            <RefreshCw className={scanning ? 'size-4 animate-spin' : 'size-4'} aria-hidden="true" />
            {t('relayApi.actions.scan', 'Scan Local')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void showOnboardingFromRenderer()}
          >
            <Compass className="size-4" aria-hidden="true" />
            {t('relayApi.actions.wizard', 'Setup Wizard')}
          </Button>
          <Button
            ref={addButton}
            type="button"
            size="sm"
            disabled={!canSave}
            onClick={() => openEditor()}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t('relayApi.actions.add', 'Add Profile')}
          </Button>
        </div>
      </header>
      <RelayApiAgentBar selected={selected} state={state} onSelect={setSelected} />
      <div className="scrollbar-sleek flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-4">
          <section className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h2 className="text-base font-semibold">{agentName}</h2>
              <p className="flex items-start gap-1.5 font-mono text-xs text-muted-foreground wrap-anywhere">
                <Lock className="size-3.5 shrink-0" aria-hidden="true" />
                {endpoint
                  ? new URL(endpoint.officialPathSuffix, lockedEndpoint).href
                  : lockedEndpoint}
              </p>
            </div>
            {channel ? (
              <SettingsSegmentedControl<RelayChannelMode>
                ariaLabel={routingLabel}
                value={channel.mode}
                onChange={(mode) => void changeMode(mode)}
                size="sm"
                wrap
                options={[
                  {
                    value: 'inherit-global',
                    label: t('relayApi.routing.global', 'Follow Global'),
                    disabled: updatingMode
                  },
                  {
                    value: 'override',
                    label: t('relayApi.routing.dedicated', 'Dedicated Profile'),
                    disabled: updatingMode
                  }
                ]}
              />
            ) : null}
          </section>
          {noticeDismissed ? null : (
            <div className="flex items-center gap-2 rounded-lg border border-status-warning-border bg-muted/40 px-3 py-2">
              <Info className="size-4 shrink-0 text-status-warning" aria-hidden="true" />
              <p className="flex-1 text-xs text-foreground">
                {tab.id === 'global'
                  ? t(
                      'relayApi.restart.global',
                      'Open a new chat or terminal tab to use key and model changes. Existing sessions keep their previous configuration.'
                    )
                  : t(
                      'relayApi.restart.agent',
                      'Open a new chat or terminal tab to use key and model changes. Open {{agent}} sessions keep their previous configuration.',
                      { agent: agentName }
                    )}
              </p>
              <Button
                type="button"
                variant="ghost-muted"
                size="icon-xs"
                aria-label={t('relayApi.restart.dismiss', 'Dismiss notice')}
                onClick={() => setNoticeDismissed(true)}
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          )}
          {scanFailed ? (
            <p role="alert" className="text-xs text-destructive">
              {t('relayApi.local.scanFailed', 'Could not scan local configuration. Try again.')}
            </p>
          ) : null}
          {tab.localInspectAgentId || tab.id === 'global' ? (
            <RelayApiLocalCard
              snapshot={snapshot}
              detectedAgents={
                tab.id === 'global'
                  ? report?.agents.filter(({ configured }) => configured)
                  : undefined
              }
              checked={Boolean(report)}
              scanning={scanning}
              importing={importingAgent === tab.id}
              canSave={canSave && importingAgent === null}
              onImport={() => void importKey()}
              onSelectAgent={(agentId) => setSelected(agentId)}
            />
          ) : null}
          {loading ? (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {t('relayApi.profile.loading', 'Loading profiles…')}
            </p>
          ) : null}
          {error ? (
            <div className="flex flex-wrap items-center gap-2">
              <p role="alert" className="text-xs text-destructive">
                {t('relayApi.profile.loadFailed', 'Could not load profiles.')}
              </p>
              <Button type="button" variant="outline" size="xs" onClick={reload}>
                {t('relayKeys.retry', 'Try again')}
              </Button>
            </div>
          ) : null}
          {state && !canSave ? (
            <p role="status" className="text-xs text-muted-foreground">
              {t(
                'relayKeys.endpoint.encryptionHint',
                'Enable your system’s secure storage to save keys.'
              )}
            </p>
          ) : null}
          {channel?.mode === 'inherit-global' ? (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm font-medium">
                  {t('relayApi.routing.inherited', 'Global profile')}
                </h3>
                <p className="text-xs text-muted-foreground wrap-anywhere">
                  {activeGlobal
                    ? `${activeGlobal.label} · ${activeGlobal.maskedKey}`
                    : t('relayApi.routing.noGlobal', 'No global profile is active.')}
                </p>
                {slots?.length ? (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      'relayApi.routing.savedDedicated',
                      'Switch to Dedicated Profile to view saved profiles.'
                    )}
                  </p>
                ) : null}
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setSelected('global')}
              >
                {t('relayApi.routing.viewGlobal', 'View global profiles')}
              </Button>
            </section>
          ) : slots ? (
            <section className="space-y-2">
              <h3 className="text-sm font-medium">{t('relayApi.profile.title', 'Profiles')}</h3>
              {slots.length ? (
                slots.map((slot) => (
                  <RelayApiProfileCard
                    key={slot.id}
                    slot={slot}
                    agentId={tab.agentId}
                    officialBaseUrl={lockedEndpoint}
                    active={slot.id === activeSlotId}
                    canEdit={canSave}
                    onEdit={() => openEditor(slot)}
                    onDelete={() => {
                      rememberDialogTrigger()
                      setDeleting(slot)
                    }}
                  />
                ))
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card p-4">
                  <p className="text-sm text-muted-foreground">
                    {t('relayApi.profile.empty', 'No profiles saved')}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={!canSave}
                    onClick={() => openEditor()}
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    {t('relayApi.actions.add', 'Add Profile')}
                  </Button>
                </div>
              )}
            </section>
          ) : null}
        </div>
      </div>
      {editor ? (
        <RelayApiProfileDialog
          editor={editor}
          onClose={() => setEditor(null)}
          onCloseAutoFocus={restoreDialogFocus}
        />
      ) : null}
      {deleting ? (
        <DeleteRelayKeyDialog
          slot={deleting}
          onClose={() => setDeleting(null)}
          onCloseAutoFocus={restoreDialogFocus}
        />
      ) : null}
    </div>
  )
}
