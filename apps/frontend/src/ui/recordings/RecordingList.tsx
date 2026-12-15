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
import { Chip, Typography, useAlert } from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'

import {
  hasMp4,
  sharedPlayback,
  sortedRecordings,
  type Recording,
  type RecordingSortKey,
  type Visibility
} from '@/domain/recording'
import {
  DataTable,
  DataTableCell,
  DataTableRow,
  HoverCell,
  MenuCell,
  type DataTableColumn,
  type DataTableSort
} from '@/ds/DataTable/DataTable'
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
import { ShortDate } from '@/ui/shell/ShortDate'
import { useConfirmDelete } from '@/ui/shell/useConfirmDelete'

type Column = RecordingSortKey | 'playbacks' | 'visibility' | 'menu'

const isSortKey = (column: Column): column is RecordingSortKey =>
  column === 'name' || column === 'date' || column === 'length'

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
    <DataTableRow hover data-testid="recording-row">
      <DataTableCell>
        <div className="u-flex u-flex-items-center">
          <Icon className="u-mr-1 u-flex-shrink-0" icon={Videos} />
          <div className="u-ellipsis">
            <Typography variant="body1" color="textPrimary" noWrap>
              {recording.name}
            </Typography>
            <Typography variant="caption" color="textSecondary" noWrap>
              {details}
            </Typography>
          </div>
        </div>
      </DataTableCell>
      {playbacks === 'hover' && (
        <HoverCell>{hoverPlaybacks(recording, playback)}</HoverCell>
      )}
      {!compact && (
        <>
          <DataTableCell>
            <ShortDate value={recording.recordedAt} />
          </DataTableCell>
          <DataTableCell>
            <Typography variant="body2" color="textSecondary" noWrap>
              {length}
            </Typography>
          </DataTableCell>
        </>
      )}
      {editable && (
        <DataTableCell align="right">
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
        </DataTableCell>
      )}
      <MenuCell>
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
      </MenuCell>
    </DataTableRow>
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
  // The latest first
  const [sort, setSort] = useState<DataTableSort<RecordingSortKey>>({
    by: 'date',
    direction: 'desc'
  })
  const columns: DataTableColumn<Column>[] = [
    {
      id: 'name',
      label: t('recordings.columns.name'),
      sortable: !compact
    },
    // Room for three: the presentation, the video and another format
    ...(playbacks === 'hover'
      ? [{ id: 'playbacks' as const, width: '7rem', wideOnly: true }]
      : []),
    ...(compact
      ? []
      : [
          {
            id: 'date' as const,
            label: t('recordings.columns.date'),
            sortable: true,
            width: '7rem'
          },
          {
            id: 'length' as const,
            label: t('recordings.columns.length'),
            sortable: true,
            width: '6.5rem',
            wideOnly: true
          }
        ]),
    ...(editable
      ? [
          {
            id: 'visibility' as const,
            wideOnly: true,
            label: t('recordings.visibility'),
            width: '11rem',
            // Next to the menu, however long its label is
            align: 'right' as const
          }
        ]
      : []),
    // The menu, or the playback buttons
    playbacks === 'hover'
      ? { id: 'menu', width: '3.5rem' }
      : { id: 'menu', width: '22rem', narrowWidth: '11rem' }
  ]
  return (
    <div data-testid="recordings-list">
      <DataTable
        columns={columns}
        hideHeader={compact}
        sort={sort}
        onSortChange={({ by, direction }) => {
          if (isSortKey(by)) setSort({ by, direction })
        }}
      >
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
      </DataTable>
      {/* The frames of the UPLOAD intents of Drive: no interface */}
      {drive.frames}
    </div>
  )
}
