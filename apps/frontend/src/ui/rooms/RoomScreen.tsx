import { Icon, PersonAdd, Previous } from '@linagora/twake-icons'
import {
  Alert,
  Chip,
  CircularProgress,
  Button,
  IconButton,
  Tab,
  Tabs,
  Tooltip,
  Typography,
  useBreakpoints
} from '@linagora/twake-mui'
import { useId, useState, type ReactElement } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'

import { ApiError } from '@/application/api'
import { scopeOf, type RoomDetails, type RoomScope } from '@/domain/room'
import { ListPane } from '@/ds/AppFrame/AppFrame'
import { LinkField } from '@/ds/LinkField/LinkField'
import { SessionIcon } from '@/ds/SessionIcon/SessionIcon'
import { useT } from '@/ui/i18n/useI18n'
import { useRoomRecordings } from '@/ui/queries/recordings'
import { useRoom } from '@/ui/queries/rooms'
import { RoomRecordings } from '@/ui/recordings/RecordingsScreen'
import { joinLink, useCopyLink } from '@/ui/rooms/roomLink'
import { RoomMenu } from '@/ui/rooms/RoomMenu'
import { RoomPeople } from '@/ui/rooms/RoomPeople'
import { RoomPresentation } from '@/ui/rooms/RoomPresentation'
import { RoomSettingsList } from '@/ui/rooms/RoomSettingsList'
import { RoomStatus } from '@/ui/rooms/RoomStatus'
import {
  roomPath,
  ROOMS_HOME,
  roomTabs,
  type RoomTab
} from '@/ui/rooms/sections'
import { ShareDialog } from '@/ui/rooms/ShareDialog'
import { useCanShare } from '@/ui/rooms/useCanShare'
import { useStartRoom } from '@/ui/rooms/useStartRoom'
import { useDocumentTitle } from '@/ui/useDocumentTitle'

function TabContent({
  tab,
  room,
  scope,
  onShare
}: {
  tab: RoomTab
  room: RoomDetails
  scope: RoomScope
  onShare: () => void
}): ReactElement {
  const t = useT()
  switch (tab) {
    case 'general':
      return (
        <>
          <RoomPresentation room={room} manage={scope === 'mine'} />
          {scope === 'mine' && <RoomPeople room={room} onManage={onShare} />}
        </>
      )
    case 'recordings':
      return (
        <>
          {room.recordingsProcessing > 0 && (
            <Chip
              className="u-mb-1"
              variant="outlined"
              icon={<CircularProgress size={14} />}
              label={t('room.processing', {
                smart_count: room.recordingsProcessing
              })}
            />
          )}
          <RoomRecordings
            friendlyId={room.friendlyId}
            processing={room.recordingsProcessing}
          />
        </>
      )
    case 'settings':
      return <RoomSettingsList room={room} />
  }
}

/**
 * Shares the room, starts or joins its session; its owner renames and
 * deletes it from the menu beside them. A phone has room for the session
 * only: the menu shares the room too.
 */
function RoomActions({
  room,
  onShare
}: {
  room: RoomDetails
  onShare: () => void
}): ReactElement {
  const t = useT()
  const navigate = useNavigate()
  const { start, pending } = useStartRoom()
  const canShare = useCanShare(room)
  const { isMobile } = useBreakpoints()
  return (
    <div className="u-flex u-flex-items-center u-flex-shrink-0 u-ml-auto">
      {canShare && !isMobile && (
        <Button
          variant="ghost"
          color="secondary"
          className="u-mr-half"
          startIcon={<Icon icon={PersonAdd} />}
          onClick={onShare}
        >
          {t('share.open')}
        </Button>
      )}
      <Button
        variant="ghost"
        color="secondary"
        startIcon={<SessionIcon />}
        disabled={pending}
        onClick={() => {
          start(room.friendlyId)
        }}
        data-testid="room-start"
      >
        {room.online ? t('rooms.join') : t('rooms.start')}
      </Button>
      {scopeOf(room) === 'mine' && (
        <div className="u-ml-half">
          <RoomMenu
            room={room}
            sharing={isMobile}
            onDeleted={() => void navigate(ROOMS_HOME, { replace: true })}
            data-testid="room-page-menu"
          />
        </div>
      )}
    </div>
  )
}

