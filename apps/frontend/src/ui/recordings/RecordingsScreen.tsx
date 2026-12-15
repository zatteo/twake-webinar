import { Videos } from '@linagora/twake-icons'
import { Alert, Empty, ListSkeleton } from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'

import type { Recording } from '@/domain/recording'
import { ListPane } from '@/ds/AppFrame/AppFrame'
import { useT } from '@/ui/i18n/useI18n'
import { useMe } from '@/ui/queries/account'
import { useMyRecordings, useRoomRecordings } from '@/ui/queries/recordings'
import { RecordingList } from '@/ui/recordings/RecordingList'
import { ListHeader } from '@/ui/shell/ListHeader'
import { useDocumentTitle } from '@/ui/useDocumentTitle'

/** A list of recordings, its loading and empty states */
function Recordings({
  recordings,
  pending,
  failed,
  compact = false,
  emptyText
}: {
  recordings: Recording[] | undefined
  pending: boolean
  failed: boolean
  /** In the page of their room */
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
          showRoom={!compact}
          compact={compact}
          saveToDrive
          allowed={me.data?.limits.allowedVisibilities ?? []}
        />
      )}
    </>
  )
}

/** The recordings tab of a room, read again while BBB processes some */
export function RoomRecordings({
  friendlyId,
  processing
}: {
  friendlyId: string
  processing: number
}): ReactElement {
  const t = useT()
  const recordings = useRoomRecordings(friendlyId, processing > 0)
  return (
    <Recordings
      recordings={recordings.data}
      pending={recordings.isPending}
      failed={recordings.isError}
      compact
      emptyText={processing > 0 ? null : t('recordings.roomEmptyText')}
    />
  )
}

/** The recordings of every room of the person */
export function RecordingsScreen(): ReactElement {
  const t = useT()
  const [q, setQ] = useState('')
  const recordings = useMyRecordings(q)
  useDocumentTitle(t('recordings.title'))
  return (
    <ListPane>
      <ListHeader
        title={t('recordings.title')}
        searchLabel={t('recordings.search')}
        search={q}
        onSearch={setQ}
      />
      <Recordings
        recordings={recordings.data}
        pending={recordings.isPending}
        failed={recordings.isError}
        emptyText={q ? t('recordings.noMatch') : t('recordings.emptyText')}
      />
    </ListPane>
  )
}
