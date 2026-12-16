import {
  Bottom,
  Drive,
  Eye,
  Icon,
  Link,
  Pen,
  Trash,
  Videos
} from '@linagora/twake-icons'
import {
  Chip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableSortLabel,
  Typography,
  useAlert,
  useBreakpoints
} from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'

import {
  hasMp4,
  sharedPlayback,
  sortedRecordings,
  type Recording,
  type RecordingSortKey,
  type Visibility
} from '@/domain/recording'
import { HoverActions, HoverRow } from '@/ds/HoverActions/HoverActions'
import { RowMenu, type RowMenuItem } from '@/ds/RowMenu/RowMenu'
import { formatDate, useLang, useT } from '@/ui/i18n/useI18n'
import { useChangeRecording, useDeleteRecording } from '@/ui/queries/recordings'
import {
  hoverPlaybacks,
  PlaybackButtons,
  usePlayback,
  type Playbacks
} from '@/ui/recordings/playbacks'
import {
  useSaveToDrive,
  type SaveToDrive
} from '@/ui/recordings/useSaveToDrive'
import { VisibilityDialog } from '@/ui/recordings/VisibilityDialog'
import { RenameDialog } from '@/ui/rooms/RenameDialog'
import { RowIcon } from '@/ui/shell/RowIcon'
import { ShortDate } from '@/ui/shell/ShortDate'
import { useConfirmDelete } from '@/ui/shell/useConfirmDelete'

interface Sort {
  by: RecordingSortKey
  direction: 'asc' | 'desc'
}

// The name takes the width the other columns leave, and is cut if longer
const NAME = 'u-w-100 u-maw-1'
const DATE = 'u-pr-2 u-pr-half-s'
const LENGTH = 'u-pr-2'
const PLAYBACKS = 'u-pr-1'
const VISIBILITY = 'u-pr-1'

const open = (url: string) => {
  window.open(url, '_blank', 'noreferrer')
}

function RecordingRow({
  recording,
  editable,
  allowed,
  showRoom,
  compact,
  drive,
  playbacks
}: {
  recording: Recording
  editable: boolean
  allowed: readonly Visibility[]
  showRoom: boolean
  compact: boolean
  drive: SaveToDrive
  playbacks: Playbacks
}): ReactElement {
  const t = useT()
  const lang = useLang()
  const { showAlert } = useAlert()
  // A phone has no room for these columns: the menu has what they offer
  const { isMobile } = useBreakpoints()
  const playback = usePlayback()
  const [opened, setOpened] = useState<'rename' | 'visibility' | null>(null)
  const close = () => {
    setOpened(null)
  }
  const update = useChangeRecording(recording.recordId, close)
  const remove = useDeleteRecording(recording.recordId)
  const confirmDelete = useConfirmDelete()
  const canSave = drive.isAvailable && hasMp4(recording)
  const driveStatus = drive.statusOf(recording.recordId)
  const shared = editable ? sharedPlayback(recording) : null
  const visibility = t(`recordings.${recording.visibility}`)
  const length = t('recordings.minutes', { count: recording.lengthMinutes })
  // What the columns of the list do not say
  const details = [
    ...(compact ? [formatDate(recording.recordedAt, lang), length] : []),
    ...(showRoom ? [recording.room.name] : []),
    t('recordings.users', { smart_count: recording.participants })
  ].join(' · ')
  // The playbacks (also shown on hover: a touch screen finds them here),
  // then Drive, then the recording, its deletion apart at the end
  const sections: RowMenuItem[][] = [
    playbacks === 'hover'
      ? recording.formats.map(format => ({
          ...playback(format),
          onClick: () => {
            open(format.url)
          }
        }))
      : [],
    canSave
      ? [
          {
            label: t(
              `recordings.drive.${driveStatus === 'idle' ? 'save' : driveStatus}`
            ),
            icon: Drive,
            disabled: driveStatus !== 'idle',
            onClick: () => {
              drive.save(recording)
            }
          }
        ]
      : [],
    editable
      ? [
          ...(shared === null
            ? []
            : [
                {
                  label: t('rooms.copy'),
                  icon: Link,
                  onClick: () => {
                    void navigator.clipboard.writeText(shared)
                    showAlert({
                      message: t('rooms.copied'),
                      severity: 'success' as const
                    })
                  }
                }
              ]),
          {
            label: t('recordings.changeVisibility'),
            icon: Eye,
            onClick: () => {
              setOpened('visibility')
            }
          },
          {
            label: t('common.rename'),
            icon: Pen,
            onClick: () => {
              setOpened('rename')
            }
          }
        ]
      : [],
    editable
      ? [
          {
            label: t('common.delete'),
            icon: Trash,
            danger: true,
            onClick: () => {
              confirmDelete({
                title: t('recordings.deleteTitle'),
                text: t('recordings.deleteConfirm'),
                onConfirm: () => {
                  remove.mutate()
                }
              })
            }
          }
        ]
      : []
  ]
  return (
    <HoverRow hover data-testid="recording-row">
      <TableCell className={NAME}>
        <div className="u-flex u-flex-items-center">
          <RowIcon icon={Videos} />
          <div className="u-ellipsis">
            <Typography variant="body1" color="textPrimary" noWrap>
              {recording.name}
            </Typography>
            <Typography variant="caption" color="textSecondary" noWrap>
              {details}
            </Typography>
          </div>
        </div>
      </TableCell>
      {playbacks === 'hover' && !isMobile && (
        <TableCell padding="none" className={PLAYBACKS}>
          <HoverActions>{hoverPlaybacks(recording, playback)}</HoverActions>
        </TableCell>
      )}
      {!compact && (
        <>
          <TableCell className={DATE}>
            <ShortDate value={recording.recordedAt} />
          </TableCell>
          {!isMobile && (
            <TableCell className={LENGTH}>
              <Typography variant="body2" color="textSecondary" noWrap>
                {length}
              </Typography>
            </TableCell>
          )}
        </>
      )}
      {editable && !isMobile && (
        <TableCell className={VISIBILITY}>
          <Chip
            variant="outlined"
            label={visibility}
            endIcon={<Icon icon={Bottom} size={10} />}
            aria-label={`${t('recordings.visibility')}: ${visibility}`}
            aria-haspopup="dialog"
            onClick={() => {
              setOpened('visibility')
            }}
            data-testid="recording-visibility"
          />
        </TableCell>
      )}
      <TableCell padding="none" align="right">
        {playbacks === 'buttons' && <PlaybackButtons recording={recording} />}
        {sections.some(section => section.length > 0) && (
          <RowMenu
            label={t('common.moreActions', { name: recording.name })}
            sections={sections}
          />
        )}
        <VisibilityDialog
          open={opened === 'visibility'}
          current={recording.visibility}
          allowed={allowed}
          pending={update.isPending}
          failed={update.isError}
          onSubmit={chosen => {
            update.mutate({ visibility: chosen })
          }}
          onClose={close}
        />
        <RenameDialog
          open={opened === 'rename'}
          title={t('recordings.rename')}
          label={t('recordings.name')}
          initial={recording.name}
          pending={update.isPending}
          failed={update.isError}
          onSubmit={name => {
            update.mutate({ name })
          }}
          onClose={close}
        />
      </TableCell>
    </HoverRow>
  )
}

