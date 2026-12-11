import { useState } from 'react'
import { Activity, Check, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import type { RelayKeySlotPublic } from '../../../../../shared/relay-keys'
import { SettingsBadge, SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsGroupScrollRows } from '../section-layout/SettingsGroup'
import { getRelayLatencyLabel } from './RelayConnectionFeedback'
import { useRelayConnectionTest } from './use-relay-connection-test'

export function AddRelayKeyButton({
  global,
  onClick
}: {
  global: boolean
  onClick: () => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button type="button" variant="default" size="sm" onClick={onClick}>
      <Plus aria-hidden="true" />
      {global
        ? t('relayKeys.global.add', 'Add global key')
        : t('relayKeys.channels.add', 'Add channel key')}
    </Button>
  )
}

function SlotAction({
  label,
  onClick,
  disabled,
  variant = 'ghost-muted',
  children
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  variant?: 'ghost-muted' | 'ghost-muted-destructive'
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={variant}
          size="icon-sm"
          aria-label={label}
          disabled={disabled}
          onClick={onClick}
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

type SlotListProps = {
  slots: RelayKeySlotPublic[]
  activeSlotId: string | null
  listLabel: string
  onEdit: (slot: RelayKeySlotPublic) => void
  onDelete: (slot: RelayKeySlotPublic) => void
}

function SlotRow({
  slot,
  active,
  onEdit,
  onDelete
}: Pick<SlotListProps, 'onEdit' | 'onDelete'> & {
  slot: RelayKeySlotPublic
  active: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const test = useRelayConnectionTest()
  const mounted = useMountedRef()
  const [activating, setActivating] = useState(false)

  async function activate(): Promise<void> {
    setActivating(true)
    try {
      await window.api.relayKeys.setActiveSlot(slot.channel, slot.id)
      toast.success(t('relayKeys.slots.activated', 'API key activated'))
    } catch {
      toast.error(
        t('relayKeys.slots.activateFailed', 'Could not activate this API key. Try again.')
      )
    } finally {
      if (mounted.current) {
        setActivating(false)
      }
    }
  }

  return (
    <SettingsRow
      label={<span className="min-w-0 wrap-anywhere">{slot.label}</span>}
      labelAccessory={
        active ? (
          <SettingsBadge tone="accent">
            <Check className="size-3" aria-hidden="true" />
            {t('relayKeys.slots.active', 'Active')}
          </SettingsBadge>
        ) : null
      }
      description={
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-xs text-muted-foreground wrap-anywhere">
            {slot.maskedKey}
          </span>
          {slot.lastTestedAt !== undefined ? (
            <SettingsBadge tone={slot.lastTestOk ? 'neutral' : 'muted'}>
              {slot.lastTestOk
                ? t('relayKeys.test.connected', 'Connected')
                : t('relayKeys.test.badgeFailed', 'Test failed')}
              {slot.lastTestLatencyMs === undefined
                ? null
                : ` · ${getRelayLatencyLabel(t, slot.lastTestLatencyMs)}`}
            </SettingsBadge>
          ) : null}
          {test.error ? (
            <span role="alert" className="text-xs text-destructive">
              {t('relayKeys.test.failed', 'Could not test this connection. Try again.')}
            </span>
          ) : null}
        </span>
      }
      control={
        <div className="flex flex-wrap items-center gap-1">
          {active ? null : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={activating}
              onClick={() => void activate()}
            >
              {t('relayKeys.slots.activate', 'Activate')}
            </Button>
          )}
          <SlotAction
            label={t('relayKeys.test.key', 'Test key')}
            disabled={test.pending}
            onClick={() => void test.run({ channel: slot.channel, slotId: slot.id })}
          >
            {test.pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Activity className="size-3.5" aria-hidden="true" />
            )}
          </SlotAction>
          <SlotAction label={t('relayKeys.slots.edit', 'Edit key')} onClick={() => onEdit(slot)}>
            <Pencil className="size-3.5" aria-hidden="true" />
          </SlotAction>
          <SlotAction
            label={t('relayKeys.slots.delete', 'Delete key')}
            variant="ghost-muted-destructive"
            onClick={() => onDelete(slot)}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </SlotAction>
        </div>
      }
    />
  )
}

export function RelayKeySlots({
  slots,
  activeSlotId,
  listLabel,
  onEdit,
  onDelete
}: SlotListProps): React.JSX.Element {
  return (
    <SettingsGroupScrollRows rowCount={slots.length} label={listLabel}>
      {slots.map((slot) => (
        <SlotRow
          key={slot.id}
          slot={slot}
          active={slot.id === activeSlotId}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </SettingsGroupScrollRows>
  )
}

export function DeleteRelayKeyDialog({
  slot,
  onClose,
  onCloseAutoFocus
}: {
  slot: RelayKeySlotPublic
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
}): React.JSX.Element {
  const t = useTranslate()
  const mounted = useMountedRef()
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState(false)

  async function deleteKey(): Promise<void> {
    setDeleting(true)
    setFailed(false)
    try {
      await window.api.relayKeys.deleteSlot(slot.id)
      toast.success(t('relayKeys.slots.deleted', 'API key deleted'))
      if (mounted.current) {
        onClose()
      }
    } catch {
      if (mounted.current) {
        setFailed(true)
        setDeleting(false)
      }
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size="confirm"
        initialFocus="cancel"
        scrollable
        busy={deleting}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>{t('relayKeys.slots.deleteTitle', 'Delete API key?')}</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {t('relayKeys.slots.deleteDescription', 'The saved key “{{label}}” will be removed.', {
              label: slot.label
            })}
          </DialogDescription>
        </DialogHeader>
        {failed ? (
          <p role="alert" className="text-xs text-destructive">
            {t('relayKeys.slots.deleteFailed', 'Could not delete this API key. Try again.')}
          </p>
        ) : null}
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-dialog-cancel=""
            disabled={deleting}
            onClick={onClose}
          >
            {t('relayKeys.dialog.cancel', 'Cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={deleting}
            onClick={() => void deleteKey()}
          >
            {deleting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {t('relayKeys.slots.delete', 'Delete key')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
