import { useId, useState, type FormEvent } from 'react'
import { Activity, Eye, EyeOff, Loader2, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { SettingsSegmentedControl } from '@/components/settings/form-controls/SettingsFormControls'
import { RelayConnectionFeedback } from '@/components/settings/relay-keys/RelayConnectionFeedback'
import { useRelayConnectionTest } from '@/components/settings/relay-keys/use-relay-connection-test'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import type {
  RelayChannelId,
  RelayKeySlotPublic,
  RelayReasoningEffort
} from '../../../../shared/relay-keys'

export type RelayApiProfileEditor = {
  channel: RelayChannelId
  lockedEndpoint: string
  slot?: RelayKeySlotPublic
  activate?: boolean
}

function parseTokens(value: string): number | null {
  const trimmed = value.trim()
  const tokens = Number(trimmed)
  return /^\d+$/.test(trimmed) && Number.isSafeInteger(tokens) && tokens > 0 ? tokens : null
}

export function RelayApiProfileDialog({
  editor,
  onClose,
  onCloseAutoFocus
}: {
  editor: RelayApiProfileEditor
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}): React.JSX.Element {
  const { channel, lockedEndpoint, slot, activate } = editor
  const id = useId()
  const t = useTranslate()
  const mounted = useMountedRef()
  const test = useRelayConnectionTest()
  const [label, setLabel] = useState(slot?.label ?? 'RelayX API')
  const [key, setKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [defaultModel, setDefaultModel] = useState(slot?.defaultModel ?? '')
  const [context, setContext] = useState(slot?.contextWindow?.toString() ?? '')
  const [output, setOutput] = useState(slot?.maxOutputTokens?.toString() ?? '')
  const [reasoning, setReasoning] = useState<RelayReasoningEffort | 'default'>(
    slot?.reasoningEffort ?? 'default'
  )
  const [note, setNote] = useState(slot?.note ?? '')
  const [validateForm, setValidateForm] = useState(false)
  const [validateKey, setValidateKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const apiKey = key.trim()
  const invalidKey = apiKey ? !/^[!-~]+$/.test(apiKey) : !slot
  const keyError = validateKey && invalidKey
  const revealLabel = showKey
    ? t('relayKeys.dialog.hideKey', 'Hide API key')
    : t('relayKeys.dialog.showKey', 'Show API key')
  const contextWindow = parseTokens(context)
  const maxOutputTokens = parseTokens(output)
  const invalidContext = Boolean(context.trim()) && contextWindow === null
  const invalidOutput = Boolean(output.trim()) && maxOutputTokens === null
  const labelError = validateForm && !label.trim()
  const numberError = t('relayApi.dialog.numberError', 'Enter a positive whole number.')

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (saving || test.pending) {
      return
    }
    setValidateForm(true)
    setValidateKey(true)
    if (!label.trim() || invalidKey || invalidContext || invalidOutput) {
      return
    }
    setSaving(true)
    setSaveError(false)
    try {
      await window.api.relayKeys.upsertSlot({
        id: slot?.id,
        channel,
        label: label.trim(),
        apiKey: apiKey || undefined,
        activate,
        defaultModel: defaultModel.trim() || null,
        contextWindow,
        maxOutputTokens,
        reasoningEffort: reasoning === 'default' ? null : reasoning,
        note: note.trim() || null
      })
      toast.success(t('relayApi.dialog.saved', 'Profile saved'))
      if (mounted.current) {
        onClose()
      }
    } catch {
      if (mounted.current) {
        setSaveError(true)
        setSaving(false)
      }
    }
  }

  function testKey(): void {
    setValidateKey(true)
    if (!invalidKey) {
      void test.run(apiKey ? { channel, rawApiKey: apiKey } : { channel, slotId: slot?.id })
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="form" scrollable busy={saving} onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>
            {slot
              ? t('relayApi.profile.edit', 'Edit profile')
              : t('relayApi.actions.add', 'Add Profile')}
          </DialogTitle>
          <DialogDescription>
            <span className="inline-flex items-start gap-1.5">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t(
                  'relayApi.dialog.lockedHelp',
                  'The endpoint is locked to RelayX API (https://ai.kvax.top). Manage the key and model settings here.'
                )}
              </span>
            </span>
          </DialogDescription>
        </DialogHeader>
        <form noValidate className="space-y-3" onSubmit={(event) => void save(event)}>
          <div className="space-y-2">
            <Label htmlFor={`${id}-base`}>{t('relayApi.fields.baseUrl', 'Base URL')}</Label>
            <Input id={`${id}-base`} variant="code" value={lockedEndpoint} disabled readOnly />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-label`}>{t('relayApi.fields.label', 'Profile name')}</Label>
            <Input
              id={`${id}-label`}
              value={label}
              required
              disabled={saving}
              aria-invalid={labelError}
              aria-describedby={labelError ? `${id}-label-error` : undefined}
              onChange={(event) => setLabel(event.target.value)}
            />
            {labelError ? (
              <p id={`${id}-label-error`} className="text-xs text-destructive">
                {t('relayKeys.dialog.labelRequired', 'Enter a label.')}
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-key`}>{t('relayApi.fields.apiKey', 'API key')}</Label>
            <div className="flex items-center gap-1.5">
              <Input
                id={`${id}-key`}
                variant="code"
                type={showKey ? 'text' : 'password'}
                className="min-w-0"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={key}
                required={!slot}
                disabled={saving || test.pending}
                placeholder={
                  slot
                    ? t('relayKeys.dialog.keepKey', 'Leave blank to keep the saved key')
                    : undefined
                }
                aria-invalid={keyError}
                aria-describedby={keyError ? `${id}-key-error` : undefined}
                onChange={(event) => {
                  setKey(event.target.value)
                  test.reset()
                }}
              />
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={revealLabel}
                    onClick={() => setShowKey((current) => !current)}
                  >
                    {showKey ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={4}>
                  {revealLabel}
                </TooltipContent>
              </Tooltip>
            </div>
            {keyError ? (
              <p id={`${id}-key-error`} className="text-xs text-destructive">
                {apiKey
                  ? t(
                      'relayKeys.dialog.keyInvalid',
                      'Use printable ASCII characters without spaces.'
                    )
                  : t('relayKeys.dialog.keyRequired', 'Enter an API key.')}
              </p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-model`}>{t('relayApi.fields.model', 'Default model')}</Label>
            <Input
              id={`${id}-model`}
              variant="code"
              value={defaultModel}
              disabled={saving}
              onChange={(event) => setDefaultModel(event.target.value)}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor={`${id}-context`}>
                {t('relayApi.fields.context', 'Context window')}
              </Label>
              <Input
                id={`${id}-context`}
                variant="code"
                inputMode="numeric"
                value={context}
                disabled={saving}
                aria-invalid={validateForm && invalidContext}
                aria-describedby={
                  validateForm && invalidContext ? `${id}-context-error` : undefined
                }
                onChange={(event) => setContext(event.target.value)}
              />
              {validateForm && invalidContext ? (
                <p id={`${id}-context-error`} className="text-xs text-destructive">
                  {numberError}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor={`${id}-output`}>
                {t('relayApi.fields.output', 'Max output tokens')}
              </Label>
              <Input
                id={`${id}-output`}
                variant="code"
                inputMode="numeric"
                value={output}
                disabled={saving}
                aria-invalid={validateForm && invalidOutput}
                aria-describedby={validateForm && invalidOutput ? `${id}-output-error` : undefined}
                onChange={(event) => setOutput(event.target.value)}
              />
              {validateForm && invalidOutput ? (
                <p id={`${id}-output-error`} className="text-xs text-destructive">
                  {numberError}
                </p>
              ) : null}
            </div>
          </div>
          <div className="space-y-2">
            <Label id={`${id}-reasoning`}>
              {t('relayApi.fields.reasoning', 'Reasoning effort')}
            </Label>
            <SettingsSegmentedControl<RelayReasoningEffort | 'default'>
              ariaLabelledBy={`${id}-reasoning`}
              value={reasoning}
              onChange={setReasoning}
              size="sm"
              wrap
              options={[
                {
                  value: 'default',
                  label: t('relayApi.reasoning.default', 'Default'),
                  disabled: saving
                },
                { value: 'low', label: t('relayApi.reasoning.low', 'Low'), disabled: saving },
                {
                  value: 'medium',
                  label: t('relayApi.reasoning.medium', 'Medium'),
                  disabled: saving
                },
                { value: 'high', label: t('relayApi.reasoning.high', 'High'), disabled: saving },
                {
                  value: 'xhigh',
                  label: t('relayApi.reasoning.xhigh', 'Extra high'),
                  disabled: saving
                }
              ]}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${id}-note`}>{t('relayApi.fields.note', 'Note')}</Label>
            <Input
              id={`${id}-note`}
              value={note}
              disabled={saving}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving || test.pending}
            onClick={testKey}
          >
            {test.pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Activity className="size-4" aria-hidden="true" />
            )}
            {t('relayApi.profile.test', 'Test connection')}
          </Button>
          <RelayConnectionFeedback result={test.result} error={test.error} />
          {saveError ? (
            <p role="alert" className="text-xs text-destructive">
              {t('relayApi.dialog.saveFailed', 'Could not save the profile. Try again.')}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onClose}>
              {t('relayKeys.dialog.cancel', 'Cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={saving || test.pending}>
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {t('relayApi.dialog.save', 'Save profile')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
