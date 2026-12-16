import { Drive, Icon, Upload } from '@linagora/twake-icons'
import {
  Alert,
  Button,
  Typography,
  useAlert,
  useColorScheme
} from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import {
  PRESENTATION_MAX_BYTES,
  PRESENTATION_TYPES,
  type RoomDetails
} from '@/domain/room'
import { FramedDialog } from '@/ds/FramedDialog/FramedDialog'
import { PageSection } from '@/ds/PageSection/PageSection'
import { useDrivePicker } from '@/ui/drive/useDrivePicker'
import { useT } from '@/ui/i18n/useI18n'
import { useMe } from '@/ui/queries/account'
import { useUploadPresentation } from '@/ui/queries/rooms'
import { PresentationCard } from '@/ui/rooms/PresentationCard'
import { UploadButton } from '@/ui/rooms/UploadButton'

/**
 * The document the meeting opens with, to upload from the computer or to
 * pick in Drive, then to preview, remove, or replace in the same two ways
 */
export function RoomPresentation({
  room,
  manage
}: {
  room: RoomDetails
  manage: boolean
}): ReactElement {
  const t = useT()
  const me = useMe()
  const upload = useUploadPresentation(room.friendlyId)
  const allowed = me.data?.limits.presentationUpload !== false
  const { showAlert } = useAlert()
  const { colorScheme } = useColorScheme()
  const picker = useDrivePicker({
    options: {
      label: t('presentation.drive.use'),
      accept: [...PRESENTATION_TYPES],
      maxFileSize: PRESENTATION_MAX_BYTES,
      theme: colorScheme === 'dark' ? 'dark' : 'light'
    },
    frameTitle: t('presentation.drive.title'),
    onFile: file => {
      upload.mutate(file)
    },
    onError: () => {
      showAlert({ message: t('presentation.drive.failed'), severity: 'error' })
    }
  })
  const { state } = picker
  // A member the room is shared with may change it too
  const editable = manage || room.access === 'shared'
  // Where the presentation comes from, the first one and the next ones: the
  // computer, or Drive if any
  const sources = (
    <>
      <UploadButton
        label={t('presentation.upload')}
        icon={Upload}
        loading={upload.isPending && !picker.downloading}
        onFile={file => {
          upload.mutate(file)
        }}
      />
      {picker.isAvailable && (
        <Button
          variant="ghost"
          color="secondary"
          size="small"
          className="u-mr-half"
          aria-haspopup="dialog"
          startIcon={<Icon icon={Drive} />}
          loading={picker.downloading}
          loadingPosition="start"
          onClick={picker.open}
          data-testid="presentation-drive"
        >
          {t('presentation.drive.open')}
        </Button>
      )}
    </>
  )
  return (
    <PageSection
      framed
      title={t('presentation.title')}
      description={room.presentation ? t('presentation.ready') : undefined}
    >
      {!allowed ? (
        <Typography variant="body2" color="text.secondary">
          {t('presentation.disabled')}
        </Typography>
      ) : room.presentation ? (
        <PresentationCard
          room={room}
          presentation={room.presentation}
          replace={editable ? sources : null}
        />
      ) : (
        <div className="u-flex u-flex-wrap u-flex-items-center">{sources}</div>
      )}
      <FramedDialog
        open={state.status !== 'closed'}
        title={t('presentation.drive.title')}
        frameContainerRef={picker.frameContainerRef}
        isReady={state.status === 'open' && state.isReady}
        loadingLabel={t('presentation.drive.loading')}
        closeLabel={t('common.close')}
        onClose={picker.close}
        message={
          state.status === 'failed' ? (
            <>
              <Typography>{t('presentation.drive.error')}</Typography>
              <Button variant="ghost" color="secondary" onClick={picker.open}>
                {t('presentation.drive.retry')}
              </Button>
            </>
          ) : undefined
        }
        data-testid="drive-picker"
      />
      {upload.isError && (
        <Alert severity="error" role="alert" className="u-mt-half">
          {t('app.error')}
        </Alert>
      )}
    </PageSection>
  )
}
