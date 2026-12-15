import { Peoples, Videos } from '@linagora/twake-icons'
import {
  Alert,
  Chip,
  CircularProgress,
  Empty,
  ListSkeleton
} from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'
import { useSearchParams } from 'react-router'

import { ApiError } from '@/application/api'
import type { Recording } from '@/domain/recording'
import { ListPane, PageColumn } from '@/ds/AppFrame/AppFrame'
import { FilterSelect } from '@/ds/FilterSelect/FilterSelect'
import { useT } from '@/ui/i18n/useI18n'
import { useMe } from '@/ui/queries/account'
import { useMyRecordings, useRoomRecordings } from '@/ui/queries/recordings'
import { useRoom, useRooms } from '@/ui/queries/rooms'
import { RecordingList } from '@/ui/recordings/RecordingList'
import { ListHeader } from '@/ui/shell/ListHeader'
import { useDocumentTitle } from '@/ui/useDocumentTitle'

/** A list of recordings, its loading and empty states */
function Recordings({
  recordings,
  pending,
  failed,
  showRoom,
  compact = false,
  emptyText
}: {
  recordings: Recording[] | undefined
  pending: boolean
  failed: boolean
  showRoom: boolean
  compact?: boolean
  /** Without it, an empty list shows nothing */
  emptyText: string | null
}): ReactElement {
  const t = useT()
  const me = useMe()
  return (
    <>
      {pending && <ListSkeleton count={4} />}
      {failed && (
        <Alert severity="error" role="alert">
          {t('app.error')}
        </Alert>
      )}
      {recordings?.length === 0 && emptyText !== null && (
        <Empty
          iconLook="tile"
          icon={Videos}
          title={t('recordings.emptyTitle')}
          text={emptyText}
        />
      )}
      {recordings && recordings.length > 0 && (
        <RecordingList
          recordings={recordings}
          editable
          showRoom={showRoom}
          compact={compact}
          saveToDrive
          allowed={me.data?.limits.allowedVisibilities ?? []}
        />
      )}
    </>
  )
}

function AllRecordings({ q }: { q: string }): ReactElement {
  const t = useT()
  const recordings = useMyRecordings(q)
  return (
    <Recordings
      recordings={recordings.data}
      pending={recordings.isPending}
      failed={recordings.isError}
      showRoom
      emptyText={q ? t('recordings.noMatch') : t('recordings.emptyText')}
    />
  )
}

/**
 * The recordings of one room: searched here, as the server searches every
 * recording, and read again while BBB processes some. Also the recordings
 * tab of the room's page, without a search.
 */
export function RoomRecordings({
  friendlyId,
  q,
  processing,
  compact = false
}: {
  friendlyId: string
  q: string
  processing: number
  /** In the page of the room */
  compact?: boolean
}): ReactElement {
  const t = useT()
  const recordings = useRoomRecordings(friendlyId, processing > 0)
  const words = q.trim().toLocaleLowerCase()
  return (
    <Recordings
      recordings={recordings.data?.filter(recording =>
        recording.name.toLocaleLowerCase().includes(words)
      )}
      pending={recordings.isPending}
      failed={recordings.isError}
      showRoom={!compact}
      compact={compact}
      emptyText={
        q
          ? t('recordings.noMatch')
          : processing > 0
            ? null
            : t('recordings.roomEmptyText')
      }
    />
  )
}

export function RecordingsScreen(): ReactElement {
  const t = useT()
  const [q, setQ] = useState('')
  const [params, setParams] = useSearchParams()
  const friendlyId = params.get('room')
  const rooms = useRooms()
  const room = useRoom(friendlyId ?? undefined)
  const processing = room.data?.recordingsProcessing ?? 0
  const roomName =
    rooms.data?.find(each => each.friendlyId === friendlyId)?.name ??
    room.data?.name
  useDocumentTitle(t('recordings.title'))
  return (
    <ListPane>
      <PageColumn>
        <ListHeader
          title={t('recordings.title')}
          searchLabel={t('recordings.search')}
          search={q}
          onSearch={setQ}
        />
        <div className="u-flex u-flex-items-center u-flex-wrap u-mb-1">
          <FilterSelect
            label={t('recordings.room')}
            icon={Peoples}
            options={(rooms.data ?? []).map(each => ({
              value: each.friendlyId,
              label: each.name
            }))}
            value={friendlyId}
            valueLabel={roomName}
            onChange={value => {
              setParams(value === null ? {} : { room: value })
            }}
            clearLabel={t('recordings.roomFilter', {
              name: roomName ?? friendlyId ?? ''
            })}
            searchLabel={t('rooms.search')}
            noOptionsText={t('rooms.noMatch')}
            data-testid="room-filter"
          />
          {processing > 0 && (
            <Chip
              className="u-ml-1"
              variant="outlined"
              icon={<CircularProgress size={14} />}
              label={t('room.processing', { smart_count: processing })}
            />
          )}
        </div>
        {friendlyId && room.isError ? (
          <Alert severity="error" role="alert">
            {room.error instanceof ApiError && room.error.status === 404
              ? t('app.notFound')
              : t('app.error')}
          </Alert>
        ) : friendlyId ? (
          <RoomRecordings
            key={friendlyId}
            friendlyId={friendlyId}
            q={q}
            processing={processing}
          />
        ) : (
          <AllRecordings q={q} />
        )}
      </PageColumn>
    </ListPane>
  )
}
