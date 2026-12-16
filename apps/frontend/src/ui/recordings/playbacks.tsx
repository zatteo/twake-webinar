import {
  FileTypeSlide,
  FileTypeVideo,
  Icon,
  LinkOut,
  type Videos
} from '@linagora/twake-icons'
import { Button, IconButton, Tooltip } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import type { Recording, RecordingFormat } from '@/domain/recording'
import { useT } from '@/ui/i18n/useI18n'

/**
 * Where the playbacks of a row are: icons on hover and in its menu, as the
 * actions of a Drive list, or always shown as buttons named by what they
 * play, for the visitors of the public page who come to play them.
 */
export type Playbacks = 'hover' | 'buttons'

type Describe = (format: RecordingFormat) => {
  label: string
  icon: typeof Videos
}

/** What a playback is called, and its icon */
export function usePlayback(): Describe {
  const t = useT()
  return format =>
    format.type === 'video'
      ? { label: t('recordings.watchVideo'), icon: FileTypeVideo }
      : format.type === 'presentation'
        ? { label: t('recordings.viewPresentation'), icon: FileTypeSlide }
        : {
            label: t('recordings.openFormat', { format: format.type }),
            icon: LinkOut
          }
}

/** The playbacks of a row as icons, shown on hover */
export function hoverPlaybacks(
  recording: Recording,
  playback: Describe
): ReactElement[] {
  return recording.formats.map(format => {
    const { label, icon } = playback(format)
    return (
      <Tooltip key={format.type} title={label}>
        <IconButton
          size="small"
          component="a"
          href={format.url}
          target="_blank"
          rel="noreferrer"
          aria-label={label}
        >
          <Icon icon={icon} />
        </IconButton>
      </Tooltip>
    )
  })
}

/** The playbacks of a row as buttons, always shown */
export function PlaybackButtons({
  recording
}: {
  recording: Recording
}): ReactElement {
  const playback = usePlayback()
  return (
    <div className="u-flex u-flex-wrap-s u-flex-justify-end u-flex-items-center">
      {recording.formats.map((format, index) => (
        <Button
          key={format.type}
          variant="ghost"
          color="secondary"
          size="small"
          className={index > 0 ? 'u-ellipsis u-ml-half' : 'u-ellipsis'}
          component="a"
          href={format.url}
          target="_blank"
          rel="noreferrer"
        >
          {playback(format).label}
        </Button>
      ))}
    </div>
  )
}
