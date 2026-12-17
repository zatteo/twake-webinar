import { Icon, Link, Peoples } from '@linagora/twake-icons'
import {
  Button,
  IconButton,
  ProgressionBanner,
  Stack,
  Tooltip,
  Typography,
  useTheme
} from '@linagora/twake-mui'
import { useEffect, useState, type ReactElement } from 'react'

import { liveRooms, type Room } from '@/domain/room'
import { SessionIcon } from '@/ds/SessionIcon/SessionIcon'
import { useT } from '@/ui/i18n/useI18n'
import { useRooms } from '@/ui/queries/rooms'
import { useCopyLink } from '@/ui/rooms/roomLink'
import { useStartRoom } from '@/ui/rooms/useStartRoom'

// Where the browser keeps the banners its user has hidden, for all its tabs
const HIDDEN = 'webinar.liveRooms.hidden'

/** A session of a room: a banner hidden for one shows again for the next */
const sessionOf = (room: Room): string => `${room.id}@${room.lastSession ?? ''}`

function storedHidden(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(HIDDEN) ?? '[]')
    return Array.isArray(stored)
      ? stored.filter(each => typeof each === 'string')
      : []
  } catch {
    return []
  }
}

function LiveRoom({
  room,
  onHide
}: {
  room: Room
  onHide: () => void
}): ReactElement {
  const t = useT()
  const copyLink = useCopyLink()
  const { start, pending } = useStartRoom()
  const { palette } = useTheme().vars
  const { participants } = room
  return (
    <ProgressionBanner
      // An alert by default: it would interrupt screen readers at each change
      role="group"
      data-testid="live-room"
      progressBar={false}
      color={palette.background.default}
      // Its icon and its buttons are in the line of its name, centred on it:
      // the banner would draw the icon at its top, and the buttons, as its
      // action, at its far right. The name is 12px from the icon, as in the
      // banner, and the rest 16px apart.
      icon={false}
      // "Hide", not "Close", which would read as ending the meeting
      onClose={onHide}
      closeText={`${t('liveRooms.hide')} ${room.name}`}
      slotProps={{
        closeButton: { title: t('liveRooms.hide') },
        // Under 900px the banner gives its action the whole width, to wrap it
        // under the text. Without an icon it does not wrap, and leaves 8px to
        // the text.
        action: { className: 'u-w-auto' }
      }}
      text={
        <span
          className="u-flex u-flex-items-center u-flex-wrap"
          data-testid="live-room-line"
        >
          <Stack
            component="span"
            direction="row"
            spacing={1.5}
            className="u-flex-items-center"
            data-testid="live-room-name"
          >
            <SessionIcon />
            <span>{room.name}</span>
          </Stack>
          {participants !== null && (
            <Tooltip
              title={t('room.participants', { smart_count: participants })}
            >
              <Typography
                variant="caption"
                component="span"
                color="textPrimary"
                className="u-flex u-flex-items-center u-flex-shrink-0 u-ml-1"
              >
                <Icon icon={Peoples} size={12} className="u-mr-half" />
                <span aria-hidden="true">{participants}</span>
                <span className="u-visuallyhidden">
                  {t('room.participants', { smart_count: participants })}
                </span>
              </Typography>
            </Tooltip>
          )}
          <Tooltip title={t('rooms.copy')}>
            <IconButton
              size="small"
              // With its own 8px around the icon
              className="u-mh-half"
              aria-label={`${t('rooms.copy')} ${room.name}`}
              onClick={() => {
                copyLink(room.friendlyId)
              }}
            >
              <Icon icon={Link} />
            </IconButton>
          </Tooltip>
          <Button
            size="small"
            disabled={pending}
            aria-label={`${t('rooms.join')} ${room.name}`}
            onClick={() => {
              start(room.friendlyId)
            }}
          >
            {t('rooms.join')}
          </Button>
        </span>
      }
    />
  )
}

/**
 * The last rooms started that the user can join, their own and those shared
 * with them, above every view. The list of rooms shows the others, and
 * those whose banner the user has hidden: for their session in progress, in
 * this browser.
 */
export function LiveRoomsBanner(): ReactElement | null {
  const t = useT()
  const rooms = useRooms()
  const [hidden, setHidden] = useState(storedHidden)
  // Another tab has hidden one
  useEffect(() => {
    const follow = (event: StorageEvent) => {
      if (event.key === HIDDEN) setHidden(storedHidden())
    }
    window.addEventListener('storage', follow)
    return () => {
      window.removeEventListener('storage', follow)
    }
  }, [])
  const online = (rooms.data ?? []).filter(room => room.online)
  const live = liveRooms(online).filter(
    room => !hidden.includes(sessionOf(room))
  )
  const hide = (room: Room) => {
    // The sessions that have ended are forgotten
    const sessions = online.map(sessionOf)
    const next = [
      ...hidden.filter(each => sessions.includes(each)),
      sessionOf(room)
    ]
    setHidden(next)
    try {
      localStorage.setItem(HIDDEN, JSON.stringify(next))
    } catch {
      // Without storage, hidden until the page is loaded again
    }
  }
  if (live.length === 0) return null
  return (
    <section
      aria-label={t('liveRooms.label')}
      // Several on a phone scroll, and leave room to the view
      className="u-mah-5 u-ov-auto u-flex-shrink-0"
    >
      {live.map(room => (
        <LiveRoom
          key={room.id}
          room={room}
          onHide={() => {
            hide(room)
          }}
        />
      ))}
    </section>
  )
}
