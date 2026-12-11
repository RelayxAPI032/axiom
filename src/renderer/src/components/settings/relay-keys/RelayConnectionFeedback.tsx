import { Activity, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import type { RelayChannelId, RelayConnectionTestResult } from '../../../../../shared/relay-keys'
import { useRelayConnectionTest } from './use-relay-connection-test'

export function getRelayLatencyLabel(t: Translate, latency: number): string {
  return t('relayKeys.test.latency', '{{latency}} ms', { latency })
}

function getRelayTestMessage(t: Translate, result: RelayConnectionTestResult): string {
  if (result.ok) {
    return t('relayKeys.test.connected', 'Connected')
  }
  if (result.statusCode === 401 || result.statusCode === 403) {
    return t('relayKeys.test.rejected', 'The relay rejected the API key.')
  }
  if (result.statusCode !== null) {
    return t('relayKeys.test.httpError', 'The relay returned HTTP {{status}}.', {
      status: result.statusCode
    })
  }
  if (result.message === 'An API key is required for this channel.') {
    return t('relayKeys.status.noKey', 'No key')
  }
  if (result.message === 'The relay request timed out.') {
    return t('relayKeys.test.timeout', 'The relay request timed out.')
  }
  return t('relayKeys.test.unreachable', 'Could not reach the relay.')
}

export function RelayConnectionFeedback({
  result,
  error
}: {
  result: RelayConnectionTestResult | null
  error: boolean
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <div role="status" className="space-y-0.5">
      {result ? (
        <>
          <p className={result.ok ? 'text-xs text-muted-foreground' : 'text-xs text-destructive'}>
            {getRelayTestMessage(t, result)} · {getRelayLatencyLabel(t, result.latencyMs)}
          </p>
          <p className="font-mono text-2xs text-muted-foreground wrap-anywhere">
            {result.endpoint}
          </p>
        </>
      ) : null}
      {error ? (
        <p className="text-xs text-destructive">
          {t('relayKeys.test.failed', 'Could not test this connection. Try again.')}
        </p>
      ) : null}
    </div>
  )
}

export function RelayConnectionButton({
  channel,
  disabled
}: {
  channel: RelayChannelId
  disabled: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const test = useRelayConnectionTest()
  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end sm:text-right">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled || test.pending}
        onClick={() => void test.run({ channel })}
      >
        {test.pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Activity className="size-4" aria-hidden="true" />
        )}
        {t('relayKeys.test.connection', 'Test connection')}
      </Button>
      <RelayConnectionFeedback result={test.result} error={test.error} />
    </div>
  )
}