/** The link of a loaded room, its tabs, and the content of the one shown */
function RoomTabs({
  room,
  scope,
  tab,
  onShare
}: {
  room: RoomDetails
  scope: RoomScope
  tab: RoomTab
  onShare: () => void
}): ReactElement {
  const t = useT()
  const id = useId()
  const copyLink = useCopyLink()
  const recordings = useRoomRecordings(
    room.friendlyId,
    room.recordingsProcessing > 0
  )
  const counts: Record<RoomTab, number> = {
    general: 0,
    recordings: recordings.data?.length ?? 0,
    settings: 0
  }
  return (
    <>
      <LinkField
        className="u-mb-1"
        href={joinLink(room.friendlyId)}
        copyLabel={t('rooms.copyShort')}
        copyName={t('rooms.copy')}
        onCopy={() => {
          copyLink(room.friendlyId)
        }}
        data-testid="room-link"
      />
      <Tabs
        className="u-mb-1 u-flex-shrink-0"
        variant="scrollable"
        scrollButtons={false}
        value={tab}
        aria-label={t('room.tabsLabel', { name: room.name })}
      >
        {roomTabs(scope).map(each => (
          <Tab
            key={each}
            value={each}
            label={
              counts[each] > 0 ? (
                <span className="u-flex u-flex-items-center">
                  {t(`room.views.${each}`)}
                  <Chip
                    size="small"
                    label={counts[each]}
                    className="u-ml-half"
                  />
                </span>
              ) : (
                t(`room.views.${each}`)
              )
            }
            id={`${id}-${each}`}
            aria-controls={`${id}-panel`}
            component={Link}
            to={roomPath(scope, room.friendlyId, each)}
            replace
            data-testid={`room-tab-${each}`}
          />
        ))}
      </Tabs>
      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-${tab}`}
        data-testid={`room-panel-${tab}`}
      >
        <TabContent tab={tab} room={room} scope={scope} onShare={onShare} />
      </div>
    </>
  )
}

/** The way back to the list, the name of the room, what it is at, its actions */
function RoomHeader({
  room,
  title,
  onShare
}: {
  room: RoomDetails | undefined
  title: string
  onShare: () => void
}): ReactElement {
  const t = useT()
  const navigate = useNavigate()
  const back = t('room.back', { list: t('rooms.title') })
  return (
    <div className="u-flex u-flex-items-center u-mb-1">
      <Tooltip title={back}>
        <IconButton
          className="u-mr-half"
          aria-label={back}
          onClick={() => void navigate(ROOMS_HOME)}
        >
          <Icon icon={Previous} />
        </IconButton>
      </Tooltip>
      <div className="u-ellipsis u-mr-1">
        <Typography
          variant="subtitle1"
          component="h1"
          noWrap
          data-testid="room-title"
        >
          {title}
        </Typography>
        {room && (
          <div className="u-flex u-flex-items-center">
            {room.online && (
              <Chip
                square
                size="small"
                color="success"
                label={t('rooms.online')}
                className="u-mr-half u-flex-shrink-0"
                data-testid="room-online"
              />
            )}
            <RoomStatus room={room} />
          </div>
        )}
      </div>
      {room && <RoomActions room={room} onShare={onShare} />}
    </div>
  )
}

/**
 * The page of a room, opened by a click on its row or from its menu:
 * its details, its recordings and its settings, each in a tab with its own
 * address. Each change is saved at once.
 */
export function RoomScreen({ scope }: { scope: RoomScope }): ReactElement {
  const t = useT()
  const { friendlyId = '', view = 'general' } = useParams()
  const room = useRoom(friendlyId)
  const [sharing, setSharing] = useState(false)
  const name = room.data?.name ?? t('room.detail')
  useDocumentTitle(name)

  // A room shared with the user has its own address, without settings
  if (scope === 'mine' && room.data?.access === 'shared') {
    return <Navigate to={roomPath('shared', friendlyId)} replace />
  }
  // A tab the user cannot see, or none of the room: its details
  const tab = roomTabs(scope).find(each => each === view)
  if (tab === undefined) {
    return <Navigate to={roomPath(scope, friendlyId)} replace />
  }
  const share = () => {
    setSharing(true)
  }
  return (
    <ListPane data-testid="room-detail">
      <RoomHeader room={room.data} title={name} onShare={share} />
      {room.isSuccess ? (
        <RoomTabs room={room.data} scope={scope} tab={tab} onShare={share} />
      ) : room.isPending ? (
        <CircularProgress aria-label={t('app.loading')} />
      ) : (
        <Alert severity="error" role="alert">
          {room.error instanceof ApiError && room.error.status === 404
            ? t('app.notFound')
            : t('app.error')}
        </Alert>
      )}
      {room.isSuccess && (
        <ShareDialog
          room={room.data}
          open={sharing}
          onClose={() => {
            setSharing(false)
          }}
        />
      )}
    </ListPane>
  )
}
