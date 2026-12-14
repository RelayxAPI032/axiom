import { useState } from 'react'
import { Loader2 } from 'lucide-react'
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
import { useMountedRef } from '@/hooks/useMountedRef'
import { useTranslate } from '@/i18n/use-translate'
import type { RelayKeySlotPublic } from '../../../../shared/relay-keys'

export function RelayApiDeleteDialog({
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
      toast.success(t('relayApi.profile.deleted', 'Profile deleted'))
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
          <DialogTitle>{t('relayApi.profile.deleteTitle', 'Delete profile?')}</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {t(
              'relayApi.profile.deleteDescription',
              'The saved profile “{{label}}” will be removed.',
              {
                label: slot.label
              }
            )}
          </DialogDescription>
        </DialogHeader>
        {failed ? (
          <p role="alert" className="text-xs text-destructive">
            {t('relayApi.profile.deleteFailed', 'Could not delete the profile. Try again.')}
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
            {deleting ? (
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : null}
            {t('relayApi.profile.delete', 'Delete profile')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
