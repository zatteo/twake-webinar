import { eq, sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { jwtVerify } from 'jose'
import { z } from 'zod'
import {
  joinBody,
  type JoinOutcome,
  type PublicRoom
} from '@twake-webinar/api-contract'
import {
  actorOf,
  optionalUser,
  requireUser,
  type Deps,
  type ResolveUser,
  type User
} from '../../context.ts'
import {
  asSystem,
  inTenant,
  meetingRoomTenant,
  publicRoomTenant,
  type Tenant,
  type Tx
} from '../../infra/db.ts'
import {
  can,
  decideJoin,
  relationTo,
  wrongCodeLimit
} from '../../domain/permissions.ts'
import { FRIENDLY_ID } from '../../domain/rooms.ts'
import {
  findRoom,
  findRoomById,
  userSettings,
  type LoadedRoom
} from '../../store.ts'
import { keepRecording, welcomeRecording } from '../recordings/recordings.ts'
import { roomFacts } from '../rooms/rooms.ts'
import { roomPresentations, rooms } from '../rooms/schema.ts'
import {
  isRunning,
  joinUrlFor,
  markEnded,
  roomSettingsOf,
  startMeeting,
  type MeetingSettings,
  type Preferences
} from './lifecycle.ts'
import { verify } from './signature.ts'

const friendlyParams = z.object({ friendlyId: z.string().regex(FRIENDLY_ID) })

/**
 * The tenant of a public request on a room: the room's organization, the
 * one room, and the caller when signed in.
 */
async function publicTenant(
  deps: Deps,
  friendlyId: string,
  user: User | null
): Promise<Tenant | null> {
  const room = await publicRoomTenant(deps.db, friendlyId)
  if (!room) return null
  return {
    organizationId: room.organizationId,
    userId: user?.identity.userId ?? null,
    email: user?.identity.email ?? null,
    roomId: room.id
  }
}

/** Runs `work` on the room of a meeting; false when no room has it */
async function inRoomOfMeeting(
  deps: Deps,
  meetingId: string,
  work: (tx: Tx, room: LoadedRoom) => Promise<void>
): Promise<boolean> {
  const tenant = await meetingRoomTenant(deps.db, meetingId)
  if (!tenant) return false
  await inTenant(
    deps.db,
    {
      organizationId: tenant.organizationId,
      userId: null,
      email: null,
      roomId: tenant.id
    },
    async tx => {
      const room = await findRoomById(tx, tenant.id)
      if (room) await work(tx, room)
    }
  )
  return true
}

/** A join the rules allow, before BBB is asked about the meeting */
interface Joining extends MeetingSettings {
  room: LoadedRoom
  mayStart: boolean
  moderator: boolean
  preferences: Preferences
  name: string
}

export function registerMeetings(
  app: FastifyInstance,
  deps: Deps,
  resolve: ResolveUser
) {
  // Per address and room
  const wrongCodes = wrongCodeLimit(deps.config.JOIN_RATE_PER_MINUTE)

  // What the join page shows, for anyone with the link.
  app.get('/api/rooms/:friendlyId/public', async (request, reply) => {
    const params = friendlyParams.safeParse(request.params)
    if (!params.success) return reply.code(404).send({ error: 'not_found' })
    const user = await optionalUser(resolve, request)
    const tenant = await publicTenant(deps, params.data.friendlyId, user)
    if (!tenant) return reply.code(404).send({ error: 'not_found' })
    return inTenant(deps.db, tenant, async tx => {
      const room = await findRoom(tx, params.data.friendlyId)
      if (!room) return reply.code(404).send({ error: 'not_found' })
      const { settings } = await roomSettingsOf(tx, room)
      const answer: PublicRoom = {
        friendlyId: room.row.friendlyId,
        name: room.row.name,
        ownerName: room.row.ownerName,
        online: room.row.online,
        requireAuthentication: settings.glRequireAuthentication === 'true',
        viewerAccessCode: settings.glViewerAccessCode !== '',
        moderatorAccessCode: settings.glModeratorAccessCode !== '',
        record: settings.record === 'true',
        anyoneCanStart: settings.glAnyoneCanStart === 'true',
        canStart: can(actorOf(user), roomFacts(room), 'start')
      }
      return answer
    })
  })

  // Starts the meeting from the room page, for those who may.
  app.post('/api/rooms/:friendlyId/start', async (request, reply) => {
    const user = await requireUser(resolve, request, reply)
    if (!user) return reply
    const params = friendlyParams.safeParse(request.params)
    if (!params.success) return reply.code(404).send({ error: 'not_found' })
    const outcome = await inTenant(deps.db, user.tenant, async tx => {
      const room = await findRoom(tx, params.data.friendlyId)
      if (!room || !can(user.actor, roomFacts(room), 'view')) return 404
      if (!can(user.actor, roomFacts(room), 'start')) return 403
      const { settings, organization } = await roomSettingsOf(tx, room)
      if (organization?.blocked) return 423
      // shortcut: BBB is asked inside the transaction here, once per click of
      // a signed-in person; split it as the join route does if starts pile up.
      if (!room.row.online || !(await isRunning(deps, room.row))) {
        await startMeeting(deps, tx, room, { settings, organization }, user)
      }
      const preferences = await userSettings(tx, user.identity.email)
      return {
        status: 'joined' as const,
        url: joinUrlFor(deps, room, settings, {
          user,
          name: preferences?.name || user.identity.name || user.identity.email,
          moderator: true,
          preferences
        })
      }
    })
    if (outcome === 404) return reply.code(404).send({ error: 'not_found' })
    if (outcome === 403) return reply.code(403).send({ error: 'forbidden' })
    if (outcome === 423)
      return reply.code(423).send({ error: 'organization_blocked' })
    return outcome
  })

  // The join form of the room link, with or without a login.
  app.post('/api/rooms/:friendlyId/join', async (request, reply) => {
    const params = friendlyParams.safeParse(request.params)
    const body = joinBody.safeParse(request.body ?? {})
    if (!params.success) return reply.code(404).send({ error: 'not_found' })
    if (!body.success) return reply.code(400).send({ error: 'invalid_request' })
    const guesser = `${request.ip}:${params.data.friendlyId}`
    if (body.data.accessCode && wrongCodes.isReached(guesser)) {
      return reply.code(429).send({ error: 'too_many_attempts' })
    }
    const user = await optionalUser(resolve, request)
    const tenant = await publicTenant(deps, params.data.friendlyId, user)
    if (!tenant) return reply.code(404).send({ error: 'not_found' })
    const asked: Joining | JoinOutcome | 404 = await inTenant(
      deps.db,
      tenant,
      async tx => {
        const room = await findRoom(tx, params.data.friendlyId)
        if (!room) return 404
        const { settings, organization } = await roomSettingsOf(tx, room)
        const actor = actorOf(user)
        const decision = decideJoin(
          actor,
          roomFacts(room),
          settings,
          body.data.accessCode
        )
        if (!decision.allowed) {
          if (decision.reason === 'access_code' && body.data.accessCode) {
            wrongCodes.count(guesser)
          }
          return { status: 'refused', reason: decision.reason }
        }
        const relation = relationTo(actor, roomFacts(room))
        if (
          settings.record === 'true' &&
          relation === 'none' &&
          !body.data.recordingConsent
        ) {
          return { status: 'refused', reason: 'recording_consent' }
        }
        const preferences = user
          ? await userSettings(tx, user.identity.email)
          : null
        const name = user
          ? preferences?.name || user.identity.name || user.identity.email
          : body.data.name
        if (!name) return { status: 'refused', reason: 'name_required' }
        return {
          room,
          settings,
          organization,
          mayStart: decision.mayStart,
          moderator: decision.moderator,
          preferences,
          name
        }
      }
    )
    if (asked === 404) return reply.code(404).send({ error: 'not_found' })
    if ('status' in asked) return asked
    const { room, settings, organization } = asked
    // Asked even when the room looks offline: a meeting another instance or
    // BBB itself started is joined rather than created again. Asked with no
    // transaction open: a slow BBB must not hold a database connection for
    // each person waiting.
    if (!(await isRunning(deps, room.row))) {
      if (!room.row.online && !asked.mayStart) return { status: 'waiting' }
      const held: JoinOutcome | null = await inTenant(
        deps.db,
        tenant,
        async tx => {
          if (room.row.online) await markEnded(deps, tx, room.row, false)
          if (!asked.mayStart) return { status: 'waiting' }
          if (organization?.blocked) {
            return { status: 'refused', reason: 'organization_blocked' }
          }
          // shortcut: BBB creates the meeting inside this transaction, once
          // per meeting; split it if starts ever pile up.
          await startMeeting(deps, tx, room, { settings, organization }, user)
          return null
        }
      )
      if (held) return held
    }
    return {
      status: 'joined',
      url: joinUrlFor(deps, room, settings, {
        user,
        name: asked.name,
        moderator: asked.moderator,
        preferences: asked.preferences
      })
    } satisfies JoinOutcome
  })

  // The waiting page listens here: one event when the meeting starts.
  app.get('/api/rooms/:friendlyId/stream', async (request, reply) => {
    const params = friendlyParams.safeParse(request.params)
    if (!params.success) return reply.code(404).send({ error: 'not_found' })
    const room = await publicRoomTenant(deps.db, params.data.friendlyId)
    if (!room) return reply.code(404).send({ error: 'not_found' })
    reply.hijack()
    const out = reply.raw
    out.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      connection: 'keep-alive',
      'x-accel-buffering': 'no'
    })
    const send = (online: boolean) =>
      out.write(`event: status\ndata: ${JSON.stringify({ online })}\n\n`)
    const unsubscribe = deps.status.subscribe(room.id, send)
    const keepAlive = setInterval(() => out.write(': ping\n\n'), 25_000)
    request.raw.once('close', () => {
      clearInterval(keepAlive)
      unsubscribe()
    })
    out.write('retry: 5000\n\n')
  })

  // BBB fetches the presentation here, with a link signed for 15 minutes.
  app.get('/api/presentations/:roomId', async (request, reply) => {
    const params = z.object({ roomId: z.uuid() }).safeParse(request.params)
    const query = z
      .object({ expires: z.string().regex(/^\d+$/), token: z.string().min(1) })
      .safeParse(request.query)
    if (!params.success || !query.success) return reply.code(404).send()
    const { roomId } = params.data
    const { expires, token } = query.data
    if (
      Number(expires) < Date.now() ||
      !verify(
        deps.config.CALLBACK_SECRET,
        `presentation:${roomId}:${expires}`,
        token
      )
    ) {
      return reply.code(403).send()
    }
    const [file] = await asSystem(deps.db, tx =>
      tx
        .select({
          filename: roomPresentations.filename,
          contentType: roomPresentations.contentType,
          data: roomPresentations.data
        })
        .from(roomPresentations)
        .where(eq(roomPresentations.roomId, roomId))
    )
    if (!file) return reply.code(404).send()
    return reply
      .header('content-type', file.contentType)
      .header(
        'content-disposition',
        `attachment; filename="${encodeURIComponent(file.filename)}"`
      )
      .send(file.data)
  })

  // BBB calls this when the meeting ends: the path and scheme of Greenlight.
  app.get('/meeting_ended', async (request, reply) => {
    const query = z
      .object({
        meeting_id: z.string().min(1).max(100),
        token: z.string().min(1)
      })
      .safeParse(request.query)
    if (!query.success) return reply.code(400).send()
    const { meeting_id: meetingId, token } = query.data
    if (!verify(deps.config.CALLBACK_SECRET, `ended:${meetingId}`, token)) {
      return reply.code(403).send()
    }
    const found = await inRoomOfMeeting(deps, meetingId, async (tx, room) => {
      const { settings } = await roomSettingsOf(tx, room)
      await markEnded(deps, tx, room.row, settings.record === 'true')
    })
    return reply.code(found ? 200 : 404).send()
  })

  // BBB posts here once a recording is processed, with a JWT signed with
  // its secret, as Greenlight receives it.
  app.post('/recording_ready', async (request, reply) => {
    const body = (typeof request.body === 'object' && request.body) || {}
    const signed = (body as { signed_parameters?: unknown }).signed_parameters
    if (typeof signed !== 'string') return reply.code(400).send()
    let claims: Record<string, unknown>
    try {
      const { payload } = await jwtVerify(
        signed,
        new TextEncoder().encode(deps.config.BBB_SECRET),
        { algorithms: ['HS256', 'HS512'] }
      )
      claims = payload
    } catch (error) {
      request.log.warn({ err: error }, 'recording_ready refused')
      return reply.code(401).send()
    }
    if (
      typeof claims.meeting_id !== 'string' ||
      typeof claims.record_id !== 'string'
    ) {
      return reply.code(400).send()
    }
    const recordId = claims.record_id
    const found = await inRoomOfMeeting(
      deps,
      claims.meeting_id,
      async (tx, room) => {
        const [recording] = await deps.bbb.getRecordings({ recordId })
        if (!recording) return
        const isNew = await keepRecording(tx, room.row, recording)
        await tx
          .update(rooms)
          .set({
            recordingsProcessing: sql`greatest(${rooms.recordingsProcessing} - 1, 0)`
          })
          .where(eq(rooms.id, room.row.id))
        if (isNew) await welcomeRecording(deps, tx, room.row, recording)
      }
    )
    return reply.code(found ? 200 : 404).send()
  })
}
