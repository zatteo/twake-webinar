import { Tooltip, Typography } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import type { Room } from '@/domain/room'
import { formatDate, formatSessionDate, useLang, useT } from '@/ui/i18n/useI18n'

/**
 * What a room is at, under its name: how many people are in its session,
 * else when the last one was, or when the room was created without any.
 */
export function RoomStatus({
  room,
  created = false
}: {
  room: Room
  /** Says when the room was created, even after a session: a list sorted by it */
  created?: boolean
}): ReactElement | null {
  const t = useT()
  const lang = useLang()
  if (room.online) {
    if (room.participants === null) return null
    return (
      <Typography variant="caption" color="textSecondary" noWrap>
        {t('room.participants', { smart_count: room.participants })}
      </Typography>
    )
  }
  const session = created ? null : room.lastSession
  const date = session ?? room.createdAt
  return (
    <Tooltip title={formatDate(date, lang)} describeChild>
      <Typography variant="caption" color="textSecondary" noWrap>
        {t(session ? 'rooms.lastSession' : 'rooms.created', {
          date: formatSessionDate(date, lang)
        })}
      </Typography>
    </Tooltip>
  )
}
