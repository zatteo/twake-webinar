import { Link, Pen, Share, Trash } from '@linagora/twake-icons'
import { useState, type ReactElement } from 'react'
import { useNavigate } from 'react-router'

import { scopeOf, type Room } from '@/domain/room'
import { ConfirmDialog } from '@/ds/ConfirmDialog/ConfirmDialog'
import { PlayIcon } from '@/ds/PlayIcon/PlayIcon'
import { RowMenu, type RowMenuItem } from '@/ds/RowMenu/RowMenu'
import { useT } from '@/ui/i18n/useI18n'
import { useDeleteRoom, useRenameRoom, useRoom } from '@/ui/queries/rooms'
import { RenameDialog } from '@/ui/rooms/RenameDialog'
import { useCopyLink } from '@/ui/rooms/roomLink'
import { ROOM_VIEW_ICONS, roomPath, roomViews } from '@/ui/rooms/sections'
import { ShareDialog } from '@/ui/rooms/ShareDialog'
import { useCanShare } from '@/ui/rooms/useCanShare'
import { useStartRoom } from '@/ui/rooms/useStartRoom'

type Opened = 'share' | 'rename' | 'delete' | null

/** The share dialog of a room of the list, once its members are read */
function RoomShareDialog({
  friendlyId,
  onClose
}: {
  friendlyId: string
  onClose: () => void
}): ReactElement | null {
  const room = useRoom(friendlyId)
  if (!room.data) return null
  return <ShareDialog room={room.data} open onClose={onClose} />
}

/**
 * The "more actions" of a room. In its row: anyone starts or joins its
 * session and copies its link (a narrow row has no room for both), then
 * opens its page; its owner also shares, renames and deletes it. On its page,
 * which has its own buttons for the session, the link, the tabs and the
 * sharing: its settings, its renaming and its deletion.
 */
export function RoomMenu({
  room,
  inRow = false,
  onDeleted,
  'data-testid': testId = 'room-menu'
}: {
  room: Room
  inRow?: boolean
  /** Once the room is deleted, as leaving its page */
  onDeleted?: () => void
  'data-testid'?: string
}): ReactElement {
  const t = useT()
  const navigate = useNavigate()
  const [opened, setOpened] = useState<Opened>(null)
  const close = () => {
    setOpened(null)
  }
  const rename = useRenameRoom(room.friendlyId, close)
  const remove = useDeleteRoom(() => {
    close()
    onDeleted?.()
  })
  const { start, pending } = useStartRoom()
  const copyLink = useCopyLink()
  const scope = scopeOf(room)
  const owner = scope === 'mine'
  const canShare = useCanShare(room)
  const views = inRow ? roomViews(scope) : (['settings'] as const)
  // As in Twake Drive: the session first, then the room, its sharing, and
  // its deletion apart at the end
  const meeting: RowMenuItem[] = [
    {
      label: room.online ? t('rooms.join') : t('rooms.start'),
      icon: PlayIcon,
      disabled: pending,
      onClick: () => {
        start(room.friendlyId)
      }
    },
    {
      label: t('rooms.copy'),
      icon: Link,
      onClick: () => {
        copyLink(room.friendlyId)
      }
    }
  ]
  const pages: RowMenuItem[] = views.map(view => ({
    label: t(`room.views.${view}`),
    icon: ROOM_VIEW_ICONS[view],
    onClick: () => void navigate(roomPath(scope, room.friendlyId, view))
  }))
  const share: RowMenuItem = {
    label: t('share.open'),
    icon: Share,
    onClick: () => {
      setOpened('share')
    }
  }
  const renaming: RowMenuItem = {
    label: t('common.rename'),
    icon: Pen,
    onClick: () => {
      setOpened('rename')
    }
  }
  const deletion: RowMenuItem = {
    label: t('room.delete'),
    icon: Trash,
    danger: true,
    onClick: () => {
      setOpened('delete')
    }
  }
  const sections: RowMenuItem[][] = inRow
    ? [
        meeting,
        pages,
        [...(canShare ? [share] : []), ...(owner ? [renaming] : [])],
        owner ? [deletion] : []
      ]
    : [[...pages, renaming], [deletion]]
  return (
    <>
      <RowMenu
        label={t('common.moreActions', { name: room.name })}
        sections={sections}
        size="medium"
        data-testid={testId}
      />
      {opened === 'share' && (
        <RoomShareDialog friendlyId={room.friendlyId} onClose={close} />
      )}
      <RenameDialog
        open={opened === 'rename'}
        title={t('room.renameTitle')}
        label={t('rooms.name')}
        initial={room.name}
        pending={rename.isPending}
        failed={rename.isError}
        onSubmit={name => {
          rename.mutate(name)
        }}
        onClose={close}
      />
      <ConfirmDialog
        open={opened === 'delete'}
        danger
        title={t('room.delete')}
        text={t('room.deleteConfirm', { name: room.name })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          remove.mutate(room.friendlyId)
        }}
        onClose={close}
      />
    </>
  )
}
