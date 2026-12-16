// What BBB calls: the presentation of a meeting, its end and its recordings.
import { eq, sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { jwtVerify } from 'jose'
import { z } from 'zod'
import type { Deps } from '../../context.ts'
import {
  asSystem,
  inTenant,
  meetingRoomTenant,
  type Tx
} from '../../infra/db.ts'
import { findRoomById, type LoadedRoom } from '../../store.ts'
import { keepRecording, welcomeRecording } from '../recordings/recordings.ts'
import { roomPresentations, rooms } from '../rooms/schema.ts'
import { markEnded, roomSettingsOf } from './meetings.ts'
import { verify } from './signature.ts'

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

export function registerCallbacks(app: FastifyInstance, deps: Deps) {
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
