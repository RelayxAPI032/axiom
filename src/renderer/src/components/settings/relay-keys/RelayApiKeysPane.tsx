import { useRef, useState } from 'react'
import { Circle, Compass, Loader2, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { showOnboardingFromRenderer } from '@/components/onboarding/show-onboarding-event'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import {
  RELAY_CHANNEL_ENDPOINTS,
  RELAY_PROVIDER_CHANNEL_IDS,
  type RelayChannelId,
  type RelayChannelMode,
  type RelayChannelPublicState,
  type RelayKeySlotPublic,
  type RelayKeysPublicState
} from '../../../../../shared/relay-keys'
import {
  SettingsBadge,
  SettingsRow,
  SettingsSegmentedControl
} from '../form-controls/SettingsFormControls'
import {
  SettingsGroup,
  SettingsGroupNestedRows,
  SettingsGroupSubsection
} from '../section-layout/SettingsGroup'
import { RelayConnectionButton } from './RelayConnectionFeedback'
import { RelayKeySlotDialog } from './RelayKeySlotDialog'
import { AddRelayKeyButton, DeleteRelayKeyDialog, RelayKeySlots } from './RelayKeySlots'
import { getRelayChannelLabels } from './relay-keys-search'
import { useRelayKeysState } from './use-relay-keys-state'

type SlotEditor = { channel: RelayChannelId; slot?: RelayKeySlotPublic }

type SlotActions = {
  onAdd: (channel: RelayChannelId) => void
  onEdit: (slot: RelayKeySlotPublic) => void
  onDelete: (slot: RelayKeySlotPublic) => void
}

const OFFICIAL_PATHS = [
  ...new Set(Object.values(RELAY_CHANNEL_ENDPOINTS).map((spec) => spec.officialPathSuffix))
]

function RelayEndpointGroup({
  state,
  activeGlobal
}: {
  state: RelayKeysPublicState
  activeGlobal: RelayKeySlotPublic | undefined
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <SettingsGroup
      title={t('relayKeys.endpoint.title', 'Locked relay endpoint')}
      description={t(
        'relayKeys.endpoint.description',
        'The relay host is fixed. Each channel uses its official protocol path.'
      )}
      action={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void showOnboardingFromRenderer()}
        >
          <Compass className="size-3.5" aria-hidden="true" />
          {t('kvaxSetup.actions.openWizard', 'Setup wizard')}
        </Button>
      }
      wrapAction
    >
      <SettingsRow
        label={
          <>
            <Lock className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="font-mono text-xs wrap-anywhere">{state.lockedOrigin}</span>
          </>
        }
        labelAccessory={<SettingsBadge>{t('relayKeys.endpoint.locked', 'Locked')}</SettingsBadge>}
        description={
          <span className="flex flex-wrap gap-x-3 gap-y-1">
            {OFFICIAL_PATHS.map((path) => (
              <span key={path} className="font-mono text-xs wrap-anywhere">
                {path}
              </span>
            ))}
          </span>
        }
        control={
          <RelayConnectionButton
            key={activeGlobal ? `${activeGlobal.id}:${activeGlobal.updatedAt}` : 'none'}
            channel="global"
            disabled={!activeGlobal}
          />
        }
      />
      <SettingsRow
        label={t('relayKeys.endpoint.encryption', 'Key storage encryption')}
        description={
          state.encryptionAvailable
            ? undefined
            : t(
                'relayKeys.endpoint.encryptionHint',
                'Enable your system’s secure storage to save keys.'
              )
        }
        control={
          state.encryptionAvailable ? (
            <SettingsBadge>
              {t('relayKeys.endpoint.secureStorage', 'DPAPI / SafeStorage')}
            </SettingsBadge>
          ) : (
            <SettingsBadge tone="muted" className="text-destructive">
              {t('relayKeys.endpoint.encryptionUnavailable', 'Unavailable')}
            </SettingsBadge>
          )
        }
      />
    </SettingsGroup>
  )
}

