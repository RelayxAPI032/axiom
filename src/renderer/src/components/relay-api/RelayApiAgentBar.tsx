import { Globe } from 'lucide-react'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { RelayKeysPublicState } from '../../../../shared/relay-keys'
import { RELAY_API_TABS, type RelayApiTabId } from './relay-api-agents'

export function RelayApiAgentBar({
  selected,
  state,
  onSelect
}: {
  selected: RelayApiTabId
  state: RelayKeysPublicState | null
  onSelect: (id: RelayApiTabId) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div
      role="group"
      aria-label={t('relayApi.tabs.label', 'Agent configuration')}
      className="scrollbar-sleek flex shrink-0 gap-1.5 overflow-x-auto border-b border-border bg-background/95 px-4 py-2.5 sm:px-6"
    >
      {RELAY_API_TABS.map((tab) => {
        const active = selected === tab.id
        const configured =
          tab.channel === 'global'
            ? Boolean(state?.globalActiveSlotId)
            : state?.channels[tab.channel].hasEffectiveKey
        const status =
          state &&
          (configured
            ? t('relayApi.tabs.configured', 'Configured')
            : t('relayApi.tabs.unconfigured', 'No active key'))
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(tab.id)}
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'border-border bg-accent font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground'
            )}
          >
            {tab.agentId ? (
              <AgentIcon agent={tab.agentId} size={16} />
            ) : (
              <Globe className="size-4" aria-hidden="true" />
            )}
            {t(tab.labelKey, tab.fallbackLabel)}
            <span
              aria-hidden="true"
              className={cn(
                'size-1.5 rounded-full',
                configured ? 'bg-status-success' : 'bg-muted-foreground/30'
              )}
            />
            {status ? <span className="sr-only">{status}</span> : null}
          </button>
        )
      })}
    </div>
  )
}
