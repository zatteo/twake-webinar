import {
  Alert,
  Avatar,
  Button,
  Card,
  CardContent,
  Checkbox,
  CircularProgress,
  FormControlLabel,
  Stack,
  TextField,
  Typography
} from '@linagora/twake-mui'
import {
  useEffect,
  useEffectEvent,
  useState,
  type SubmitEvent,
  type ReactElement
} from 'react'
import { Link as RouterLink, useParams } from 'react-router'

import { ApiError } from '@/application/api'
import type { JoinRefusal } from '@/application/rooms'
import { initials } from '@/domain/room'
import { AppLogo } from '@/ds/AppLogo/AppLogo'
import { GuestFrame } from '@/ds/GuestFrame/GuestFrame'
import { RoomPicture } from '@/ds/RoomPicture/RoomPicture'
import { useT } from '@/ui/i18n/useI18n'
import { useJoinMeeting, usePublicRoom } from '@/ui/queries/rooms'
import { useWebinarApi } from '@/ui/api/WebinarApiProvider'
import { useSession } from '@/ui/session/SessionProvider'
import { PlatformBar } from '@/ui/shell/PlatformBar'
import { useDocumentTitle } from '@/ui/useDocumentTitle'

const REFUSALS: Record<JoinRefusal, string> = {
  authentication_required: 'join.authRequired',
  access_code: 'join.badCode',
  recording_consent: 'join.consentRequired',
  name_required: 'join.nameRequired',
  organization_blocked: 'join.blocked'
}

