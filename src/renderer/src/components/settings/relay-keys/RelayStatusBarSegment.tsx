import { Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { openRelayKeysSettings } from './relay-keys-navigation'
import { useRelayKeysState } from './use-relay-keys-state'

export function RelayStatusBarSegment(): React.JSX.Element | null {
  const t = useTranslate()
  const { state } = useRelayKeysState()
  if (!state) {
    return null
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs-compact"
          onClick={openRelayKeysSettings}
        >
          <Lock className="size-3" aria-hidden="true" />
          <span className="font-mono">{state.lockedHost}</span>
          {state.hasAnyKey ? null : <span>{t('relayKeys.status.noKey', 'No key')}</span>}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {t('relayKeys.nav.title', 'Relay API Keys')}
      </TooltipContent>
    </Tooltip>
  )
}
