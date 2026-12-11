import { KeyRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openRelayKeysSettings } from './relay-keys-navigation'
import { useRelayKeysState } from './use-relay-keys-state'

export function RelayStatusSidebarBanner(): React.JSX.Element | null {
  const t = useTranslate()
  const { state, loading } = useRelayKeysState()
  if (loading || !state || state.hasAnyKey) {
    return null
  }

  return (
    <section className="mx-2 mb-2 shrink-0 rounded-md border border-worktree-sidebar-border bg-worktree-sidebar-accent/40 p-2.5 text-worktree-sidebar-foreground">
      <div className="flex items-start gap-2">
        <KeyRound className="mt-px size-3.5 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-xs font-semibold leading-snug">
            {t('relayKeys.sidebar.configure', 'Configure API key for ai.kvax.top')}
          </p>
          <Button type="button" variant="outline" size="xs" onClick={openRelayKeysSettings}>
            {t('relayKeys.nav.title', 'Relay API Keys')}
          </Button>
        </div>
      </div>
    </section>
  )
}
