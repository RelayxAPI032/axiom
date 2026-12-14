import { useState } from 'react'
import { CheckCircle2, Eye, EyeOff, Link2, Loader2 } from 'lucide-react'
import { RelayConnectionFeedback } from '@/components/settings/relay-keys/RelayConnectionFeedback'
import type { useRelayConnectionTest } from '@/components/settings/relay-keys/use-relay-connection-test'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useTranslate } from '@/i18n/use-translate'
import {
  LOCKED_RELAY_ORIGIN,
  RELAY_CHANNEL_ENDPOINTS,
  type RelayKeysPublicState,
  type RelayProviderChannelId
} from '../../../../../shared/relay-keys'

type KvaxRelayKeySetupStepProps = {
  apiKeyDraft: string
  onApiKeyDraftChange: (value: string) => void
  labelDraft: string
  onLabelDraftChange: (value: string) => void
  savingKey: boolean
  onSaveKey: (options: { testAfterSave: boolean }) => Promise<boolean>
  connectionTest: ReturnType<typeof useRelayConnectionTest>
  channel: RelayProviderChannelId
  relayState: RelayKeysPublicState | null
  relayLoading: boolean
  onOpenFullKeySettings: () => void
}

export function KvaxRelayKeySetupStep({
  apiKeyDraft,
  onApiKeyDraftChange,
  labelDraft,
  onLabelDraftChange,
  savingKey,
  onSaveKey,
  connectionTest,
  channel,
  relayState,
  relayLoading,
  onOpenFullKeySettings
}: KvaxRelayKeySetupStepProps): React.JSX.Element {
  const t = useTranslate()
  const [showKey, setShowKey] = useState(false)
  const [testingActiveKey, setTestingActiveKey] = useState(false)
  const agentChannel = relayState?.channels[channel]
  const activeSlot = agentChannel?.slots.find((slot) => slot.id === agentChannel.activeSlotId)
  const encryptionUnavailable = relayState?.encryptionAvailable === false
  const keyActionsDisabled =
    savingKey ||
    connectionTest.pending ||
    relayLoading ||
    encryptionUnavailable ||
    !apiKeyDraft.trim()

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Link2 className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="wrap-anywhere font-mono text-sm font-medium text-foreground">
            {LOCKED_RELAY_ORIGIN}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {t(
            'kvaxSetup.relay.routing',
            'The API address is fixed. This key applies to the selected agent.'
          )}
        </p>
        <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground">
          <span className="wrap-anywhere">
            {RELAY_CHANNEL_ENDPOINTS[channel].officialPathSuffix}
          </span>
        </div>
      </div>

      {relayLoading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          {t('relayKeys.loading', 'Loading relay API keys…')}
        </p>
      ) : relayState === null ? (
        <p role="alert" className="text-xs text-destructive">
          {t('relayKeys.loadFailed', 'Could not load relay API keys.')}
        </p>
      ) : null}

      {activeSlot ? (
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-card p-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <CheckCircle2 className="size-4 shrink-0 text-status-success" aria-hidden="true" />
              {t('kvaxSetup.relay.configured', 'This agent has an active API key')}
            </div>
            <p className="wrap-anywhere font-mono text-xs text-muted-foreground">
              {activeSlot.label} · {activeSlot.maskedKey}
            </p>
          </div>
          <div className="min-w-0 space-y-1.5 sm:text-right">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingKey || connectionTest.pending || !activeSlot}
              onClick={() => {
                setTestingActiveKey(true)
                void connectionTest.run({ channel })
              }}
            >
              {testingActiveKey && connectionTest.pending ? (
                <Loader2
                  className="size-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : null}
              {t('relayKeys.test.connection', 'Test connection')}
            </Button>
            {testingActiveKey ? (
              <RelayConnectionFeedback
                result={connectionTest.result}
                error={connectionTest.error}
              />
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="space-y-4 rounded-lg border border-border bg-card p-4">
        <h2 className="text-sm font-medium text-foreground">
          {agentChannel?.slots.length
            ? t('kvaxSetup.relay.addChannel', 'Add another profile for this agent')
            : t('kvaxSetup.relay.configureChannel', 'Configure an API key for this agent')}
        </h2>
        {encryptionUnavailable ? (
          <p role="alert" className="text-xs text-destructive">
            {t(
              'relayKeys.endpoint.encryptionHint',
              'Enable your system’s secure storage to save keys.'
            )}
          </p>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="kvax-setup-key-label">{t('kvaxSetup.relay.label', 'Key label')}</Label>
          <Input
            id="kvax-setup-key-label"
            value={labelDraft}
            onChange={(event) => onLabelDraftChange(event.target.value)}
            placeholder={t('kvaxSetup.relay.defaultLabel', 'Default')}
            disabled={savingKey}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="kvax-setup-api-key">{t('relayKeys.dialog.key', 'API key')}</Label>
          <div className="flex items-center gap-2">
            <Input
              id="kvax-setup-api-key"
              variant="code"
              type={showKey ? 'text' : 'password'}
              value={apiKeyDraft}
              onChange={(event) => onApiKeyDraftChange(event.target.value)}
              placeholder={t('kvaxSetup.relay.keyPlaceholder', 'sk-...')}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={savingKey}
            />
            <Button
              type="button"
              variant="ghost-muted"
              size="icon-sm"
              onClick={() => setShowKey((current) => !current)}
              aria-label={
                showKey
                  ? t('relayKeys.dialog.hideKey', 'Hide API key')
                  : t('relayKeys.dialog.showKey', 'Show API key')
              }
            >
              {showKey ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="default"
            size="sm"
            disabled={keyActionsDisabled}
            onClick={() => {
              setTestingActiveKey(false)
              void onSaveKey({ testAfterSave: true })
            }}
          >
            {t('kvaxSetup.relay.saveAndTest', 'Save & Test Connection')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={keyActionsDisabled}
            onClick={() => {
              setTestingActiveKey(false)
              void onSaveKey({ testAfterSave: false })
            }}
          >
            {t('kvaxSetup.relay.save', 'Save Key')}
          </Button>
          <Button
            type="button"
            variant="ghost-muted"
            size="sm"
            disabled={savingKey || connectionTest.pending}
            onClick={onOpenFullKeySettings}
          >
            {t('kvaxSetup.relay.manageProfiles', 'Manage profiles')}
          </Button>
        </div>
        {savingKey || (connectionTest.pending && !testingActiveKey) ? (
          <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2
              className="size-3.5 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            {connectionTest.pending
              ? t('kvaxSetup.relay.testing', 'Testing the connection…')
              : t('kvaxSetup.relay.saving', 'Saving the API key…')}
          </p>
        ) : null}
        {testingActiveKey ? null : (
          <RelayConnectionFeedback result={connectionTest.result} error={connectionTest.error} />
        )}
      </div>
    </div>
  )
}
