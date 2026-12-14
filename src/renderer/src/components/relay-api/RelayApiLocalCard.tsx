import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { Download, Loader2, Monitor } from 'lucide-react'
import { SettingsBadge } from '@/components/settings/form-controls/SettingsFormControls'
import { Button } from '@/components/ui/button'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import type {
  LocalAgentConfigSnapshot,
  LocalApiInspectionReport
} from '../../../../shared/relay-keys'
import { RELAY_TOKEN_FORMAT } from './relay-api-agents'

function isCurrentScan(
  mounted: RefObject<boolean>,
  scanRequest: RefObject<number>,
  request: number
): boolean {
  return mounted.current && scanRequest.current === request
}

export function useRelayApiLocalScan() {
  const mounted = useMountedRef()
  const [report, setReport] = useState<LocalApiInspectionReport | null>(null)
  const [scanning, setScanning] = useState(true)
  const [scanFailed, setScanFailed] = useState(false)
  const scanRequest = useRef(0)

  const inspect = useCallback(async (): Promise<void> => {
    const request = ++scanRequest.current
    try {
      const result = await window.api.relayKeys.inspectLocalConfigs()
      if (isCurrentScan(mounted, scanRequest, request)) {
        setReport(result)
        setScanFailed(false)
        setScanning(false)
      }
    } catch {
      if (isCurrentScan(mounted, scanRequest, request)) {
        setScanFailed(true)
        setScanning(false)
      }
    }
  }, [mounted])

  useEffect(() => {
    void inspect()
  }, [inspect])

  return {
    report,
    scanning,
    scanFailed,
    rescan: () => {
      setScanning(true)
      setScanFailed(false)
      void inspect()
    }
  }
}

export function RelayApiLocalCard({
  snapshot,
  checked,
  scanning,
  importing,
  canSave,
  onImport
}: {
  snapshot?: LocalAgentConfigSnapshot
  checked: boolean
  scanning: boolean
  importing: boolean
  canSave: boolean
  onImport: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const configured = snapshot?.configured
  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Monitor className="size-4 text-muted-foreground" aria-hidden="true" />
          <h3 className="text-sm font-medium">{t('relayApi.local.title', 'Local machine')}</h3>
          {checked && snapshot ? (
            <SettingsBadge tone={snapshot.pointsToLockedRelay ? 'accent' : 'muted'}>
              {snapshot.pointsToLockedRelay
                ? t('relayApi.local.relay', 'Points to RelayX')
                : configured
                  ? t('relayApi.local.detected', 'Local configuration')
                  : t('relayApi.local.notDetected', 'Not detected')}
            </SettingsBadge>
          ) : null}
        </div>
        {snapshot?.canImportKey ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={importing || scanning || !canSave}
            onClick={onImport}
          >
            {importing ? (
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
            {t('relayApi.local.import', 'Import to RelayX')}
          </Button>
        ) : null}
      </div>
      {snapshot?.configured ? (
        <>
          <dl className="grid min-w-0 gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
            <div className="min-w-0 space-y-1">
              <dt className="text-muted-foreground">{t('relayApi.fields.baseUrl', 'Base URL')}</dt>
              <dd className="font-mono wrap-anywhere">{snapshot.detectedBaseUrl ?? '—'}</dd>
            </div>
            <div className="min-w-0 space-y-1">
              <dt className="text-muted-foreground">{t('relayApi.fields.apiKey', 'API key')}</dt>
              <dd className="font-mono wrap-anywhere">{snapshot.maskedKey ?? '—'}</dd>
            </div>
          </dl>
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {snapshot.detectedModel ? (
              <SettingsBadge tone="muted" className="max-w-full whitespace-normal wrap-anywhere">
                {snapshot.detectedModel}
              </SettingsBadge>
            ) : null}
            {snapshot.detectedContextWindow != null ? (
              <SettingsBadge tone="muted">
                {t('relayApi.profile.context', '{{tokens}} ctx', {
                  tokens: RELAY_TOKEN_FORMAT.format(snapshot.detectedContextWindow)
                })}
              </SettingsBadge>
            ) : null}
            {snapshot.detectedReasoningEffort ? (
              <SettingsBadge tone="muted" className="max-w-full whitespace-normal wrap-anywhere">
                {snapshot.detectedReasoningEffort}
              </SettingsBadge>
            ) : null}
          </div>
          {snapshot.sources.length ? (
            <ul className="flex min-w-0 flex-wrap gap-1.5">
              {snapshot.sources.map((source) => (
                <li
                  key={source}
                  className="max-w-full rounded-md bg-muted/40 px-2 py-1 font-mono text-2xs text-muted-foreground wrap-anywhere"
                >
                  {source}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          {scanning && !checked
            ? t('relayApi.local.scanning', 'Scanning local configuration…')
            : !checked
              ? t('relayApi.local.pending', 'Run a scan to detect local configuration.')
              : t('relayApi.local.empty', 'No local configuration detected.')}
        </p>
      )}
    </section>
  )
}
