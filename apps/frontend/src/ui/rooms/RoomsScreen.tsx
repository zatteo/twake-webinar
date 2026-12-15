import {
  Icon,
  Link,
  Magnifier,
  Peoples,
  Plus,
  Sharings
} from '@linagora/twake-icons'
import {
  Alert,
  Avatar,
  Button,
  Chip,
  Empty,
  IconButton,
  ListSkeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
  useTheme
} from '@linagora/twake-mui'
import { useState, type MouseEvent, type ReactElement } from 'react'
import { useNavigate, useSearchParams } from 'react-router'

import {
  isRoomFilter,
  matchingRooms,
  passesFilter,
  ROOM_FILTERS,
  scopeOf,
  sortedRooms,
  type Room,
  type RoomSortKey
} from '@/domain/room'
import { ListPane } from '@/ds/AppFrame/AppFrame'
import { SessionIcon } from '@/ds/SessionIcon/SessionIcon'
import { SortMenu } from '@/ds/SortMenu/SortMenu'
import { useLang, useT } from '@/ui/i18n/useI18n'
import { useRooms } from '@/ui/queries/rooms'
import { useCopyLink } from '@/ui/rooms/roomLink'
import { RoomMenu } from '@/ui/rooms/RoomMenu'
import { RoomStatus } from '@/ui/rooms/RoomStatus'
import { roomPath, roomsPath } from '@/ui/rooms/sections'
import { useStartRoom } from '@/ui/rooms/useStartRoom'
import { ListHeader } from '@/ui/shell/ListHeader'
import { useNewRoom } from '@/ui/shell/Shell'
import { useDocumentTitle } from '@/ui/useDocumentTitle'

/** A double click opens a room: it selects no text */
const keepSelection = (event: MouseEvent) => {
  if (event.detail > 1) event.preventDefault()
}

/** On a button or a link of the row, or in its menu, rendered outside it */
const isOnControl = (event: MouseEvent<HTMLElement>): boolean => {
  const target = event.target as Element
  return (
    !event.currentTarget.contains(target) ||
    target.closest('button, a, input, [role="menuitem"]') !== null
  )
}

/**
 * A room of the list: its name, what it is at, and its actions. A double
 * click opens it, as a folder of Twake Drive, and so does its menu.
 */
function RoomRow({ room }: { room: Room }): ReactElement {
  const t = useT()
  const { palette } = useTheme().vars
  const navigate = useNavigate()
  const { start, pending } = useStartRoom()
  const copyLink = useCopyLink()
  const scope = scopeOf(room)
  const startLabel = room.online ? t('rooms.join') : t('rooms.start')
  return (
    <TableRow
      hover
      data-testid="room-row"
      onMouseDown={keepSelection}
      onDoubleClick={event => {
        if (!isOnControl(event)) void navigate(roomPath(scope, room.friendlyId))
      }}
    >
      <TableCell className="u-w-100 u-maw-1">
        <div className="u-flex u-flex-items-center u-pv-half">
          <Avatar
            aria-hidden="true"
            className="u-mr-1 u-flex-shrink-0"
            color={palette.action.hover}
            textColor={palette.text.primary}
          >
            <Icon icon={Peoples} />
          </Avatar>
          <div className="u-ellipsis">
            <Typography variant="body2" color="textPrimary" noWrap>
              {room.name}
            </Typography>
            <RoomStatus room={room} />
            {scope === 'shared' && (
              <Typography
                variant="caption"
                color="textSecondary"
                component="p"
                noWrap
              >
                {t('rooms.sharedBy', {
                  name: room.owner.name ?? room.owner.email
                })}
              </Typography>
            )}
          </div>
        </div>
      </TableCell>
      <TableCell padding="none" align="right">
        {room.online && (
          <Chip
            square
            size="small"
            color="success"
            label={t('rooms.online')}
            className="u-mr-half"
          />
        )}
      </TableCell>
      <TableCell padding="none" align="right">
        <div className="u-flex u-flex-items-center u-flex-justify-end">
          <div className="u-mr-half u-dn-s">
            <Tooltip title={t('rooms.copy')}>
              <IconButton
                size="medium"
                aria-label={`${t('rooms.copy')} ${room.name}`}
                onClick={() => {
                  copyLink(room.friendlyId)
                }}
              >
                <Icon icon={Link} />
              </IconButton>
            </Tooltip>
          </div>
          <RoomMenu room={room} inRow />
          <div className="u-ml-1 u-dn-s">
            <Button
              variant="ghost"
              color="inherit"
              data-testid="start-meeting"
              disabled={pending}
              startIcon={<SessionIcon />}
              aria-label={`${startLabel} ${room.name}`}
              onClick={() => {
                start(room.friendlyId)
              }}
            >
              {startLabel}
            </Button>
          </div>
        </div>
      </TableCell>
    </TableRow>
  )
}

