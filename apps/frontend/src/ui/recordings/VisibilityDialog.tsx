import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Radio,
  RadioGroup,
  Typography
} from '@linagora/twake-mui'
import { useId, useState, type ReactElement, type SubmitEvent } from 'react'

import {
  visibilityChoices,
  VISIBILITIES,
  type Visibility
} from '@/domain/recording'
import { useT } from '@/ui/i18n/useI18n'

const isVisibility = (value: string): value is Visibility =>
  (VISIBILITIES as readonly string[]).includes(value)

/**
 * Asks who may watch a recording, among the visibilities the organization
 * allows; the caller saves it.
 */
export function VisibilityDialog({
  open,
  current,
  allowed,
  pending,
  failed,
  onSubmit,
  onClose
}: {
  open: boolean
  current: Visibility
  allowed: readonly Visibility[]
  pending: boolean
  failed: boolean
  onSubmit: (visibility: Visibility) => void
  onClose: () => void
}): ReactElement {
  const t = useT()
  const titleId = useId()
  const [value, setValue] = useState(current)
  // Each opening starts from the current visibility.
  const [openedFor, setOpenedFor] = useState({ open, current })
  if (open !== openedFor.open || current !== openedFor.current) {
    setOpenedFor({ open, current })
    if (open) setValue(current)
  }
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    onSubmit(value)
  }
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="small"
      aria-labelledby={titleId}
    >
      <DialogCloseButton onClick={onClose} aria-label={t('common.close')} />
      <form onSubmit={submit}>
        <DialogTitle id={titleId}>{t('recordings.visibility')}</DialogTitle>
        <DialogContent>
          <RadioGroup
            aria-labelledby={titleId}
            value={value}
            onChange={event => {
              if (isVisibility(event.target.value)) setValue(event.target.value)
            }}
          >
            {visibilityChoices(allowed, current).map(choice => (
              <div key={choice} className="u-mb-half">
                <FormControlLabel
                  value={choice}
                  control={
                    <Radio
                      slotProps={{
                        input: { 'aria-describedby': `${titleId}-${choice}` }
                      }}
                    />
                  }
                  disabled={!allowed.includes(choice)}
                  label={t(`recordings.${choice}`)}
                />
                <Typography
                  id={`${titleId}-${choice}`}
                  variant="caption"
                  component="p"
                  color="textSecondary"
                  className="u-mv-0 u-ml-2"
                >
                  {t(`recordings.who.${choice}`)}
                </Typography>
              </div>
            ))}
          </RadioGroup>
          {failed && (
            <Alert severity="error" role="alert" className="u-mt-1">
              {t('app.error')}
            </Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button variant="ghost" color="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={value === current || pending}
          >
            {t('common.save')}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
