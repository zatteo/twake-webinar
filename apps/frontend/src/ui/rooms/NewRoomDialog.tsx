import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogCloseButton,
  DialogContent,
  TextField,
  Typography
} from '@linagora/twake-mui'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
  type SubmitEvent
} from 'react'
import { useNavigate } from 'react-router'

import { ApiError } from '@/application/api'
import type { Room } from '@/domain/room'
import { LinkField } from '@/ds/LinkField/LinkField'
import { RoomPicture } from '@/ds/RoomPicture/RoomPicture'
import { useT } from '@/ui/i18n/useI18n'
import { useMe } from '@/ui/queries/account'
import { useCreateRoom } from '@/ui/queries/rooms'
import { joinLink, useCopyLink } from '@/ui/rooms/roomLink'
import { roomPath } from '@/ui/rooms/sections'
import { useStartRoom } from '@/ui/rooms/useStartRoom'

/** The head of a step: the picture of a room over its title, centred */
function StepHead({
  titleId,
  children
}: {
  titleId: string
  children: ReactNode
}): ReactElement {
  return (
    <div className="u-flex u-flex-column u-flex-items-center">
      <RoomPicture />
      <Typography
        id={titleId}
        variant="h3"
        component="h2"
        className="u-mv-1 u-ta-center"
      >
        {children}
      </Typography>
    </div>
  )
}

/** Asks the name of the room, which has no link before it has one */
function NameStep({
  titleId,
  input,
  onCreated,
  onClose
}: {
  titleId: string
  input: RefObject<HTMLInputElement | null>
  onCreated: (room: Room) => void
  onClose: () => void
}): ReactElement {
  const t = useT()
  const me = useMe()
  const [name, setName] = useState('')
  const create = useCreateRoom(onCreated)
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (name.trim()) create.mutate(name)
  }
  const limitReached =
    create.error instanceof ApiError && create.error.code === 'room_limit'
  return (
    <form onSubmit={submit}>
      <DialogContent className="u-pt-2-half">
        <StepHead titleId={titleId}>{t('rooms.new')}</StepHead>
        <TextField
          inputRef={input}
          fullWidth
          margin="dense"
          label={t('rooms.name')}
          value={name}
          onChange={event => {
            setName(event.target.value)
          }}
          slotProps={{ htmlInput: { maxLength: 255 } }}
        />
        {limitReached && (
          <Alert severity="warning" className="u-mt-1">
            {t('rooms.limit', { count: me.data?.limits.roomLimit ?? 0 })}
          </Alert>
        )}
        {create.isError && !limitReached && (
          <Alert severity="error" role="alert" className="u-mt-1">
            {t('app.error')}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="ghost" color="secondary" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={!name.trim() || create.isPending}
        >
          {t('rooms.create')}
        </Button>
      </DialogActions>
    </form>
  )
}

/** Gives the link of the room just created, and its session to join */
function ReadyStep({
  titleId,
  room,
  onConfigure
}: {
  titleId: string
  room: Room
  onConfigure: () => void
}): ReactElement {
  const t = useT()
  const copyLink = useCopyLink()
  const { start, pending } = useStartRoom()
  const joinButton = useRef<HTMLButtonElement>(null)
  // The button just pressed is gone: the focus stays in the dialog
  useEffect(() => {
    joinButton.current?.focus()
  }, [])
  return (
    <>
      <DialogContent className="u-flex u-flex-column u-flex-items-center u-pt-2-half">
        <StepHead titleId={titleId}>{t('rooms.ready.title')}</StepHead>
        <Typography className="u-mb-1 u-maw-100 u-ellipsis" noWrap>
          {room.name}
        </Typography>
        <LinkField
          href={joinLink(room.friendlyId)}
          copyLabel={t('rooms.copyShort')}
          copyName={t('rooms.copy')}
          onCopy={() => {
            copyLink(room.friendlyId)
          }}
        />
        <Typography
          variant="caption"
          color="textSecondary"
          className="u-mt-half"
        >
          {t('rooms.ready.hint')}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button variant="ghost" color="secondary" onClick={onConfigure}>
          {t('rooms.ready.configure')}
        </Button>
        <Button
          variant="contained"
          ref={joinButton}
          disabled={pending}
          onClick={() => {
            start(room.friendlyId)
          }}
        >
          {t('rooms.ready.join')}
        </Button>
      </DialogActions>
    </>
  )
}

/**
 * Creates a room: its name, then its link, from where the person may go to
 * the page of the room. Closing it leaves them where they are.
 */
export function NewRoomDialog({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): ReactElement {
  const t = useT()
  const titleId = useId()
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const [created, setCreated] = useState<Room | null>(null)
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="small"
      aria-labelledby={titleId}
      slotProps={{
        transition: {
          onEntered: () => input.current?.focus(),
          // The next room starts from its name
          onExited: () => {
            setCreated(null)
          }
        }
      }}
    >
      <DialogCloseButton onClick={onClose} aria-label={t('common.close')} />
      {created ? (
        <ReadyStep
          titleId={titleId}
          room={created}
          onConfigure={() => {
            onClose()
            void navigate(roomPath('mine', created.friendlyId))
          }}
        />
      ) : (
        <NameStep
          titleId={titleId}
          input={input}
          onCreated={setCreated}
          onClose={onClose}
        />
      )}
    </Dialog>
  )
}
