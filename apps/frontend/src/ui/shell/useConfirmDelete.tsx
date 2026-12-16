import { Button, useConfirmDialog } from '@linagora/twake-mui'

import { useT } from '@/ui/i18n/useI18n'

interface Deletion {
  title: string
  text: string
  onConfirm: () => void
}

/** Asks before a deletion, which cannot be undone */
export function useConfirmDelete(): (deletion: Deletion) => void {
  const t = useT()
  const { showConfirmDialog, closeConfirmDialog } = useConfirmDialog()
  return ({ title, text, onConfirm }) => {
    showConfirmDialog({
      title,
      content: text,
      actions: (
        <>
          <Button
            variant="ghost"
            color="secondary"
            onClick={closeConfirmDialog}
          >
            {t('common.cancel')}
          </Button>
          <Button
            color="error"
            onClick={() => {
              closeConfirmDialog()
              onConfirm()
            }}
          >
            {t('common.delete')}
          </Button>
        </>
      )
    })
  }
}
