import {
  Download,
  Eye,
  FileTypeImage,
  FileTypePdf,
  FileTypeSlide,
  Icon,
  Sync,
  Trash
} from '@linagora/twake-icons'
import {
  Alert,
  Button,
  IconButton,
  Tooltip,
  Typography
} from '@linagora/twake-mui'
import { useEffect, useState, type ReactElement } from 'react'

import {
  presentationPreview,
  type PresentationFile,
  type PresentationPreview,
  type RoomDetails
} from '@/domain/room'
import {
  DocumentThumbnail,
  type DocumentSource
} from '@/ds/DocumentThumbnail/DocumentThumbnail'
import {
  SlideViewer,
  type SlideViewerLabels
} from '@/ds/SlideViewer/SlideViewer'
import {
  formatDate,
  formatFileSize,
  formatShortDate,
  useLang,
  useT
} from '@/ui/i18n/useI18n'
import {
  usePresentationFile,
  useRemovePresentation,
  useUploadPresentation
} from '@/ui/queries/rooms'
import { UploadButton } from '@/ui/rooms/UploadButton'

/** What the browser may draw of the file, from its name, before reading it */
function previewOfName(filename: string): PresentationPreview | null {
  const extension = filename.split('.').pop()?.toLowerCase() ?? ''
  if (extension === 'pdf') return 'pdf'
  return ['png', 'jpg', 'jpeg'].includes(extension) ? 'image' : null
}

const FILE_ICONS = { pdf: FileTypePdf, image: FileTypeImage }

/** A URL of the file while it is shown, released afterwards */
function useObjectUrl(file: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!file) return
    const made = URL.createObjectURL(file)
    // eslint-disable-next-line react-compiler/set-state-in-effect -- the effect that makes the URL is the one that can release it, also under StrictMode
    setUrl(made)
    return () => {
      URL.revokeObjectURL(made)
      setUrl(undefined)
    }
  }, [file])
  return url
}

/**
 * Only the types the browser draws safely are shown: the type comes from the
 * uploader. The others are offered as a download.
 */
function sourceOf(
  file: Blob | undefined,
  url: string | undefined
): DocumentSource | null {
  if (!file) return null
  const kind = presentationPreview(file.type)
  if (kind === 'pdf') return { kind, file }
  if (kind === 'image' && url !== undefined) return { kind, src: url }
  return null
}

/** The presentation of a room, to preview, replace or remove */
export function PresentationCard({
  room,
  presentation,
  manage
}: {
  room: RoomDetails
  presentation: PresentationFile
  manage: boolean
}): ReactElement {
  const t = useT()
  const lang = useLang()
  const upload = useUploadPresentation(room.friendlyId)
  const remove = useRemovePresentation(room.friendlyId)
  const [viewing, setViewing] = useState(false)
  const { filename } = presentation
  const preview = previewOfName(filename)
  const fileIcon = preview ? FILE_ICONS[preview] : FileTypeSlide
  const file = usePresentationFile(
    room.friendlyId,
    presentation.uploadedAt,
    viewing || preview !== null
  )
  const url = useObjectUrl(file.data)
  const source = sourceOf(file.data, url)
  const open = () => {
    setViewing(true)
  }
  const labels: SlideViewerLabels = {
    close: t('presentation.close'),
    download: t('presentation.download'),
    previous: t('presentation.previous'),
    next: t('presentation.next'),
    loading: t('app.loading'),
    position: (page, pages) => t('presentation.position', { page, pages })
  }
  const icon = <Icon icon={fileIcon} />
  return (
    <div className="u-flex u-flex-items-center u-flex-wrap">
      <div className="u-mr-1-half u-mv-half">
        <DocumentThumbnail
          source={source}
          label={t('presentation.previewOf', { name: filename })}
          badge={pages => t('presentation.slides', { smart_count: pages })}
          fallback={<Icon icon={fileIcon} size={32} />}
          onClick={open}
          data-testid="presentation-open"
        />
      </div>
      <div className="u-flex-auto u-maw-100">
        <div className="u-flex u-flex-items-center">
          {icon}
          <Typography
            className="u-ml-half u-ellipsis"
            variant="subtitle1"
            data-testid="presentation-name"
          >
            {filename}
          </Typography>
        </div>
        <Typography
          variant="caption"
          color="text.secondary"
          component="p"
          className="u-mb-1"
        >
          <Tooltip
            title={formatDate(presentation.uploadedAt, lang)}
            describeChild
          >
            <span>
              {t('presentation.details', {
                size: formatFileSize(presentation.bytes, lang),
                date: formatShortDate(presentation.uploadedAt, lang)
              })}
            </span>
          </Tooltip>
        </Typography>
        <div className="u-flex u-flex-items-center u-flex-wrap">
          <Button
            variant="ghost"
            color="secondary"
            size="small"
            className="u-mr-half"
            startIcon={<Icon icon={Eye} />}
            onClick={open}
          >
            {t('presentation.preview')}
          </Button>
          {manage && (
            <>
              <UploadButton
                label={t('presentation.replace')}
                icon={Sync}
                loading={upload.isPending}
                onFile={chosen => {
                  upload.mutate(chosen)
                }}
              />
              <Tooltip title={t('presentation.remove')}>
                <IconButton
                  size="small"
                  aria-label={t('presentation.remove')}
                  onClick={() => {
                    remove.mutate()
                  }}
                >
                  <Icon icon={Trash} />
                </IconButton>
              </Tooltip>
            </>
          )}
        </div>
        {upload.isError && (
          <Alert severity="error" role="alert" className="u-mt-half">
            {t('app.error')}
          </Alert>
        )}
      </div>
      {viewing && (
        <SlideViewer
          title={filename}
          icon={icon}
          source={file.isError ? null : source}
          fallback={
            <div className="u-ta-center">
              <Typography color="inherit" className="u-mb-1">
                {file.isError ? t('app.error') : t('presentation.noPreview')}
              </Typography>
              {url !== undefined && (
                <Button
                  variant="contained"
                  component="a"
                  href={url}
                  download={filename}
                  startIcon={<Icon icon={Download} />}
                >
                  {t('presentation.download')}
                </Button>
              )}
            </div>
          }
          {...(url === undefined ? {} : { download: { href: url, filename } })}
          labels={labels}
          onClose={() => {
            setViewing(false)
          }}
          data-testid="presentation-viewer"
        />
      )}
    </div>
  )
}