export function JoinScreen(): ReactElement {
  const t = useT()
  const api = useWebinarApi()
  const { user, signIn } = useSession()
  const { friendlyId = '' } = useParams()
  const [name, setName] = useState('')
  const [accessCode, setAccessCode] = useState('')
  const [consent, setConsent] = useState(false)
  const [waiting, setWaiting] = useState(false)
  // Joined: the page stays while the browser opens the meeting
  const [joined, setJoined] = useState(false)
  const room = usePublicRoom(friendlyId)
  const join = useJoinMeeting(friendlyId, outcome => {
    if (outcome.status === 'joined') {
      setWaiting(false)
      setJoined(true)
      window.location.assign(outcome.url)
    } else {
      setWaiting(outcome.status === 'waiting')
    }
  })
  const joinNow = () => {
    join.mutate({
      ...(user ? {} : { name: name.trim() }),
      ...(accessCode.trim() ? { accessCode: accessCode.trim() } : {}),
      recordingConsent: consent
    })
  }
  const joinAgain = useEffectEvent(joinNow)

  // Waiting: the server tells when the meeting starts; a slow poll covers a
  // stream that a proxy cut.
  useEffect(() => {
    if (!waiting) return
    const stop = api.watchRoomStatus(friendlyId, online => {
      if (online) joinAgain()
    })
    const poll = setInterval(() => {
      joinAgain()
    }, 20_000)
    return () => {
      stop()
      clearInterval(poll)
    }
  }, [api, waiting, friendlyId])

  // Back from the meeting, the browser may show the page as it left it
  useEffect(() => {
    const shown = (event: PageTransitionEvent) => {
      if (event.persisted) setJoined(false)
    }
    window.addEventListener('pageshow', shown)
    return () => {
      window.removeEventListener('pageshow', shown)
    }
  }, [])

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    joinNow()
  }
  const outcome = join.data
  const refusal =
    outcome?.status === 'refused' ? REFUSALS[outcome.reason] : null
  const data = room.data
  const joining = !waiting && (join.isPending || joined)
  const joiningAs = user ? (user.name ?? user.email ?? '') : name.trim()
  useDocumentTitle(data ? t('join.pageTitle', { name: data.name }) : null)
  return (
    <GuestFrame
      {...(user
        ? { top: <PlatformBar /> }
        : {
            corner: (
              <Button onClick={() => void signIn()}>{t('app.signIn')}</Button>
            ),
            foot: (
              <AppLogo
                label={`Twake ${t('app.name')}`}
                icon="/icon.svg"
                textIcon="/text-icon.svg"
              />
            )
          })}
    >
      {room.isPending && <CircularProgress aria-label={t('app.loading')} />}
      {room.isError && (
        <Alert severity="error" role="alert">
          {room.error instanceof ApiError && room.error.status === 404
            ? t('app.notFound')
            : t('app.error')}
        </Alert>
      )}
      {data && (
        <Card elevation={0} className="u-w-100">
          <CardContent className="u-pt-2">
            <form onSubmit={submit}>
              <Stack spacing={3}>
                <Stack spacing={3} className="u-flex-items-center u-ta-center">
                  <RoomPicture size={64} brand />
                  <Stack spacing={0.5} className="u-flex-items-center">
                    <Typography variant="body2" color="text.secondary">
                      {t('join.title')}
                    </Typography>
                    <Typography
                      variant="h3"
                      component="h1"
                      className="u-breakword"
                      data-testid="room-name"
                    >
                      {data.name}
                    </Typography>
                    {data.ownerName && (
                      <Stack
                        direction="row"
                        spacing={1}
                        className="u-flex-items-center"
                        data-testid="room-host"
                      >
                        <Avatar size="s" aria-hidden="true">
                          {initials({ name: data.ownerName, email: '' })}
                        </Avatar>
                        <Typography variant="caption" color="text.secondary">
                          {t('join.owner', { name: data.ownerName })}
                        </Typography>
                      </Stack>
                    )}
                  </Stack>
                </Stack>
                {joining ? (
                  <Alert
                    severity="success"
                    icon={<CircularProgress size={18} />}
                    role="status"
                  >
                    {t('join.joining', { name: joiningAs })}
                  </Alert>
                ) : (
                  <>
                    {user ? (
                      <Typography variant="body2" className="u-ta-center">
                        {t('join.signedInAs', {
                          name: user.name ?? user.email ?? ''
                        })}
                      </Typography>
                    ) : (
                      <TextField
                        required
                        label={t('join.name')}
                        value={name}
                        onChange={event => {
                          setName(event.target.value)
                        }}
                        disabled={waiting}
                        autoComplete="name"
                        slotProps={{ htmlInput: { maxLength: 100 } }}
                      />
                    )}
                    {(data.viewerAccessCode || data.moderatorAccessCode) &&
                      !data.canStart && (
                        <TextField
                          label={t('join.accessCode')}
                          value={accessCode}
                          onChange={event => {
                            setAccessCode(event.target.value)
                          }}
                          disabled={waiting}
                          helperText={
                            data.moderatorAccessCode
                              ? t('join.moderatorCodeHint')
                              : undefined
                          }
                        />
                      )}
                    {data.record && !data.canStart && (
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={consent}
                            onChange={event => {
                              setConsent(event.target.checked)
                            }}
                            disabled={waiting}
                          />
                        }
                        label={t('join.consent')}
                      />
                    )}
                  </>
                )}
                {refusal && (
                  <Alert severity="warning" role="alert">
                    {t(refusal)}
                  </Alert>
                )}
                {refusal === 'join.authRequired' && !user && (
                  <Button
                    variant="ghost"
                    color="secondary"
                    onClick={() => void signIn()}
                  >
                    {t('app.signIn')}
                  </Button>
                )}
                {join.isError && (
                  <Alert severity="error" role="alert">
                    {t('app.error')}
                  </Alert>
                )}
                <Stack spacing={2}>
                  {waiting ? (
                    <Alert
                      severity="info"
                      icon={<CircularProgress size={18} />}
                      role="status"
                      data-testid="waiting"
                    >
                      {t('join.waiting')}
                    </Alert>
                  ) : (
                    <Button
                      type="submit"
                      variant="contained"
                      size="large"
                      disabled={joining || (!user && !name.trim())}
                    >
                      {t('join.join')}
                    </Button>
                  )}
                  <Stack>
                    {data.canStart && (
                      <Button
                        variant="text"
                        size="large"
                        component={RouterLink}
                        to={`/rooms/${data.friendlyId}`}
                      >
                        {t('join.manage')}
                      </Button>
                    )}
                    <Button
                      variant="text"
                      size="large"
                      component={RouterLink}
                      to={`/rooms/${data.friendlyId}/public_recordings`}
                    >
                      {t('join.recordings')}
                    </Button>
                  </Stack>
                </Stack>
              </Stack>
            </form>
          </CardContent>
        </Card>
      )}
    </GuestFrame>
  )
}
