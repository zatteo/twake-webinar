import { Icon, Peoples, Trash } from '@linagora/twake-icons'
import {
  Chip,
  Empty,
  Link,
  ListSkeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
  useBreakpoints
} from '@linagora/twake-mui'
import { useState, type ReactElement } from 'react'
import { Link as RouterLink } from 'react-router'

import type { Room } from '@/domain/room'
import { RowMenu } from '@/ds/RowMenu/RowMenu'
import { AdminView } from '@/ui/admin/AdminView'
import { useT } from '@/ui/i18n/useI18n'
import { useAdminRooms } from '@/ui/queries/admin'
import { useDeleteRoom } from '@/ui/queries/rooms'
import { ListSearch } from '@/ui/shell/ListSearch'
import { ShortDate } from '@/ui/shell/ShortDate'
import { useConfirmDelete } from '@/ui/shell/useConfirmDelete'

// The name takes the width the other columns leave, and is cut if longer
const NAME = 'u-w-100 u-maw-1'
// A long name or address is cut too
const OWNER = 'u-maw-5 u-pr-2'
const LAST_SESSION = 'u-pr-1'

/** A room of the organization: its name opens it, as its owner would. */
function AdminRoomRow({
  room,
  onDelete
}: {
  room: Room
  onDelete: () => void
}): ReactElement {
  const t = useT()
  const { isMobile } = useBreakpoints()
  const confirmDelete = useConfirmDelete()
  return (
    <TableRow hover data-testid="admin-room-row">
      <TableCell className={NAME}>
        <div className="u-flex u-flex-items-center">
          <Icon className="u-mr-1 u-flex-shrink-0" icon={Peoples} />
          <Link
            component={RouterLink}
            to={`/rooms/${room.friendlyId}`}
            color="inherit"
            underline="hover"
            className="u-ellipsis"
          >
            {room.name}
          </Link>
        </div>
      </TableCell>
      {!isMobile && (
        <TableCell className={OWNER}>
          <Typography variant="body2" color="textSecondary" noWrap>
            {room.owner.name ?? room.owner.email}
          </Typography>
        </TableCell>
      )}
      <TableCell className={LAST_SESSION}>
        {room.online ? (
          <Chip size="small" color="success" label={t('rooms.online')} />
        ) : room.lastSession ? (
          <ShortDate value={room.lastSession} />
        ) : (
          <Typography variant="body2" color="textSecondary" noWrap>
            {t('rooms.noSession')}
          </Typography>
        )}
      </TableCell>
      <TableCell padding="none" align="right">
        <RowMenu
          label={t('common.moreActions', { name: room.name })}
          sections={[
            [
              {
                label: t('room.delete'),
                icon: Trash,
                danger: true,
                onClick: () => {
                  confirmDelete({
                    title: t('room.delete'),
                    text: t('room.deleteConfirm', { name: room.name }),
                    onConfirm: onDelete
                  })
                }
              }
            ]
          ]}
        />
      </TableCell>
    </TableRow>
  )
}

export function RoomsAdmin(): ReactElement {
  const t = useT()
  const { isMobile } = useBreakpoints()
  const [q, setQ] = useState('')
  const rooms = useAdminRooms(q)
  const remove = useDeleteRoom()
  return (
    <AdminView
      section="rooms"
      search={
        <ListSearch label={t('rooms.search')} value={q} onChange={setQ} />
      }
      failed={rooms.isError}
    >
      {rooms.isPending && <ListSkeleton count={4} />}
      {rooms.data?.length === 0 && (
        <Empty iconLook="tile" icon={Peoples} title={t('rooms.noMatch')} />
      )}
      {rooms.data && rooms.data.length > 0 && (
        <div data-testid="admin-rooms">
          <Table>
            <TableHead>
              <TableRow>
                <TableCell className={NAME}>
                  {t('rooms.columns.name')}
                </TableCell>
                {!isMobile && (
                  <TableCell className={OWNER}>
                    {t('rooms.columns.owner')}
                  </TableCell>
                )}
                <TableCell className={LAST_SESSION}>
                  <span className="u-ellipsis">
                    {t('rooms.columns.lastSession')}
                  </span>
                </TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rooms.data.map(room => (
                <AdminRoomRow
                  key={room.id}
                  room={room}
                  onDelete={() => {
                    remove.mutate(room.friendlyId)
                  }}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </AdminView>
  )
}