function RelayChannelPanel({
  channel,
  channelName,
  activeGlobal,
  actions
}: {
  channel: RelayChannelPublicState
  channelName: string
  activeGlobal: RelayKeySlotPublic | undefined
  actions: SlotActions
}): React.JSX.Element {
  const t = useTranslate()
  const mounted = useMountedRef()
  const [updatingMode, setUpdatingMode] = useState(false)
  const keySource = t('relayKeys.channels.keySource', 'Key source')
  const activeKey =
    channel.mode === 'inherit-global'
      ? activeGlobal
      : channel.slots.find((slot) => slot.id === channel.activeSlotId)
  const endpoint = new URL(channel.officialPathSuffix, channel.officialBaseUrl).href

  async function changeMode(mode: RelayChannelMode): Promise<void> {
    if (mode === channel.mode || updatingMode) {
      return
    }
    setUpdatingMode(true)
    try {
      await window.api.relayKeys.setChannelMode(channel.channel, mode)
    } catch {
      toast.error(t('relayKeys.channels.modeFailed', 'Could not change the key source. Try again.'))
    } finally {
      if (mounted.current) {
        setUpdatingMode(false)
      }
    }
  }

  return (
    <>
      <SettingsRow
        label={t('relayKeys.channels.officialEndpoint', 'Official endpoint')}
        description={
          <span className="flex flex-col gap-1.5">
            <span className="font-mono text-xs wrap-anywhere">{endpoint}</span>
            <span className="flex flex-wrap gap-1">
              {channel.agentIds.map((id) => (
                <SettingsBadge key={id} tone="muted">
                  {id}
                </SettingsBadge>
              ))}
            </span>
          </span>
        }
        control={
          <RelayConnectionButton
            key={activeKey ? `${activeKey.id}:${activeKey.updatedAt}` : 'none'}
            channel={channel.channel}
            disabled={!channel.hasEffectiveKey || updatingMode}
          />
        }
      />
      <SettingsRow
        label={keySource}
        description={
          channel.mode === 'inherit-global'
            ? t(
                'relayKeys.channels.followDescription',
                'Use the active global key for this channel.'
              )
            : t('relayKeys.channels.overrideDescription', 'Use a separate key for this channel.')
        }
        control={
          <SettingsSegmentedControl<RelayChannelMode>
            value={channel.mode}
            onChange={(mode) => void changeMode(mode)}
            ariaLabel={keySource}
            size="sm"
            wrap
            options={[
              {
                value: 'inherit-global',
                label: t('relayKeys.channels.followGlobal', 'Follow Global'),
                disabled: updatingMode
              },
              {
                value: 'override',
                label: t('relayKeys.channels.channelKey', 'Channel Key'),
                disabled: updatingMode
              }
            ]}
          />
        }
      />
      {channel.mode === 'inherit-global' ? (
        <SettingsGroupNestedRows className="[&>[data-settings-row]:first-child]:border-t-0">
          <SettingsRow
            label={t('relayKeys.channels.inheritedKey', 'Inherited key')}
            description={
              channel.effectiveMaskedKey
                ? undefined
                : t(
                    'relayKeys.channels.noInheritedKey',
                    'Activate a global key or switch to Channel Key.'
                  )
            }
            control={
              channel.effectiveMaskedKey ? (
                <span className="font-mono text-xs text-muted-foreground wrap-anywhere">
                  {channel.effectiveMaskedKey}
                </span>
              ) : null
            }
          />
        </SettingsGroupNestedRows>
      ) : (
        <SettingsGroupSubsection
          title={t('relayKeys.channels.saved', 'Saved channel keys')}
          action={
            <AddRelayKeyButton global={false} onClick={() => actions.onAdd(channel.channel)} />
          }
        >
          {channel.slots.length ? (
            <RelayKeySlots
              slots={channel.slots}
              activeSlotId={channel.activeSlotId}
              listLabel={channelName}
              onEdit={actions.onEdit}
              onDelete={actions.onDelete}
            />
          ) : (
            <SettingsRow
              label={t('relayKeys.channels.empty', 'No channel keys saved')}
              control={null}
            />
          )}
        </SettingsGroupSubsection>
      )}
    </>
  )
}

