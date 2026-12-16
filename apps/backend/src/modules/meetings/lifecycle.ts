// A meeting from its start in BBB to its end, whatever asks for it.
import { randomUUID } from 'node:crypto'
import { and, eq, gt, or, sql } from 'drizzle-orm'
import type { RoomSettings } from '@twake-webinar/api-contract'
import type { Deps, User } from '../../context.ts'
import { asSystem, inTenant, type Tenant, type Tx } from '../../infra/db.ts'
import { effectiveSettings } from '../../domain/rooms.ts'
import {
  emit,
  findRoomById,
  organizationSettings,
  roomConfiguration,
  userSettings,
  type LoadedRoom,
  type RoomRow
} from '../../store.ts'
import { version } from '../../version.ts'
import { syncRecordings } from '../recordings/recordings.ts'
import { presentationName } from '../rooms/rooms.ts'
import { rooms } from '../rooms/schema.ts'
import { sign } from './signature.ts'

const callbackBase = (deps: Deps) =>
  (deps.config.CALLBACK_URL ?? deps.config.APP_URL).replace(/\/+$/, '')

/** The settings a meeting of the room starts with, and its organization's */
export async function roomSettingsOf(tx: Tx, room: LoadedRoom) {
  const configuration = await roomConfiguration(tx, room.row.orgId)
  const settings = effectiveSettings(room.stored, configuration)
  const organization = room.row.orgId
    ? await organizationSettings(tx, room.row.orgId)
    : null
  if (organization && !organization.canRecord) settings.record = 'false'
  return { settings, organization }
}

export type MeetingSettings = Awaited<ReturnType<typeof roomSettingsOf>>

/** Starts the meeting of a room in BBB, as Greenlight's MeetingStarter. */
export async function startMeeting(
  deps: Deps,
  tx: Tx,
  room: LoadedRoom,
  { settings, organization }: MeetingSettings,
  starter: User | null
): Promise<string> {
  const { config } = deps
  const row = room.row
  const roomUrl = `${config.APP_URL}/rooms/${row.friendlyId}`
  const joinUrl = `${roomUrl}/join`
  const base = callbackBase(deps)
  const listed = organization?.defaultVisibility
    ? String(
        organization.defaultVisibility === 'Public' ||
          organization.defaultVisibility === 'Public/Protected'
      )
    : 'false'
  const codes = [
    settings.glViewerAccessCode &&
      `Access code: ${settings.glViewerAccessCode}`,
    settings.glModeratorAccessCode &&
      `Moderator access code: ${settings.glModeratorAccessCode}`
  ].filter(Boolean)
  const params: Record<string, string> = {
    name: row.name,
    meetingID: row.meetingId,
    record: settings.record,
    autoStartRecording: 'false',
    allowStartStopRecording: 'true',
    muteOnStart: settings.muteOnStart,
    guestPolicy: settings.guestPolicy,
    moderatorOnlyMessage: [
      `To invite someone to the meeting, send them this link: ${joinUrl}`,
      ...codes
    ].join('<br>'),
    loginURL: joinUrl,
    logoutURL: joinUrl,
    meetingEndedURL: `${base}/meeting_ended?meeting_id=${encodeURIComponent(row.meetingId)}&token=${sign(config.CALLBACK_SECRET, `ended:${row.meetingId}`)}`,
    'meta_bbb-recording-ready-url': `${base}/recording_ready`,
    'meta_bbb-origin': config.ORIGIN_NAME,
    'meta_bbb-origin-version': version,
    'meta_bbb-origin-server-name': new URL(config.APP_URL).host,
    'meta_bbb-context-id': row.friendlyId,
    'meta_bbb-context-name': row.name,
    'meta_gl-listed': listed,
    'meta_tenant-id': row.orgId ?? 'b2c'
  }
  const presentation = await presentationName(tx, row.id)
  const expires = String(Date.now() + 15 * 60_000)
  const created = await deps.bbb.create(
    params,
    presentation
      ? {
          url: `${base}/api/presentations/${row.id}?expires=${expires}&token=${sign(config.CALLBACK_SECRET, `presentation:${row.id}:${expires}`)}`,
          filename: presentation
        }
      : null
  )
  const wasOnline = row.online
  await tx
    .update(rooms)
    .set({
      online: true,
      lastSession: sql`now()`,
      createTime: created.createTime
    })
    .where(eq(rooms.id, row.id))
  row.createTime = created.createTime
  if (!wasOnline) {
    await emit(tx, {
      type: 'com.twake.bbb.meeting.started.v1',
      organizationId: row.orgId,
      actorId: starter?.identity.userId ?? null,
      subject: row.id,
      data: {
        room: { id: row.id, friendlyId: row.friendlyId, name: row.name },
        url: joinUrl
      }
    })
  }
  row.online = true
  deps.status.notify(row.id, true)
  return created.createTime
}

