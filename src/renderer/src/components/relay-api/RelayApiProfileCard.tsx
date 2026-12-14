import { useState, type ReactNode } from 'react'
import { Activity, KeyRound, Loader2, Pencil, Play, Square, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { SettingsBadge } from '@/components/settings/form-controls/SettingsFormControls'
import { useRelayConnectionTest } from '@/components/settings/relay-keys/use-relay-connection-test'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { TerminalAgent } from '../../../../shared/agent-status/identity/terminal-agent'
import type { RelayKeySlotPublic } from '../../../../shared/relay-keys'
import { RELAY_TOKEN_FORMAT } from './relay-api-agents'

function ProfileAction({
  label,
  onClick,
  disabled,
  destructive,
  children
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  destructive?: boolean
  children: ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={destructive ? 'ghost-muted-destructive' : 'ghost-muted'}
          size="icon-xs"
          aria-label={label}
          onClick={onClick}
          disabled={disabled}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function RelayApiProfileCard({
  slot,
  agentId,
  officialBaseUrl,
  active,
  canEdit,
  onEdit,
  onDelete
}: {
  slot: RelayKeySlotPublic
  agentId: TerminalAgent | null
  officialBaseUrl: string
  active: boolean
  canEdit: boolean
  onEdit: () => void
  onDelete: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const test = useRelayConnectionTest()
  const mounted = useMountedRef()
  const [activating, setActivating] = useState(false)

  async function activate(): Promise<void> {
    setActivating(true)
    try {
      await window.api.relayKeys.setActiveSlot(slot.channel, active ? null : slot.id)
      toast.success(
        active
          ? t('relayApi.profile.deactivated', 'Profile deactivated')
          : t('relayApi.profile.activated', 'Profile activated')
      )
    } catch {
      toast.error(
        t('relayApi.profile.switchFailed', 'Could not switch the active profile. Try again.')
      )
    }
    if (mounted.current) {
      setActivating(false)
    }
  }

  const lastOk = slot.lastTestOk
  const latency = slot.lastTestLatencyMs
  const defaultModel = slot.defaultModel ?? slot.codexModels?.[0]?.model
  const contextWindow = slot.contextWindow ?? slot.codexModels?.[0]?.contextWindow
  const reasoningLabels = {
    low: t('relayApi.editor.low', 'Low'),
    medium: t('relayApi.editor.medium', 'Medium'),
    high: t('relayApi.editor.high', 'High'),
    xhigh: t('relayApi.editor.xhigh', 'Extra high')
  }

  return (
    <article
      data-current={active ? 'true' : undefined}
      className={cn(
        'flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3',
        active ? 'border-border bg-accent' : 'border-border bg-card hover:bg-accent/40'
      )}
    >
      <div className="flex w-full min-w-0 items-start gap-3 sm:w-auto sm:flex-1">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-muted/50 text-xs font-medium">
          {agentId ? <AgentIcon agent={agentId} size={18} /> : <KeyRound className="size-4" />}
        </span>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h4 className="min-w-0 text-sm font-medium wrap-anywhere">{slot.label}</h4>
            {defaultModel ? (
              <SettingsBadge tone="muted" className="max-w-full whitespace-normal wrap-anywhere">
                {defaultModel}
              </SettingsBadge>
            ) : null}
            {contextWindow !== undefined ? (
              <SettingsBadge tone="muted">
                {t('relayApi.profile.context', '{{tokens}} ctx', {
                  tokens: RELAY_TOKEN_FORMAT.format(contextWindow)
                })}
              </SettingsBadge>
            ) : null}
            {slot.maxOutputTokens !== undefined ? (
              <SettingsBadge tone="muted">
                {t('relayApi.profile.output', '{{tokens}} output', {
                  tokens: RELAY_TOKEN_FORMAT.format(slot.maxOutputTokens)
                })}
              </SettingsBadge>
            ) : null}
            {slot.reasoningEffort ? (
              <SettingsBadge tone="muted">{reasoningLabels[slot.reasoningEffort]}</SettingsBadge>
            ) : null}
          </div>
          <p className="font-mono text-xs text-muted-foreground wrap-anywhere">
            {`${officialBaseUrl} · ${slot.maskedKey}`}
            {slot.note ? ` · ${slot.note}` : null}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1">
        <span role="status" className="text-xs">
          {!test.pending && (test.error || lastOk === false) ? (
            <span className="text-destructive">
              {t('relayApi.profile.testFailed', 'Connection failed')}
            </span>
          ) : !test.pending && lastOk ? (
            <span className="text-status-success tabular-nums">
              {latency === undefined
                ? t('relayApi.profile.connected', 'Connected')
                : t('relayApi.profile.latency', 'Connected · {{latency}} ms', { latency })}
            </span>
          ) : null}
        </span>
        {active ? (
          <span className="inline-flex items-center gap-1.5 px-1 text-xs font-medium text-foreground">
            <span className="size-1.5 rounded-full bg-foreground" aria-hidden="true" />
            {t('relayApi.profile.active', 'In use')}
          </span>
        ) : null}
        <ProfileAction
          label={
            active
              ? t('relayApi.profile.deactivate', 'Deactivate profile')
              : t('relayApi.profile.activate', 'Activate profile')
          }
          onClick={() => void activate()}
          disabled={activating || !canEdit}
        >
          {activating ? (
            <Loader2
              className="size-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : active ? (
            <Square className="size-3.5" aria-hidden="true" />
          ) : (
            <Play className="size-3.5" aria-hidden="true" />
          )}
        </ProfileAction>
        <ProfileAction
          label={t('relayApi.profile.test', 'Test connection')}
          onClick={() => void test.run({ channel: slot.channel, slotId: slot.id })}
          disabled={test.pending}
        >
          {test.pending ? (
            <Loader2
              className="size-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <Activity className="size-3.5" aria-hidden="true" />
          )}
        </ProfileAction>
        <ProfileAction
          label={t('relayApi.profile.edit', 'Edit profile')}
          onClick={onEdit}
          disabled={!canEdit}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </ProfileAction>
        <ProfileAction
          label={t('relayApi.profile.delete', 'Delete profile')}
          onClick={onDelete}
          destructive
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </ProfileAction>
      </div>
    </article>
  )
}