/** The sorts of the list, as `key-direction` */
const SORTS = [
  'lastSession-desc',
  'lastSession-asc',
  'name-asc',
  'name-desc'
] as const

type Sort = (typeof SORTS)[number]

const SORT_OF: Record<Sort, { by: RoomSortKey; direction: 'asc' | 'desc' }> = {
  'lastSession-desc': { by: 'lastSession', direction: 'desc' },
  'lastSession-asc': { by: 'lastSession', direction: 'asc' },
  'name-asc': { by: 'name', direction: 'asc' },
  'name-desc': { by: 'name', direction: 'desc' }
}

/** Every room of the person, their own and those shared with them */
export function RoomsScreen(): ReactElement {
  const t = useT()
  const lang = useLang()
  const newRoom = useNewRoom()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [search, setSearch] = useState('')
  // As in Twake Drive, the latest first
  const [sort, setSort] = useState<Sort>('lastSession-desc')
  const asked = params.get('show')
  const filter = isRoomFilter(asked) ? asked : 'all'
  const rooms = useRooms()
  const listed = (rooms.data ?? []).filter(room => passesFilter(room, filter))
  const shown = sortedRooms(matchingRooms(listed, search), SORT_OF[sort], lang)
  useDocumentTitle(t('rooms.title'))
  return (
    <ListPane>
      <ListHeader
        title={t('rooms.title')}
        searchLabel={t('rooms.search')}
        search={search}
        onSearch={setSearch}
      />
      <div className="u-flex u-flex-items-center u-flex-wrap u-flex-justify-between u-mb-1">
        <div role="group" aria-label={t('rooms.filter')}>
          {ROOM_FILTERS.map(value => (
            <Chip
              key={value}
              className="u-mr-half"
              variant={value === filter ? 'filled' : 'outlined'}
              color={value === filter ? 'primary' : 'default'}
              label={t(`rooms.filters.${value}`)}
              aria-pressed={value === filter}
              onClick={() => void navigate(roomsPath(value), { replace: true })}
            />
          ))}
        </div>
        <SortMenu
          label={t('rooms.sort')}
          options={SORTS.map(value => ({
            value,
            label: t(`rooms.sorts.${value}`)
          }))}
          value={sort}
          onChange={setSort}
        />
      </div>
      {rooms.isPending && <ListSkeleton count={4} />}
      {rooms.isError && (
        <Alert severity="error" role="alert">
          {t('app.error')}
        </Alert>
      )}
      {rooms.data && listed.length === 0 && (
        <Empty
          iconLook="tile"
          icon={filter === 'shared' ? Sharings : Peoples}
          title={
            filter === 'shared'
              ? t('rooms.sharedEmptyTitle')
              : t('rooms.emptyTitle')
          }
          text={filter === 'shared' ? t('rooms.sharedEmpty') : t('rooms.empty')}
        >
          {filter !== 'shared' && (
            <Button
              variant="contained"
              className="u-mt-1"
              startIcon={<Icon icon={Plus} />}
              onClick={newRoom}
            >
              {t('rooms.new')}
            </Button>
          )}
        </Empty>
      )}
      {listed.length > 0 && shown.length === 0 && (
        <Empty iconLook="tile" icon={Magnifier} title={t('rooms.noMatch')} />
      )}
      {shown.length > 0 && (
        <Table>
          <TableHead className="u-visuallyhidden">
            <TableRow>
              <TableCell>{t('rooms.columns.name')}</TableCell>
              <TableCell />
              <TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map(room => (
              <RoomRow key={room.id} room={room} />
            ))}
          </TableBody>
        </Table>
      )}
    </ListPane>
  )
}