export type Preferences = Awaited<ReturnType<typeof userSettings>>

export function joinUrlFor(
  deps: Deps,
  room: LoadedRoom,
  settings: RoomSettings,
  person: {
    user: User | null
    name: string
    moderator: boolean
    preferences: Preferences
  }
): string {
  const { user, preferences } = person
  const params: Record<string, string> = {
    fullName: person.name,
    meetingID: room.row.meetingId,
    role: person.moderator ? 'MODERATOR' : 'VIEWER',
    userID: user ? user.identity.userId : `guest-${randomUUID()}`,
    redirect: 'true'
  }
  if (room.row.createTime) params.createTime = room.row.createTime
  if (!person.moderator && settings.guestPolicy === 'ASK_MODERATOR') {
    params.guest = 'true'
  }
  if (preferences?.avatar) params.avatarURL = preferences.avatar
  if (preferences?.language) {
    params['userdata-bbb_override_default_locale'] = preferences.language
  }
  if (preferences?.theme === 'dark') {
    params['userdata-bbb_prefer_dark_theme'] = 'true'
  }
  return deps.bbb.joinUrl(params)
}

/**
 * Whether BBB still has the meeting. Its `running` stays false until the first
 * user is in, a few seconds after create: the meeting is joinable already.
 * A failing BBB throws: it tells nothing about the meeting.
 */
export async function isRunning(deps: Deps, room: RoomRow): Promise<boolean> {
  return (await deps.bbb.getMeetingInfo(room.meetingId)) !== null
}

export async function markEnded(
  deps: Deps,
  tx: Tx,
  row: RoomRow,
  record: boolean
) {
  const [ended] = await tx
    .update(rooms)
    .set({
      online: false,
      recordingsProcessing: sql`${rooms.recordingsProcessing} + ${record ? 1 : 0}`
    })
    .where(and(eq(rooms.id, row.id), eq(rooms.online, true)))
    .returning({ id: rooms.id })
  if (!ended) return
  await emit(tx, {
    type: 'com.twake.bbb.meeting.ended.v1',
    organizationId: row.orgId,
    subject: row.id,
    data: { room: { id: row.id, friendlyId: row.friendlyId, name: row.name } }
  })
  deps.status.notify(row.id, false)
}

/**
 * A missed meeting_ended leaves a room marked as running: every room marked
 * so is checked against BBB, as Greenlight's poller does, and the recordings
 * still processing are read again.
 */
export async function pollMeetings(deps: Deps): Promise<void> {
  const marked = await asSystem(deps.db, tx =>
    tx
      .select()
      .from(rooms)
      .where(or(eq(rooms.online, true), gt(rooms.recordingsProcessing, 0)))
  )
  for (const row of marked) {
    const tenant: Tenant = {
      organizationId: row.orgId,
      userId: null,
      email: null,
      roomId: row.id
    }
    await inTenant(deps.db, tenant, async tx => {
      if (row.online && !(await isRunning(deps, row))) {
        const room = await findRoomById(tx, row.id)
        if (room) {
          const { settings } = await roomSettingsOf(tx, room)
          await markEnded(deps, tx, row, settings.record === 'true')
        }
      }
      if (row.recordingsProcessing > 0) {
        await syncRecordings(deps, tx, row)
        // A meeting that recorded nothing never sends recording_ready.
        await tx
          .update(rooms)
          .set({ recordingsProcessing: 0 })
          .where(
            and(
              eq(rooms.id, row.id),
              eq(rooms.online, false),
              sql`${rooms.lastSession} < now() - interval '3 hours'`
            )
          )
      }
    })
  }
}

export function startPoller(deps: Deps): () => void {
  const timer = setInterval(() => {
    pollMeetings(deps).catch((error: unknown) => {
      deps.logger.warn({ err: error }, 'meeting poll failed')
    })
  }, deps.config.POLL_SECONDS * 1000)
  timer.unref()
  return () => {
    clearInterval(timer)
  }
}