export function RelayApiKeysPane(): React.JSX.Element {
  const t = useTranslate()
  const { state, loading, error, reload } = useRelayKeysState()
  const [editor, setEditor] = useState<SlotEditor | null>(null)
  const [deleting, setDeleting] = useState<RelayKeySlotPublic | null>(null)
  const dialogTriggerRef = useRef<HTMLElement | null>(null)
  const globalTitle = t('relayKeys.global.title', 'Global API keys')
  const channelTitle = t('relayKeys.channels.title', 'Channel API keys')
  const channelLabels = getRelayChannelLabels(t)

  if (loading) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        {t('relayKeys.loading', 'Loading relay API keys…')}
      </p>
    )
  }
  if (error || !state) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p role="alert" className="text-xs text-destructive">
          {t('relayKeys.loadFailed', 'Could not load relay API keys.')}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={reload}>
          {t('relayKeys.retry', 'Try again')}
        </Button>
      </div>
    )
  }

  const activeGlobal = state.globalSlots.find((slot) => slot.id === state.globalActiveSlotId)
  function rememberDialogTrigger(): void {
    const active = document.activeElement
    dialogTriggerRef.current = active instanceof HTMLElement ? active : null
  }

  function restoreDialogFocus(event: Event): void {
    const trigger = dialogTriggerRef.current
    if (trigger?.isConnected) {
      event.preventDefault()
      trigger.focus()
    }
  }

  const actions: SlotActions = {
    onAdd: (channel) => {
      rememberDialogTrigger()
      setEditor({ channel })
    },
    onEdit: (slot) => {
      rememberDialogTrigger()
      setEditor({ channel: slot.channel, slot })
    },
    onDelete: (slot) => {
      rememberDialogTrigger()
      setDeleting(slot)
    }
  }
  const addGlobal = <AddRelayKeyButton global onClick={() => actions.onAdd('global')} />

  return (
    <div className="space-y-8">
      <RelayEndpointGroup state={state} activeGlobal={activeGlobal} />
      <SettingsGroup
        title={globalTitle}
        description={t(
          'relayKeys.global.description',
          'Channels set to Follow Global use the active global key.'
        )}
        action={state.globalSlots.length ? addGlobal : undefined}
        wrapAction
      >
        {state.globalSlots.length ? (
          <RelayKeySlots
            slots={state.globalSlots}
            activeSlotId={state.globalActiveSlotId}
            listLabel={globalTitle}
            onEdit={actions.onEdit}
            onDelete={actions.onDelete}
          />
        ) : (
          <SettingsRow
            label={t('relayKeys.global.empty', 'No global keys saved')}
            control={addGlobal}
          />
        )}
      </SettingsGroup>
      <SettingsGroup title={channelTitle}>
        <Tabs defaultValue={RELAY_PROVIDER_CHANNEL_IDS[0]}>
          <div className="scrollbar-sleek overflow-x-auto py-2">
            <TabsList aria-label={channelTitle} size="sm">
              {RELAY_PROVIDER_CHANNEL_IDS.map((channel) => (
                <TabsTrigger key={channel} value={channel}>
                  {channelLabels[channel]}
                  {state.channels[channel].hasEffectiveKey ? (
                    <Circle
                      className="size-1.5 fill-current text-muted-foreground"
                      role="img"
                      aria-label={t('relayKeys.channels.configured', 'Key configured')}
                    />
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {RELAY_PROVIDER_CHANNEL_IDS.map((channel) => (
            <TabsContent key={channel} value={channel}>
              <RelayChannelPanel
                channel={state.channels[channel]}
                channelName={channelLabels[channel]}
                activeGlobal={activeGlobal}
                actions={actions}
              />
            </TabsContent>
          ))}
        </Tabs>
      </SettingsGroup>
      {editor ? (
        <RelayKeySlotDialog
          channel={editor.channel}
          slot={editor.slot}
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
