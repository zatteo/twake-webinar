import { Icon, Link, Peoples } from '@linagora/twake-icons'
import { Button, IconButton, Tooltip, Typography } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

import { liveRooms, type Room } from '@/domain/room'
import { LineBanner, LineBanners } from '@/ds/LineBanner/LineBanner'
import { SessionIcon } from '@/ds/SessionIcon/SessionIcon'
import { useT } from '@/ui/i18n/useI18n'
import { useRooms } from '@/ui/queries/rooms'
import { useCopyLink } from '@/ui/rooms/roomLink'
import { useStartRoom } from '@/ui/rooms/useStartRoom'

function LiveRoom({ room }: { room: Room }): ReactElement {
  const t = useT()
  const copyLink = useCopyLink()
  const { start, pending } = useStartRoom()
  const { participants } = room
  return (
    <LineBanner
      data-testid="live-room"
      icon={<SessionIcon />}
      actions={
        <div className="u-flex u-flex-items-center u-flex-shrink-0">
          <Tooltip title={t('rooms.copy')}>
            <IconButton
              size="small"
              className="u-mr-half"
              aria-label={`${t('rooms.copy')} ${room.name}`}
              onClick={() => {
                copyLink(room.friendlyId)
              }}
            >
              <Icon icon={Link} />
            </IconButton>
          </Tooltip>
          <Button
            variant="contained"
            size="small"
            disabled={pending}
            aria-label={`${t('rooms.join')} ${room.name}`}
            onClick={() => {
              start(room.friendlyId)
            }}
          >
            {t('rooms.join')}
          </Button>
        </div>
      }
    >
      <Typography variant="body2" component="span" noWrap>
        {room.name}
      </Typography>
      {participants !== null && (
        <Tooltip title={t('room.participants', { smart_count: participants })}>
          <Typography
            variant="caption"
            component="span"
            color="textPrimary"
            className="u-flex u-flex-items-center u-flex-shrink-0"
          >
            <Icon icon={Peoples} size={12} aria-hidden className="u-mr-half" />
            <span aria-hidden="true">{participants}</span>
            <span className="u-visuallyhidden">
              {t('room.participants', { smart_count: participants })}
            </span>
          </Typography>
        </Tooltip>
      )}
    </LineBanner>
  )
}

/**
 * The last rooms started that the user can join, their own and those shared
 * with them, above every view. The list of rooms shows the others.
 */
export function LiveRoomsBanner(): ReactElement | null {
  const t = useT()
  const rooms = useRooms()
  const live = liveRooms(rooms.data ?? [])
  if (live.length === 0) return null
  return (
    <LineBanners aria-label={t('liveRooms.label')}>
      {live.map(room => (
        <LiveRoom key={room.id} room={room} />
      ))}
    </LineBanners>
  )
}
