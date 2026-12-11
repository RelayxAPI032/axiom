import { useId, useState, type FormEvent } from 'react'
import { Activity, Eye, EyeOff, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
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
import type { RelayChannelId, RelayKeySlotPublic } from '../../../../../shared/relay-keys'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { RelayConnectionFeedback } from './RelayConnectionFeedback'
import { useRelayConnectionTest } from './use-relay-connection-test'

type RelayKeySlotDialogProps = {
  channel: RelayChannelId
  slot?: RelayKeySlotPublic
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}

export function RelayKeySlotDialog({
  channel,
  slot,
  onClose,
  onCloseAutoFocus
}: RelayKeySlotDialogProps): React.JSX.Element {
  const id = useId()
  const t = useTranslate()
  const mounted = useMountedRef()
  const [label, setLabel] = useState(slot?.label ?? '')
  const [key, setKey] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [activate, setActivate] = useState(true)
  const [validateLabel, setValidateLabel] = useState(false)
  const [validateKey, setValidateKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(false)
  const test = useRelayConnectionTest()
  const apiKey = key.trim()
  const labelError = validateLabel && !label.trim()
  const invalidKey = apiKey ? !/^[!-~]+$/.test(apiKey) : !slot
  const keyError = validateKey && invalidKey
  const revealLabel = revealed
    ? t('relayKeys.dialog.hideKey', 'Hide API key')
    : t('relayKeys.dialog.showKey', 'Show API key')

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (saving || test.pending) {
      return
    }
    setValidateLabel(true)
    setValidateKey(true)
    if (!label.trim() || invalidKey) {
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
        activate: slot ? undefined : activate
      })
      toast.success(t('relayKeys.dialog.saved', 'API key saved'))
      if (mounted.current) {
        onClose()
      }
    } catch {
      if (mounted.current) {
        setSaveError(true)
      }
    } finally {
      if (mounted.current) {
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
              ? t('relayKeys.dialog.editTitle', 'Edit API key')
              : t('relayKeys.dialog.addTitle', 'Add API key')}
          </DialogTitle>
          <DialogDescription>
            {slot
              ? t('relayKeys.dialog.editDescription', 'Update the label or replace the saved key.')
              : t('relayKeys.dialog.addDescription', 'Save a key for the locked relay.')}
          </DialogDescription>
        </DialogHeader>
        <form noValidate className="space-y-3" onSubmit={(event) => void save(event)}>
          <div className="space-y-2">
            <Label htmlFor={`${id}-label`}>{t('relayKeys.dialog.label', 'Label')}</Label>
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
            <Label htmlFor={`${id}-key`}>{t('relayKeys.dialog.key', 'API key')}</Label>
            <div className="flex items-center gap-1.5">
              <Input
                id={`${id}-key`}
                type={revealed ? 'text' : 'password'}
                variant="code"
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
                    onClick={() => setRevealed((current) => !current)}
                  >
                    {revealed ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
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
              {t('relayKeys.test.key', 'Test key')}
            </Button>
            <RelayConnectionFeedback result={test.result} error={test.error} />
          </div>
          {slot ? null : (
            <SettingsSwitchRow
              label={t('relayKeys.dialog.setActive', 'Set as active')}
              checked={activate}
              disabled={saving}
              onChange={() => setActivate((current) => !current)}
            />
          )}
          {saveError ? (
            <p role="alert" className="text-xs text-destructive">
              {t('relayKeys.dialog.saveFailed', 'Could not save this API key. Try again.')}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onClose}>
              {t('relayKeys.dialog.cancel', 'Cancel')}
            </Button>
            <Button type="submit" variant="default" size="sm" disabled={saving || test.pending}>
              {saving ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
              {t('relayKeys.dialog.save', 'Save key')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