export function RecordingList({
  recordings,
  editable,
  allowed,
  showRoom = false,
  compact = false,
  saveToDrive = false,
  playbacks = 'hover'
}: {
  recordings: Recording[]
  editable: boolean
  allowed: readonly Visibility[]
  /** Names the room of each recording */
  showRoom?: boolean
  /** In the page of a room: no headers, the date and length under the name */
  compact?: boolean
  /** Offers "Save to Drive", to the users who may list the recordings */
  saveToDrive?: boolean
  playbacks?: Playbacks
}): ReactElement {
  const t = useT()
  const lang = useLang()
  const drive = useSaveToDrive(saveToDrive)
  const { isMobile } = useBreakpoints()
  // The latest first
  const [sort, setSort] = useState<Sort>({
    by: 'date',
    direction: 'desc'
  })
  const sortable = (by: RecordingSortKey, className: string) => {
    const active = sort.by === by
    return (
      <TableCell
        className={className}
        sortDirection={active ? sort.direction : false}
      >
        <TableSortLabel
          active={active}
          direction={active ? sort.direction : 'asc'}
          onClick={() => {
            setSort({
              by,
              direction: active && sort.direction === 'asc' ? 'desc' : 'asc'
            })
          }}
        >
          {t(`recordings.columns.${by}`)}
        </TableSortLabel>
      </TableCell>
    )
  }
  return (
    <div data-testid="recordings-list">
      <Table>
        {compact ? (
          <TableHead className="u-visuallyhidden">
            <TableRow>
              <TableCell>{t('recordings.columns.name')}</TableCell>
              {playbacks === 'hover' && !isMobile && <TableCell />}
              {editable && !isMobile && (
                <TableCell>{t('recordings.visibility')}</TableCell>
              )}
              <TableCell />
            </TableRow>
          </TableHead>
        ) : (
          <TableHead>
            <TableRow>
              {sortable('name', NAME)}
              {playbacks === 'hover' && !isMobile && (
                <TableCell className={PLAYBACKS} />
              )}
              {sortable('date', DATE)}
              {!isMobile && sortable('length', LENGTH)}
              {editable && !isMobile && (
                <TableCell className={VISIBILITY}>
                  {t('recordings.visibility')}
                </TableCell>
              )}
              <TableCell />
            </TableRow>
          </TableHead>
        )}
        <TableBody>
          {sortedRecordings(recordings, sort, lang).map(recording => (
            <RecordingRow
              key={recording.recordId}
              recording={recording}
              editable={editable}
              allowed={allowed}
              showRoom={showRoom}
              compact={compact}
              drive={drive}
              playbacks={playbacks}
            />
          ))}
        </TableBody>
      </Table>
      {/* The frames of the UPLOAD intents of Drive: no interface */}
      {drive.frames}
    </div>
  )
}
