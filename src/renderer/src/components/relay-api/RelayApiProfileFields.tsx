import { Activity, Copy, Eye, EyeOff, Globe, KeyRound, Loader2 } from 'lucide-react'
import { RelayConnectionFeedback } from '@/components/settings/relay-keys/RelayConnectionFeedback'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { LOCKED_RELAY_ORIGIN } from '../../../../shared/relay-keys'
import type { RelayApiProfileState } from './use-relay-api-profile-editor'

export function RelayApiProfileFields({ state }: { state: RelayApiProfileState }) {
  const {
    id,
    t,
    slot,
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
    validateForm,
    saving,
    apiKey,
    keyError,
    invalidWebsite,
    busy,
    revealLabel,
    test,
    testKey,
    copyKey,
    setModelListError,
    setModelListStatus
  } = state
  return (
    <>
      <div className="grid min-w-0 grid-cols-1 gap-3 @[40rem]/relay-editor:grid-cols-2">
        <div className="min-w-0 space-y-1">
          <Label variant="dialog-field" htmlFor={`${id}-label`}>
            {t('relayApi.editor.name', 'Name')}{' '}
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
          </Label>
          <div className="flex items-center gap-2">
            <div
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-xs font-semibold text-muted-foreground"
            >
              {label.trim() ? (
                label.trim().slice(0, 2).toUpperCase()
              ) : (
                <KeyRound className="size-4" aria-hidden="true" />
              )}
            </div>
            <Input
              id={`${id}-label`}
              className="h-8"
              value={label}
              required
              autoFocus
              disabled={saving}
              aria-invalid={validateForm && !label.trim()}
              aria-describedby={validateForm && !label.trim() ? `${id}-label-error` : undefined}
              onChange={(event) => setLabel(event.target.value)}
            />
          </div>
          {validateForm && !label.trim() ? (
            <p id={`${id}-label-error`} className="text-xs text-destructive">
              {t('relayApi.editor.nameRequired', 'Enter a profile name.')}
            </p>
          ) : null}
        </div>
        <div className="min-w-0 space-y-1">
          <Label variant="dialog-field" htmlFor={`${id}-note`}>
            {t('relayApi.editor.note', 'Note')}
          </Label>
          <Input
            id={`${id}-note`}
            className="h-8"
            value={note}
            maxLength={200}
            disabled={saving}
            placeholder={t(
              'relayApi.editor.notePlaceholder',
              'For example, a work or personal account'
            )}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
      </div>
      <div className="min-w-0 space-y-1">
        <Label variant="dialog-field" htmlFor={`${id}-website`}>
          {t('relayApi.editor.website', 'Website')}
        </Label>
        <div className="relative">
          <Globe
            className="pointer-events-none absolute top-2 left-3 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={`${id}-website`}
            type="url"
            value={website}
            maxLength={2048}
            inset="leadingIcon"
            className="h-8"
            disabled={saving}
            placeholder={LOCKED_RELAY_ORIGIN}
            aria-invalid={validateForm && invalidWebsite}
            aria-describedby={`${id}-website-help`}
            onChange={(event) => setWebsite(event.target.value)}
          />
        </div>
        <p
          id={`${id}-website-help`}
          className={validateForm && invalidWebsite ? 'text-xs text-destructive' : 'sr-only'}
        >
          {validateForm && invalidWebsite
            ? t('relayApi.editor.websiteError', 'Enter a valid HTTP or HTTPS website address.')
            : t(
                'relayApi.editor.websiteHelp',
                'An optional website for your reference. It does not change the API request address.'
              )}
        </p>
      </div>
      <div className="min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-3">
          <Label variant="dialog-field" htmlFor={`${id}-key`}>
            {t('relayApi.editor.apiKey', 'API key')}{' '}
            {!slot ? (
              <span className="text-destructive" aria-hidden="true">
                *
              </span>
            ) : null}
          </Label>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={!apiKey || saving}
            onClick={() => void copyKey()}
          >
            <Copy className="size-3.5" aria-hidden="true" />
            {t('relayApi.editor.copy', 'Copy')}
          </Button>
        </div>
        <div className="relative">
          <KeyRound
            className="pointer-events-none absolute top-2 left-3 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={`${id}-key`}
            variant="code"
            type={showKey ? 'text' : 'password'}
            inset="leadingIcon"
            adornment="trailing"
            className="h-8"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={key}
            maxLength={8192}
            required={!slot}
            disabled={busy}
            placeholder={
              slot ? slot.maskedKey : t('relayApi.editor.keyPlaceholder', 'Enter your API key')
            }
            aria-invalid={keyError}
            aria-describedby={`${id}-key-help${keyError ? ` ${id}-key-error` : ''}`}
            onChange={(event) => {
              setKey(event.target.value)
              test.reset()
              setModelListError(false)
              setModelListStatus(null)
            }}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="absolute top-1 right-1"
                disabled={!apiKey || saving}
                aria-label={revealLabel}
                onClick={() => setShowKey((current) => !current)}
              >
                {showKey ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{revealLabel}</TooltipContent>
          </Tooltip>
        </div>
        <p
          id={`${id}-key-help`}
          className="text-xs text-muted-foreground @[48rem]/relay-editor:sr-only"
        >
          {slot
            ? t(
                'relayApi.editor.keepKey',
                'Leave blank to keep the saved key. Reveal and copy apply to a newly entered key.'
              )
            : t(
                'relayApi.editor.keyHelp',
                'Your API key is encrypted using the system’s secure storage.'
              )}
        </p>
        {keyError ? (
          <p id={`${id}-key-error`} role="alert" className="text-xs text-destructive">
            {apiKey
              ? t('relayApi.editor.invalidKey', 'Use printable ASCII characters without spaces.')
              : t('relayApi.editor.keyRequired', 'Enter an API key.')}
          </p>
        ) : null}
      </div>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label variant="dialog-field" htmlFor={`${id}-base`}>
            {t('relayApi.editor.requestAddress', 'API request address')}
          </Label>
          <Button type="button" variant="ghost" size="xs" disabled={busy} onClick={testKey}>
            {test.pending ? (
              <Loader2
                className="size-3.5 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Activity className="size-3.5" aria-hidden="true" />
            )}
            {t('relayApi.editor.testConnection', 'Test connection')}
          </Button>
        </div>
        <Input
          id={`${id}-base`}
          variant="code"
          value={LOCKED_RELAY_ORIGIN}
          readOnly
          aria-describedby={`${id}-base-help`}
          className="h-8"
        />
        <p id={`${id}-base-help`} className="sr-only">
          {t(
            'relayApi.editor.addressHelp',
            'All API requests use this address. Authentication and model settings are configurable below.'
          )}
        </p>
        <RelayConnectionFeedback result={test.result} error={test.error} />
      </div>
    </>
  )
}
