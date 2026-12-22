// The routes against a real PostgreSQL, with the serving role and fakes of BBB
// and the SSO: RLS_DATABASE_URL=postgres://twake_webinar:...@host/db. The cases
// run in order, as one story, with organizations and people of their own, and
// remove their rows.
import { execFile } from 'node:child_process'
import { createHmac, randomUUID } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { SignJWT, UnsecuredJWT } from 'jose'
import { pino } from 'pino'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type {
  Me,
  OrganizationSettings,
  PublicRoom,
  Recording,
  Room,
  RoomDetails
} from '@twake-webinar/api-contract'
import { buildApp } from './app.ts'
import { createAuthenticator, type Identity } from './auth.ts'
import { loadConfig } from './config.ts'
import type { Deps } from './context.ts'
import { parkIn } from './events/parking.ts'
import { platformRoutes } from './events/platform.ts'
import { createMessageHandler } from './events/router.ts'
import {
  BbbError,
  type Bbb,
  type BbbRecording,
  type Presentation
} from './infra/bbb.ts'
import { connect } from './infra/db.ts'
import { pollMeetings } from './modules/meetings/lifecycle.ts'
import { isSessionRevoked } from './modules/session/session.ts'
import { createStatusHub } from './status.ts'
import { testDatabaseUrl } from './testDatabase.ts'

const url = testDatabaseUrl('RLS_DATABASE_URL')
// Vitest still collects a skipped suite: nothing connects to this one.
const database = url ?? 'postgres://localhost/skipped'
const logger = pino({ level: 'silent' })
const CALLBACK_SECRET = 'c'.repeat(32)
const BBB_SECRET = 'b'.repeat(32)

const sign = (value: string) =>
  createHmac('sha256', CALLBACK_SECRET).update(value).digest('base64url')

/** The same token with its first character changed */
const altered = (token: string) =>
  `${token.startsWith('A') ? 'B' : 'A'}${token.slice(1)}`

/** A link the app gave to BBB, as BBB calls it */
const called = (link: string | undefined) => {
  const url = new URL(link ?? '')
  return `${url.pathname}${url.search}`
}

function person(
  name: string,
  organizationId: string | null,
  role: Identity['organizationRole'] = null
): Identity {
  return {
    subject: name,
    userId: randomUUID(),
    email: `${name}-${randomUUID().slice(0, 8)}@test.example`,
    name,
    sessionId: `sid-${randomUUID()}`,
    expiresAt: new Date(Date.now() + 3600_000),
    organizationId,
    organizationRole: role
  }
}

// BBB as far as the app sees it: meetings that run once created with what
// they were given, the recordings a test puts there, and an outage a test
// turns on.
function fakeBbb() {
  const outage = { on: false }
  const running = new Set<string>()
  const recordings: BbbRecording[] = []
  const presentations: (string | null)[] = []
  const created: {
    params: Record<string, string>
    presentation: Presentation | null
  }[] = []
  const bbb: Bbb = {
    create: (params, presentation) => {
      running.add(params.meetingID ?? '')
      created.push({ params, presentation: presentation ?? null })
      presentations.push(presentation?.filename ?? null)
      return Promise.resolve({ createTime: '1765270000000' })
    },
    joinUrl: params =>
      `https://bbb.test/join?${new URLSearchParams(params).toString()}`,
    getMeetingInfo: meetingId =>
      outage.on
        ? Promise.reject(new BbbError('getMeetingInfo', 'http', '502'))
        : Promise.resolve(
            running.has(meetingId)
              ? {
                  running: true,
                  participantCount: 2,
                  createTime: '1765270000000'
                }
              : null
          ),
    getRecordings: query =>
      outage.on
        ? Promise.reject(new BbbError('getRecordings', 'http', '502'))
        : Promise.resolve(
            recordings.filter(
              recording =>
                (!query.meetingId || recording.meetingId === query.meetingId) &&
                (!query.recordId || recording.recordId === query.recordId)
            )
          ),
    publishRecordings: () => Promise.resolve(),
    updateRecordings: () => Promise.resolve(),
    deleteRecordings: recordId => {
      const index = recordings.findIndex(r => r.recordId === recordId)
      if (index >= 0) recordings.splice(index, 1)
      return Promise.resolve()
    },
    fileSize: () => Promise.resolve(1234)
  }
  return { bbb, running, recordings, presentations, created, outage }
}

describe.skipIf(!url)('the routes against PostgreSQL', () => {
  const db = connect(database, 4)
  // Checks the rows the routes leave, as system work.
  const raw = postgres(database, { max: 1, onnotice: () => undefined })
  const asSystemRaw = <T>(work: (tx: postgres.TransactionSql) => Promise<T>) =>
    raw.begin(async tx => {
      await tx`select set_config('app.system', 'on', true)`
      return work(tx)
    }) as Promise<T>

  const orgA = `org-a-${randomUUID()}`
  const orgB = `org-b-${randomUUID()}`
  const alice = person('alice', orgA, 'admin')
  const bob = person('bob', orgA, 'member')
  const dan = person('dan', orgA, 'member')
  const erin = person('erin', orgA, 'member')
  const carol = person('carol', null)
  // The admin of another organization
  const stranger = person('stranger', orgB, 'admin')
  // alice, signed in to the other organization
  const aliceElsewhere: Identity = {
    ...alice,
    subject: 'alice-elsewhere',
    organizationId: orgB
  }
  const people = [alice, bob, dan, erin, carol, stranger, aliceElsewhere]
  const tokens = new Map(people.map(p => [`token-${p.subject}`, p]))
  const fake = fakeBbb()
  const config = loadConfig({
    APP_URL: 'https://bbb-app.test',
    DATABASE_URL: database,
    RABBITMQ_URL: 'amqp://unused',
    OIDC_ISSUER: 'https://sso.test',
    OIDC_CLIENT_ID: 'backend',
    OIDC_CLIENT_SECRET: 'secret',
    OIDC_AUDIENCE: 'frontend',
    BBB_URL: 'https://bbb.test/bigbluebutton',
    BBB_SECRET,
    CALLBACK_SECRET,
    B2C_ROOM_LIMIT: '1',
    JOIN_RATE_PER_MINUTE: '3'
  })
  const status = createStatusHub({
    logger,
    check: () => Promise.resolve(false),
    intervalMs: 3600_000
  })
  const deps: Deps = {
    db,
    bbb: fake.bbb,
    config,
    logger,
    authenticate: token => Promise.resolve(tokens.get(token) ?? null),
    provider: {
      identify: () => Promise.resolve(null),
      verifyLogoutToken: token => Promise.resolve(`sid-${token}`)
    },
    contacts: null,
    status,
    isReady: () => Promise.resolve(true),
    isAlive: () => true
  }
  const handle = createMessageHandler({
    db,
    routes: platformRoutes(deps),
    park: parkIn(db),
    logger
  })
  let app: Awaited<ReturnType<typeof buildApp>>

  beforeAll(async () => {
    app = await buildApp(deps)
  })

  afterAll(async () => {
    await app.close()
    status.close()
    const organizations = [orgA, orgB]
    const emails = people.map(p => p.email)
    await asSystemRaw(async tx => {
      await tx`delete from rooms where org_id = any(${organizations})
        or owner_id = ${carol.userId}`
      await tx`delete from org_settings where org_id = any(${organizations})`
      await tx`delete from org_room_configuration where org_id = any(${organizations})`
      await tx`delete from org_members where org_id = any(${organizations})`
      await tx`delete from user_settings where email = any(${emails})`
      await tx`delete from imported_rooms where owner_email = any(${emails})`
      await tx`delete from outbox where org_id = any(${organizations})
        or event->>'twakeactorid' = ${carol.userId}`
      await tx`delete from last_changes where object like any(${[
        ...organizations.map(o => `organization:${o}:%`),
        ...people.map(p => `user:${p.userId}:%`),
        ...emails.map(email => `email:${email}:%`)
      ]})`
      await tx`delete from processed_events where id like 'routes-%'`
    })
    await raw`delete from revoked_sessions where session_id = 'sid-logout-test'`
    await raw.end()
    await db.$client.end()
  })

  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- the caller names the body it expects
  const call = async <T>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    who: Identity | null,
    body?: unknown,
    headers: Record<string, string> = {}
  ) => {
    const response = await app.inject({
      method,
      url: path,
      headers: {
        ...(who ? { authorization: `Bearer token-${who.subject}` } : {}),
        ...headers
      },
      ...(body === undefined
        ? {}
        : { payload: body as Record<string, unknown> | Buffer })
    })
    return {
      status: response.statusCode,
      body: (response.body ? response.json() : null) as T
    }
  }

  const events = (subject: string) =>
    asSystemRaw(
      tx => tx<{ type: string; org_id: string | null }[]>`
        select event->>'type' as type, org_id from outbox
        where event->>'subject' = ${subject} order by id`
    )

  /** A room of its own for a case, with the id of its meeting */
  const newRoom = async (owner: Identity, name: string) => {
    const created = await call<Room>('POST', '/api/rooms', owner, { name })
    expect(created.status).toBe(201)
    const [row] = await asSystemRaw(
      tx => tx<{ meeting_id: string }[]>`
        select meeting_id from rooms where id = ${created.body.id}`
    )
    return {
      id: created.body.id,
      path: `/api/rooms/${created.body.friendlyId}`,
      meetingId: row?.meeting_id ?? ''
    }
  }

  const configure = async (
    target: string,
    owner: Identity,
    name: string,
    value: string
  ) => {
    const changed = await call('PUT', `${target}/settings`, owner, {
      name,
      value
    })
    expect(changed.status).toBe(200)
  }

  const join = async (
    target: string,
    who: Identity | null,
    body?: Record<string, unknown>
  ) =>
    (
      await call<{ status: string; reason?: string; url?: string }>(
        'POST',
        `${target}/join`,
        who,
        body
      )
    ).body

  const recordingOf = (meetingId: string): BbbRecording => ({
    recordId: `rec-${randomUUID()}`,
    meetingId,
    name: '',
    published: true,
    protected: false,
    metadata: {},
    startTime: new Date('2026-12-11T10:00:00Z'),
    endTime: new Date('2026-12-11T11:00:00Z'),
    participants: 2,
    formats: []
  })

  let room: Room
  let path: string

  it('tells a person who they are, and records them as a member', async () => {
    const me = await call<Me>('GET', '/api/me', alice)
    expect(me.status).toBe(200)
    expect(me.body).toMatchObject({
      userId: alice.userId,
      email: alice.email,
      organizationId: orgA,
      role: 'admin',
      isAdmin: true,
      limits: { roomLimit: null, canRecord: true, shareRooms: true }
    })
    for (const member of [bob, dan]) {
      expect((await call('GET', '/api/me', member)).status).toBe(200)
    }
    const members = await asSystemRaw(
      tx => tx<{ email: string; role: string }[]>`
        select email, role from org_members where org_id = ${orgA} order by email`
    )
    expect(members).toEqual(
      [alice, bob, dan]
        .map(p => ({ email: p.email, role: p.organizationRole }))
        .sort((a, b) => a.email.localeCompare(b.email))
    )
  })

  it('creates, lists, renames and configures a room', async () => {
    const created = await call<Room>('POST', '/api/rooms', alice, {
      name: 'Weekly'
    })
    expect(created.status).toBe(201)
    room = created.body
    path = `/api/rooms/${room.friendlyId}`
    expect(room).toMatchObject({
      name: 'Weekly',
      access: 'owner',
      online: false,
      owner: { userId: alice.userId, email: alice.email, name: 'alice' },
      lastSession: null,
      recordingsProcessing: 0,
      presentation: null
    })

    expect((await call('PATCH', path, alice, { name: 'Daily' })).body).toEqual({
      ok: true
    })
    const settings = await call<RoomDetails['settings']>(
      'PUT',
      `${path}/settings`,
      alice,
      { name: 'muteOnStart', value: 'true' }
    )
    expect(settings.body.muteOnStart).toBe('true')
    const code = await call<{ code: string }>(
      'POST',
      `${path}/access-codes/glViewerAccessCode`,
      alice
    )
    expect(code.body.code).toMatch(/^[a-z0-9]{6}$/)

    const details = await call<RoomDetails>('GET', path, alice)
    expect(details.body).toMatchObject({
      name: 'Daily',
      access: 'owner',
      participants: null,
      members: [],
      invites: []
    })
    expect(details.body.settings).toMatchObject({
      muteOnStart: 'true',
      glViewerAccessCode: code.body.code,
      record: 'false'
    })
    const list = await call<{ rooms: Room[] }>('GET', '/api/rooms', alice)
    expect(list.body.rooms.map(r => [r.friendlyId, r.access])).toEqual([
      [room.friendlyId, 'owner']
    ])
  })

  it('hides a room from another organization and a person outside it', async () => {
    expect((await call('GET', path, stranger)).status).toBe(404)
    expect((await call('GET', path, bob)).status).toBe(404)
  })

  it('shares a room with a member, and with an email that signs in later', async () => {
    const shared = await call<{
      members: { email: string }[]
      invites: string[]
      added: string[]
    }>('POST', `${path}/members`, alice, {
      emails: [bob.email.toUpperCase(), erin.email, alice.email]
    })
    expect(shared.status).toBe(200)
    expect(shared.body.members.map(m => m.email)).toEqual([bob.email])
    expect(shared.body.invites).toEqual([erin.email])
    expect(shared.body.added).toEqual([bob.email, erin.email])
    expect(await events(room.id)).toEqual([
      { type: 'com.twake.bbb.room.shared.v1', org_id: orgA }
    ])

    const bobs = await call<{ rooms: Room[] }>('GET', '/api/rooms', bob)
    expect(bobs.body.rooms.map(r => [r.friendlyId, r.access])).toEqual([
      [room.friendlyId, 'shared']
    ])

    // erin's first request claims the invite
    const erins = await call<{ rooms: Room[] }>('GET', '/api/rooms', erin)
    expect(erins.body.rooms.map(r => r.friendlyId)).toEqual([room.friendlyId])
    const details = await call<RoomDetails>('GET', path, alice)
    expect(details.body.members.map(m => m.email).sort()).toEqual(
      [bob.email, erin.email].sort()
    )
    expect(details.body.invites).toEqual([])
    expect((await events(room.id)).map(e => e.type)).toEqual([
      'com.twake.bbb.room.shared.v1',
      'com.twake.bbb.room.shared.v1'
    ])
    // Both open the room where a member sees it
    expect(
      await asSystemRaw(
        tx => tx<{ url: string }[]>`
          select event->'data'->>'url' as url from outbox
          where event->>'subject' = ${room.id} order by id`
      )
    ).toEqual([
      { url: `https://bbb-app.test/shared/${room.friendlyId}` },
      { url: `https://bbb-app.test/shared/${room.friendlyId}` }
    ])

    const found = await call<{ people: { email: string }[] }>(
      'GET',
      // Not a prefix of the random hex suffix of the other addresses
      '/api/people?q=dan',
      alice
    )
    expect(found.body.people.map(p => p.email)).toEqual([dan.email])
  })

  it('refuses to change a room for the member it is shared with, and hides it from the others', async () => {
    const before = await call<RoomDetails>('GET', path, alice)
    const invited = encodeURIComponent('someone@test.example')
    const changes = [
      ['PATCH', path, { name: 'Taken' }],
      ['PUT', `${path}/settings`, { name: 'muteOnStart', value: 'false' }],
      ['POST', `${path}/access-codes/glViewerAccessCode`, undefined],
      ['POST', `${path}/members`, { emails: [dan.email] }],
      ['DELETE', `${path}/members/${erin.userId}`, undefined],
      ['DELETE', `${path}/invites/${invited}`, undefined],
      ['DELETE', path, undefined]
    ] as const
    for (const [method, target, body] of changes) {
      const as = async (who: Identity | null) =>
        (await call(method, target, who, body)).status
      // The room is shared with bob, dan is a colleague who does not see it
      expect(
        [await as(bob), await as(dan), await as(stranger), await as(null)],
        `${method} ${target}`
      ).toEqual([403, 404, 404, 401])
    }
    expect((await call<RoomDetails>('GET', path, alice)).body).toEqual(
      before.body
    )
  })

  it('takes an invitation back before the person signs in', async () => {
    const email = `later-${randomUUID().slice(0, 8)}@test.example`
    const shared = await call<{ invites: string[] }>(
      'POST',
      `${path}/members`,
      alice,
      { emails: [email] }
    )
    expect(shared.body.invites).toEqual([email])
    const taken = await call(
      'DELETE',
      `${path}/invites/${encodeURIComponent(email)}`,
      alice
    )
    expect(taken.status).toBe(204)
    expect((await call<RoomDetails>('GET', path, alice)).body.invites).toEqual(
      []
    )
  })

  it('answers once its transaction is over, never before', async () => {
    const created = await call<Room>('POST', '/api/rooms', alice, {
      name: 'Short-lived'
    })
    const target = `/api/rooms/${created.body.friendlyId}`
    const email = `later-${randomUUID().slice(0, 8)}@test.example`
    await call('POST', `${target}/members`, alice, {
      emails: [dan.email, email]
    })
    await call(
      'PUT',
      `${target}/presentation?filename=slides.pdf`,
      alice,
      Buffer.from('%PDF-1.4 slides'),
      { 'content-type': 'application/pdf' }
    )

    // A slow commit: an answer that does not wait for it leaves it open
    let open = 0
    const transaction = db.transaction.bind(db)
    const slowed = vi
      .spyOn(db, 'transaction')
      .mockImplementation(async (work, options) => {
        open += 1
        try {
          const result = await transaction(work, options)
          await setTimeout(50)
          return result
        } finally {
          open -= 1
        }
      })
    try {
      for (const [method, url, status] of [
        ['DELETE', `${target}/members/${dan.userId}`, 204],
        ['DELETE', `${target}/invites/${encodeURIComponent(email)}`, 204],
        ['GET', `${target}/presentation`, 200],
        ['DELETE', `${target}/presentation`, 204],
        ['GET', `${target}/presentation`, 404],
        ['DELETE', target, 204]
      ] as const) {
        const answer = await app.inject({
          method,
          url,
          headers: { authorization: `Bearer token-${alice.subject}` }
        })
        expect
          .soft([answer.statusCode, open], `${method} ${url}`)
          .toEqual([status, 0])
        await vi.waitFor(() => {
          expect(open).toBe(0)
        })
      }
    } finally {
      slowed.mockRestore()
    }
  })

  it('logs no error for a room that is not there', async () => {
    const errors: string[] = []
    const logged = await buildApp({
      ...deps,
      logger: pino({ level: 'error' }, { write: line => errors.push(line) })
    })
    try {
      for (const url of [path, `${path}/presentation`]) {
        const answer = await logged.inject({
          method: 'GET',
          url,
          headers: { authorization: `Bearer token-${stranger.subject}` }
        })
        expect(answer.statusCode).toBe(404)
        expect(answer.json()).toEqual({ error: 'not_found' })
      }
      expect(errors).toEqual([])
    } finally {
      await logged.close()
    }
  })

  it('stores a presentation and gives it to BBB with a signed link', async () => {
    const pdf = Buffer.from('%PDF-1.4 slides')
    const uploaded = await call<{ filename: string }>(
      'PUT',
      `${path}/presentation?filename=slides.pdf`,
      alice,
      pdf,
      { 'content-type': 'application/pdf' }
    )
    expect(uploaded.body).toEqual({ filename: 'slides.pdf' })
    expect((await call<RoomDetails>('GET', path, alice)).body).toMatchObject({
      presentation: {
        filename: 'slides.pdf',
        bytes: pdf.length,
        uploadedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/) as string
      }
    })
    const expires = String(Date.now() + 60_000)
    const file = await app.inject({
      method: 'GET',
      url: `/api/presentations/${room.id}?expires=${expires}&token=${sign(`presentation:${room.id}:${expires}`)}`
    })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-type']).toBe('application/pdf')
    expect(file.rawPayload.equals(pdf)).toBe(true)
  })

  it('gives the presentation to those who can see the room', async () => {
    const own = await app.inject({
      method: 'GET',
      url: `${path}/presentation`,
      headers: { authorization: `Bearer token-${alice.subject}` }
    })
    expect(own.statusCode).toBe(200)
    expect(own.headers['content-type']).toBe('application/pdf')
    expect(own.headers['x-content-type-options']).toBe('nosniff')
    expect(own.rawPayload.toString()).toBe('%PDF-1.4 slides')
    expect((await call('GET', `${path}/presentation`, carol)).status).toBe(404)
    expect((await call('GET', `${path}/presentation`, null)).status).toBe(401)
  })

  it('starts the meeting and lets a guest with the code join', async () => {
    const started = await call<{ status: string; url: string }>(
      'POST',
      `${path}/start`,
      alice
    )
    expect(started.body.status).toBe('joined')
    expect(new URL(started.body.url).searchParams.get('role')).toBe('MODERATOR')
    expect(fake.presentations).toEqual(['slides.pdf'])
    expect((await events(room.id)).map(e => e.type)).toContain(
      'com.twake.bbb.meeting.started.v1'
    )

    const shown = await call<PublicRoom>('GET', `${path}/public`, null)
    expect(shown.body).toMatchObject({
      name: 'Daily',
      ownerName: 'alice',
      online: true,
      viewerAccessCode: true,
      canStart: false
    })
    const refused = await call('POST', `${path}/join`, null, { name: 'Guest' })
    expect(refused.body).toEqual({ status: 'refused', reason: 'access_code' })
    const details = await call<RoomDetails>('GET', path, alice)
    const joined = await call<{ status: string; url: string }>(
      'POST',
      `${path}/join`,
      null,
      { name: 'Guest', accessCode: details.body.settings.glViewerAccessCode }
    )
    expect(joined.body.status).toBe('joined')
    expect(new URL(joined.body.url).searchParams.get('fullName')).toBe('Guest')
    expect(details.body.online).toBe(true)
    expect(details.body.participants).toBe(2)
    const list = await call<{ rooms: Room[] }>('GET', '/api/rooms', alice)
    expect(
      list.body.rooms.find(listed => listed.friendlyId === room.friendlyId)
    ).toMatchObject({ online: true, participants: 2 })
  })

  it('refuses the presentation link once altered, moved to another room or out of date', async () => {
    const link = new URL(fake.created[0]?.presentation?.url ?? '')
    const expires = link.searchParams.get('expires') ?? ''
    const token = link.searchParams.get('token') ?? ''
    const fetched = async (roomId: string, until: string, given: string) => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/presentations/${roomId}?expires=${until}&token=${given}`
      })
      return response.statusCode
    }
    expect(link.pathname).toBe(`/api/presentations/${room.id}`)
    expect(await fetched(room.id, expires, token)).toBe(200)
    const later = String(Date.now() + 86_400_000)
    expect(await fetched(room.id, later, token)).toBe(403)
    expect(await fetched(room.id, expires, altered(token))).toBe(403)
    expect(await fetched(randomUUID(), expires, token)).toBe(403)
    // The link BBB got, a day later
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 86_400_000 })
    try {
      expect(await fetched(room.id, expires, token)).toBe(403)
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the meeting running when BBB fails to answer', async () => {
    fake.outage.on = true
    await expect(pollMeetings(deps)).rejects.toThrow(BbbError)
    expect((await call('POST', `${path}/join`, alice)).status).toBe(500)
    expect((await call('POST', `${path}/start`, alice)).status).toBe(500)
    fake.outage.on = false
    const details = await call<RoomDetails>('GET', path, alice)
    expect(details.body.online).toBe(true)
    expect((await events(room.id)).map(e => e.type)).not.toContain(
      'com.twake.bbb.meeting.ended.v1'
    )
  })

  describe('a deletion while BBB fails', () => {
    /** A room of its owner with two recordings in BBB */
    const recordedRoom = async (owner: Identity) => {
      const created = await call<Room>('POST', '/api/rooms', owner, {
        name: 'Recorded'
      })
      const [row] = await asSystemRaw(
        tx => tx<{ meeting_id: string }[]>`
          select meeting_id from rooms where id = ${created.body.id}`
      )
      const meetingId = row?.meeting_id ?? ''
      for (let count = 0; count < 2; count += 1) {
        fake.recordings.push({
          recordId: `rec-${randomUUID()}`,
          meetingId,
          name: '',
          published: true,
          protected: false,
          metadata: {},
          startTime: new Date('2026-12-08T10:00:00Z'),
          endTime: new Date('2026-12-08T11:00:00Z'),
          participants: 1,
          formats: []
        })
      }
      return {
        target: `/api/rooms/${created.body.friendlyId}`,
        kept: () => fake.recordings.filter(r => r.meetingId === meetingId)
      }
    }

    it('keeps the room, which finds its recordings back', async () => {
      const { target, kept } = await recordedRoom(alice)
      fake.outage.on = true
      try {
        expect((await call('DELETE', target, alice)).status).toBe(500)
      } finally {
        fake.outage.on = false
      }
      expect((await call('GET', target, alice)).status).toBe(200)
      expect(kept()).toHaveLength(2)

      expect((await call('DELETE', target, alice)).status).toBe(204)
      expect((await call('GET', target, alice)).status).toBe(404)
      expect(kept()).toEqual([])
    })

    it('ends on the next try what it left halfway', async () => {
      const { target, kept } = await recordedRoom(alice)
      const [first] = kept()
      const failing = vi
        .spyOn(fake.bbb, 'deleteRecordings')
        .mockImplementationOnce(() => {
          fake.recordings.splice(
            fake.recordings.findIndex(r => r === first),
            1
          )
          return Promise.resolve()
        })
        .mockRejectedValueOnce(new BbbError('deleteRecordings', 'http', '502'))
      try {
        expect((await call('DELETE', target, alice)).status).toBe(500)
      } finally {
        failing.mockRestore()
      }
      expect((await call('GET', target, alice)).status).toBe(200)
      expect(kept()).toHaveLength(1)

      expect((await call('DELETE', target, alice)).status).toBe(204)
      expect(kept()).toEqual([])
    })

    it('erases a person when their event is tried again', async () => {
      const { target, kept } = await recordedRoom(carol)
      const deleted = {
        exchange: 'test',
        routingKey: 'user.deleted',
        messageId: `routes-${randomUUID()}`,
        body: { uuid: carol.userId, internalEmail: carol.email }
      }
      fake.outage.on = true
      try {
        await expect(handle(deleted)).rejects.toThrow(BbbError)
      } finally {
        fake.outage.on = false
      }
      expect((await call('GET', target, carol)).status).toBe(200)
      expect(kept()).toHaveLength(2)

      // The same message: the failure left no trace of the first try
      expect(await handle(deleted)).toBe('handled')
      expect((await call('GET', target, carol)).status).toBe(404)
      expect(kept()).toEqual([])
    })
  })

  it('refuses the one who guesses the access code, not the people who wait', async () => {
    const join = (remoteAddress: string, payload: Record<string, string>) =>
      app.inject({
        method: 'POST',
        url: `${path}/join`,
        remoteAddress,
        payload
      })
    const guesser = '203.0.113.7'
    for (const accessCode of ['wrong1', 'wrong2', 'wrong3']) {
      const refused = await join(guesser, { name: 'Guest', accessCode })
      expect(refused.json()).toEqual({
        status: 'refused',
        reason: 'access_code'
      })
    }
    const details = await call<RoomDetails>('GET', path, alice)
    const accessCode = details.body.settings.glViewerAccessCode
    const held = await join(guesser, { name: 'Guest', accessCode })
    expect(held.statusCode).toBe(429)
    expect(held.json()).toEqual({ error: 'too_many_attempts' })
    // Asking without a code is not counted, and another address is not held
    expect((await join(guesser, { name: 'Guest' })).statusCode).toBe(200)
    const other = await join('203.0.113.8', { name: 'Guest', accessCode })
    expect(other.json()).toMatchObject({ status: 'joined' })
  })

  it('keeps the meeting running when the end callback is not the one BBB got', async () => {
    const link = new URL(fake.created[0]?.params.meetingEndedURL ?? '')
    const meetingId = link.searchParams.get('meeting_id') ?? ''
    const token = link.searchParams.get('token') ?? ''
    const ended = async (id: string, given: string) => {
      const response = await app.inject({
        method: 'GET',
        url: `/meeting_ended?meeting_id=${id}&token=${given}`
      })
      return response.statusCode
    }
    expect(await ended(meetingId, altered(token))).toBe(403)
    expect(await ended(meetingId, 'guess')).toBe(403)
    // The token of this meeting ends no other
    expect(await ended(`${meetingId}-other`, token)).toBe(403)
    const details = await call<RoomDetails>('GET', path, alice)
    expect(details.body.online).toBe(true)
    expect((await events(room.id)).map(e => e.type)).not.toContain(
      'com.twake.bbb.meeting.ended.v1'
    )
  })

  it('refuses a recording that BBB did not sign', async () => {
    const meetingId = fake.created[0]?.params.meetingID ?? ''
    const recordId = `rec-${randomUUID()}`
    fake.recordings.push({
      recordId,
      meetingId,
      name: '',
      published: true,
      protected: false,
      metadata: {},
      startTime: new Date('2026-12-09T10:00:00Z'),
      endTime: new Date('2026-12-09T11:00:00Z'),
      participants: 1,
      formats: []
    })
    try {
      const claims = { meeting_id: meetingId, record_id: recordId }
      const forged = await new SignJWT(claims)
        .setProtectedHeader({ alg: 'HS256' })
        .sign(new TextEncoder().encode('x'.repeat(32)))
      const unsigned = new UnsecuredJWT(claims).encode()
      for (const token of [forged, unsigned]) {
        const ready = await call('POST', '/recording_ready', null, {
          signed_parameters: token
        })
        expect(ready.status).toBe(401)
      }
      const listed = await call<{ recordings: Recording[] }>(
        'GET',
        `${path}/recordings`,
        alice
      )
      expect(listed.body.recordings).toEqual([])
    } finally {
      fake.recordings.splice(0)
    }
  })

  it('ends the meeting on the callback of BBB', async () => {
    const [row] = await asSystemRaw(
      tx => tx<{ meeting_id: string }[]>`
        select meeting_id from rooms where id = ${room.id}`
    )
    const meetingId = row?.meeting_id ?? ''
    fake.running.delete(meetingId)
    const ended = await app.inject({
      method: 'GET',
      url: called(fake.created[0]?.params.meetingEndedURL)
    })
    expect(ended.statusCode).toBe(200)
    const after = await call<RoomDetails>('GET', path, alice)
    expect(after.body.online).toBe(false)
    expect(after.body.lastSession).not.toBeNull()
    expect((await events(room.id)).map(e => e.type)).toContain(
      'com.twake.bbb.meeting.ended.v1'
    )

    // A recording comes in.
    fake.recordings.push({
      recordId: `rec-${randomUUID()}`,
      meetingId,
      name: '',
      published: true,
      protected: false,
      metadata: {},
      startTime: new Date('2026-12-09T10:00:00Z'),
      endTime: new Date('2026-12-09T11:00:00Z'),
      participants: 3,
      formats: [
        {
          type: 'presentation',
          url: 'https://bbb.test/playback/presentation/2.3/x',
          lengthMinutes: 58
        },
        {
          type: 'video',
          url: 'https://bbb.test/playback/video/x/',
          lengthMinutes: 60
        }
      ]
    })
    const token = await new SignJWT({
      meeting_id: meetingId,
      record_id: fake.recordings[0]?.recordId
    })
      .setProtectedHeader({ alg: 'HS256' })
      .sign(new TextEncoder().encode(BBB_SECRET))
    const ready = await call('POST', '/recording_ready', null, {
      signed_parameters: token
    })
    expect(ready.status).toBe(200)
  })

  it('lists, changes and serves the recordings', async () => {
    const recordId = fake.recordings[0]?.recordId ?? ''
    const listed = await call<{ recordings: Recording[] }>(
      'GET',
      `${path}/recordings`,
      bob
    )
    expect(listed.body.recordings).toEqual([
      {
        recordId,
        name: 'Daily',
        visibility: 'Published',
        lengthMinutes: 60,
        participants: 3,
        recordedAt: '2026-12-09T10:00:00.000Z',
        formats: [
          {
            type: 'presentation',
            url: 'https://bbb.test/playback/presentation/2.3/x'
          },
          { type: 'video', url: 'https://bbb.test/playback/video/x/' }
        ],
        room: { friendlyId: room.friendlyId, name: 'Daily' }
      }
    ])
    expect((await events(recordId)).map(e => e.type)).toEqual([
      'com.twake.bbb.recording.ready.v1'
    ])
    // Its link opens the recordings tab of the room's page
    expect(
      await asSystemRaw(
        tx => tx<{ url: string }[]>`
          select event->'data'->>'url' as url from outbox
          where event->>'subject' = ${recordId}`
      )
    ).toEqual([
      { url: `https://bbb-app.test/rooms/${room.friendlyId}/recordings` }
    ])

    const changed = await call<Recording>(
      'PATCH',
      `/api/recordings/${recordId}`,
      alice,
      { visibility: 'Public', name: 'Kickoff' }
    )
    expect(changed.body).toMatchObject({
      visibility: 'Public',
      name: 'Kickoff'
    })
    const publicOnes = await call<{ recordings: Recording[] }>(
      'GET',
      `${path}/public-recordings`,
      null
    )
    expect(publicOnes.body.recordings.map(r => r.recordId)).toEqual([recordId])
    const mine = await call<{ recordings: Recording[] }>(
      'GET',
      '/api/recordings?q=kick',
      erin
    )
    expect(mine.body.recordings.map(r => r.name)).toEqual(['Kickoff'])
    const file = await call('GET', `/api/recordings/${recordId}/file`, bob)
    expect(file.body).toEqual({
      url: 'https://bbb.test/playback/video/x/video-0.m4v',
      size: 1234
    })

    const resynced = await call<{ count: number }>(
      'POST',
      `${path}/recordings/resync`,
      alice
    )
    expect(resynced.body).toEqual({ count: 1 })
  })

  it('hides a recording from those who do not see its room', async () => {
    const recordId = fake.recordings[0]?.recordId ?? ''
    const recording = `/api/recordings/${recordId}`
    for (const who of [dan, stranger]) {
      const answers = [
        await call('GET', `${path}/recordings`, who),
        await call('PATCH', recording, who, { name: 'Taken' }),
        await call('GET', `${recording}/file`, who),
        await call('DELETE', recording, who)
      ]
      expect(
        answers.map(answer => answer.status),
        who.subject
      ).toEqual([404, 404, 404, 404])
      const theirs = await call<{ recordings: Recording[] }>(
        'GET',
        '/api/recordings',
        who
      )
      expect(theirs.body.recordings).toEqual([])
    }
    const listed = await call<{ recordings: Recording[] }>(
      'GET',
      `${path}/recordings`,
      alice
    )
    expect(listed.body.recordings.map(r => [r.recordId, r.name])).toEqual([
      [recordId, 'Daily']
    ])
  })

  it('hides a room and its recording from their owner signed in to another organization', async () => {
    const before = await call<RoomDetails>('GET', path, alice)
    const recordId = fake.recordings[0]?.recordId ?? ''
    const recording = `/api/recordings/${recordId}`
    const answers = [
      await call('GET', path, aliceElsewhere),
      await call('DELETE', path, aliceElsewhere),
      await call('PATCH', recording, aliceElsewhere, { name: 'Taken' }),
      await call('DELETE', recording, aliceElsewhere)
    ]
    expect(answers.map(answer => answer.status)).toEqual([404, 404, 404, 404])

    expect((await call<RoomDetails>('GET', path, alice)).body).toEqual(
      before.body
    )
    const listed = await call<{ recordings: Recording[] }>(
      'GET',
      `${path}/recordings`,
      alice
    )
    expect(listed.body.recordings.map(r => [r.recordId, r.name])).toEqual([
      [recordId, 'Daily']
    ])
  })

  it('lists on the public page of a room the recordings made public only', async () => {
    const recordId = fake.recordings[0]?.recordId ?? ''
    const settings = await call<OrganizationSettings>(
      'GET',
      '/api/admin/settings',
      alice
    )
    await call('PUT', '/api/admin/settings', alice, {
      ...settings.body,
      allowedVisibilities: [
        'Published',
        'Unpublished',
        'Protected',
        'Public',
        'Public/Protected'
      ]
    })
    const publicWhen = async (visibility: Recording['visibility']) => {
      const changed = await call<Recording>(
        'PATCH',
        `/api/recordings/${recordId}`,
        alice,
        { visibility }
      )
      expect(changed.body.visibility).toBe(visibility)
      const listed = await call<{ recordings: Recording[] }>(
        'GET',
        `${path}/public-recordings`,
        null
      )
      return listed.body.recordings.map(r => r.recordId)
    }
    expect(await publicWhen('Public/Protected')).toEqual([recordId])
    expect(await publicWhen('Protected')).toEqual([])
    expect(await publicWhen('Unpublished')).toEqual([])
    expect(await publicWhen('Published')).toEqual([])
    await call('PUT', '/api/admin/settings', alice, settings.body)
  })

  it('lets the admin see and configure the organization', async () => {
    const rooms = await call<{ rooms: Room[] }>(
      'GET',
      '/api/admin/rooms?q=dai',
      alice
    )
    expect(rooms.body.rooms.map(r => [r.friendlyId, r.access])).toEqual([
      [room.friendlyId, 'owner']
    ])
    const recordings = await call<{ recordings: Recording[] }>(
      'GET',
      '/api/admin/recordings?q=daily',
      alice
    )
    // The resync took the name and visibility of BBB back
    expect(recordings.body.recordings.map(r => [r.name, r.visibility])).toEqual(
      [['Daily', 'Published']]
    )
    expect((await call('GET', '/api/admin/rooms', bob)).status).toBe(403)
    expect(
      await call('GET', `/api/admin/rooms?q=${'a'.repeat(101)}`, alice)
    ).toEqual({ status: 400, body: { error: 'invalid_request' } })

    const settings: OrganizationSettings = {
      shareRooms: false,
      presentationUpload: true,
      defaultVisibility: 'Unpublished',
      roomLimit: 1,
      canRecord: true,
      allowedVisibilities: ['Published', 'Unpublished']
    }
    expect(
      (await call('PUT', '/api/admin/settings', alice, settings)).body
    ).toEqual(settings)
    expect((await call('GET', '/api/admin/settings', alice)).body).toEqual(
      settings
    )
    const configuration = await call<Record<string, string>>(
      'PUT',
      '/api/admin/room-configuration',
      alice,
      { name: 'record', value: 'true' }
    )
    expect(configuration.body.record).toBe('true')
    // The organization allows one room per person, alice has hers
    expect(
      (await call('POST', '/api/rooms', alice, { name: 'Second' })).status
    ).toBe(409)
  })

  it('holds a room to what its organization allows', async () => {
    // The organization allows two visibilities, shares no room and forces the
    // recording on
    const before = await call<RoomDetails>('GET', path, alice)
    const recordId = fake.recordings[0]?.recordId ?? ''
    expect(
      await call('PATCH', `/api/recordings/${recordId}`, alice, {
        visibility: 'Public'
      })
    ).toEqual({ status: 409, body: { error: 'visibility_not_allowed' } })
    expect(
      await call('POST', `${path}/members`, alice, { emails: [dan.email] })
    ).toEqual({ status: 403, body: { error: 'sharing_disabled' } })
    expect(
      await call('PUT', `${path}/settings`, alice, {
        name: 'record',
        value: 'false'
      })
    ).toEqual({ status: 409, body: { error: 'forced_by_organization' } })

    const settings = await call<OrganizationSettings>(
      'GET',
      '/api/admin/settings',
      alice
    )
    await call('PUT', '/api/admin/settings', alice, {
      ...settings.body,
      presentationUpload: false
    })
    expect(
      await call(
        'PUT',
        `${path}/presentation?filename=other.pdf`,
        alice,
        Buffer.from('%PDF-1.4 other'),
        { 'content-type': 'application/pdf' }
      )
    ).toEqual({ status: 403, body: { error: 'upload_disabled' } })
    await call('PUT', '/api/admin/settings', alice, settings.body)

    expect((await call<RoomDetails>('GET', path, alice)).body).toEqual(
      before.body
    )
    const listed = await call<{ recordings: Recording[] }>(
      'GET',
      `${path}/recordings`,
      alice
    )
    expect(listed.body.recordings.map(r => r.visibility)).toEqual(['Published'])
  })

  it('keeps the admin area of an organization to its admins', async () => {
    const settings = await call<OrganizationSettings>(
      'GET',
      '/api/admin/settings',
      alice
    )
    const asked = [
      ['GET', '/api/admin/recordings', undefined],
      ['GET', '/api/admin/settings', undefined],
      ['PUT', '/api/admin/settings', { ...settings.body, roomLimit: 100 }],
      ['GET', '/api/admin/room-configuration', undefined],
      [
        'PUT',
        '/api/admin/room-configuration',
        { name: 'record', value: 'optional' }
      ]
    ] as const
    for (const [method, target, body] of asked) {
      const as = async (who: Identity | null) =>
        (await call(method, target, who, body)).status
      // bob is a member of the organization, carol belongs to none
      expect(
        [await as(bob), await as(carol), await as(null)],
        `${method} ${target}`
      ).toEqual([403, 403, 401])
    }
    expect((await call('GET', '/api/admin/settings', alice)).body).toEqual(
      settings.body
    )
    const configuration = await call<Record<string, string>>(
      'GET',
      '/api/admin/room-configuration',
      alice
    )
    expect(configuration.body.record).toBe('true')

    // The admin of another organization sees their own, which has nothing
    const rooms = await call<{ rooms: Room[] }>(
      'GET',
      '/api/admin/rooms',
      stranger
    )
    expect(rooms.body.rooms).toEqual([])
    const recordings = await call<{ recordings: Recording[] }>(
      'GET',
      '/api/admin/recordings',
      stranger
    )
    expect(recordings.body.recordings).toEqual([])
  })

  it('gives the default visibility to a recording the callback of BBB did not bring', async () => {
    const from = (origin: string): BbbRecording => ({
      recordId: `rec-${randomUUID()}`,
      meetingId: fake.recordings[0]?.meetingId ?? '',
      name: '',
      published: true,
      protected: false,
      metadata: { 'bbb-origin': origin },
      startTime: new Date('2026-12-10T10:00:00Z'),
      endTime: new Date('2026-12-10T11:00:00Z'),
      participants: 2,
      formats: []
    })
    const missed = from(config.ORIGIN_NAME)
    // A room that came from Greenlight brings recordings with their visibility
    const imported = from('greenlight')
    fake.recordings.push(missed, imported)
    const resync = () => call('POST', `${path}/recordings/resync`, alice)
    expect((await resync()).body).toEqual({ count: 3 })
    const listed = await call<{ recordings: Recording[] }>(
      'GET',
      `${path}/recordings`,
      alice
    )
    expect(
      Object.fromEntries(
        listed.body.recordings.map(r => [r.recordId, r.visibility])
      )
    ).toMatchObject({
      [missed.recordId]: 'Unpublished',
      [imported.recordId]: 'Published'
    })
    expect((await events(missed.recordId)).map(e => e.type)).toEqual([
      'com.twake.bbb.recording.ready.v1'
    ])
    expect(await events(imported.recordId)).toEqual([])
    fake.recordings.splice(1)
    expect((await resync()).body).toEqual({ count: 1 })
  })

  it('keeps a B2C room to its owner and limits their rooms', async () => {
    const created = await call<Room>('POST', '/api/rooms', carol, {
      name: 'Mine'
    })
    expect(created.status).toBe(201)
    expect(
      (await call('POST', '/api/rooms', carol, { name: 'Again' })).status
    ).toBe(409)
    expect(
      (await call('GET', `/api/rooms/${created.body.friendlyId}`, alice)).status
    ).toBe(404)
    const deleted = await call(
      'DELETE',
      `/api/rooms/${created.body.friendlyId}`,
      carol
    )
    expect(deleted.status).toBe(204)
  })

  it('gives an imported room to its owner at their first sign-in', async () => {
    const owner = person('frank', orgA, 'member')
    tokens.set('token-frank', owner)
    const friendlyId = 'imp-ort-edr-oom'
    await asSystemRaw(
      tx => tx`insert into imported_rooms (friendly_id, meeting_id, owner_email,
          name, created_at, settings, shared_emails, presentation_filename,
          presentation_content_type, presentation)
        values (${friendlyId}, ${`meeting-${randomUUID()}`}, ${owner.email},
          'Imported', '2025-01-02T03:04:05Z', ${tx.json({ muteOnStart: 'true' })},
          ${tx.json([bob.email])}, 'old.pdf', 'application/pdf',
          ${Buffer.from('old')})`
    )
    const rooms = await call<{ rooms: Room[] }>('GET', '/api/rooms', owner)
    expect(rooms.body.rooms).toMatchObject([
      {
        friendlyId,
        name: 'Imported',
        access: 'owner',
        createdAt: '2025-01-02T03:04:05.000Z',
        presentation: { filename: 'old.pdf' }
      }
    ])
    const details = await call<RoomDetails>(
      'GET',
      `/api/rooms/${friendlyId}`,
      owner
    )
    expect(details.body.settings.muteOnStart).toBe('true')
    expect(details.body.invites).toEqual([bob.email])
  })

  it('applies the platform events to the copy', async () => {
    const at = (minute: number) =>
      new Date(Date.UTC(2026, 11, 9, 10, minute)).toISOString()
    const message = (routingKey: string, body: Record<string, unknown>) => ({
      exchange: 'test',
      routingKey,
      messageId: `routes-${randomUUID()}`,
      body
    })
    expect(
      await handle(
        message('user.settings.updated', {
          version: 3,
          payload: {
            email: alice.email.toUpperCase(),
            language: 'fr',
            theme: 'dark',
            display_name: 'Alice A.'
          }
        })
      )
    ).toBe('handled')
    // An older version is ignored
    await handle(
      message('user.settings.updated', {
        version: 2,
        payload: { email: alice.email, language: 'de' }
      })
    )
    expect((await call<Me>('GET', '/api/me', alice)).body).toMatchObject({
      name: 'Alice A.',
      language: 'fr',
      theme: 'dark'
    })

    await handle(
      message('b2b.member.role.changed', {
        organizationId: orgA,
        uuid: bob.userId,
        newRole: 'admin',
        timestamp: at(1)
      })
    )
    expect((await call<Me>('GET', '/api/me', bob)).body.role).toBe('admin')
    await handle(
      message('b2b.member.disabled', {
        organizationId: orgA,
        internalEmail: dan.email,
        timestamp: at(2)
      })
    )
    expect((await call('GET', '/api/me', dan)).status).toBe(401)

    await handle(
      message('organization.blocked', {
        organizationId: orgA,
        timestamp: at(3)
      })
    )
    expect((await call('POST', `${path}/start`, alice)).status).toBe(423)
    await handle(
      message('organization.unblocked', {
        organizationId: orgA,
        timestamp: at(4)
      })
    )

    await handle(
      message('domain.user.deleted', {
        organizationId: orgA,
        uuid: erin.userId,
        internalEmail: erin.email,
        timestamp: at(5)
      })
    )
    const details = await call<RoomDetails>('GET', path, alice)
    expect(details.body.members.map(m => m.email)).toEqual([bob.email])
  })

  it('lets a guest in as a viewer, once the meeting is started', async () => {
    const target = await newRoom(stranger, 'Webinar')
    const meetings = fake.created.length
    expect(await join(target.path, null, { name: 'Guest' })).toEqual({
      status: 'waiting'
    })
    expect(fake.created).toHaveLength(meetings)

    await call('POST', `${target.path}/start`, stranger)
    const joined = await join(target.path, null, { name: 'Guest' })
    const params = new URL(joined.url ?? '').searchParams
    expect(params.get('role')).toBe('VIEWER')
    expect(params.get('guest')).toBeNull()
  })

  it('sends the guests, not the owner, to the moderator who lets them in', async () => {
    const target = await newRoom(stranger, 'Lobby')
    await configure(target.path, stranger, 'guestPolicy', 'ASK_MODERATOR')
    const started = await call<{ url: string }>(
      'POST',
      `${target.path}/start`,
      stranger
    )
    expect(fake.created.at(-1)?.params.guestPolicy).toBe('ASK_MODERATOR')
    expect(new URL(started.body.url).searchParams.get('guest')).toBeNull()
    const joined = await join(target.path, null, { name: 'Guest' })
    expect(new URL(joined.url ?? '').searchParams.get('guest')).toBe('true')
  })

  it('asks a guest to accept the recording, not those who hold the room', async () => {
    const target = await newRoom(stranger, 'Recorded')
    await configure(target.path, stranger, 'record', 'true')
    expect(await join(target.path, stranger)).toMatchObject({
      status: 'joined'
    })
    expect(fake.created.at(-1)?.params.record).toBe('true')

    const refused = { status: 'refused', reason: 'recording_consent' }
    expect(await join(target.path, null, { name: 'Guest' })).toEqual(refused)
    expect(
      await join(target.path, null, { name: 'Guest', recordingConsent: false })
    ).toEqual(refused)
    // Signed in, but a stranger to the room
    expect(await join(target.path, carol)).toEqual(refused)
    expect(
      await join(target.path, null, { name: 'Guest', recordingConsent: true })
    ).toMatchObject({ status: 'joined' })
  })

  it('records nothing for an organization that may not record', async () => {
    const target = await newRoom(stranger, 'Unrecorded')
    await configure(target.path, stranger, 'record', 'true')
    const settings = await call<OrganizationSettings>(
      'GET',
      '/api/admin/settings',
      stranger
    )
    await call('PUT', '/api/admin/settings', stranger, {
      ...settings.body,
      canRecord: false
    })
    try {
      // The room asked for it before the organization lost the right
      await call('POST', `${target.path}/start`, stranger)
      expect(fake.created.at(-1)?.params).toMatchObject({
        meetingID: target.meetingId,
        record: 'false'
      })
      expect(
        await call('PUT', `${target.path}/settings`, stranger, {
          name: 'record',
          value: 'true'
        })
      ).toEqual({ status: 409, body: { error: 'forced_by_organization' } })
    } finally {
      await call('PUT', '/api/admin/settings', stranger, settings.body)
    }
  })

  it('starts no meeting of a blocked organization from the link of a room', async () => {
    const target = await newRoom(stranger, 'Blocked')
    const billing = (routingKey: string, minute: number) =>
      handle({
        exchange: 'test',
        routingKey,
        messageId: `routes-${randomUUID()}`,
        body: {
          organizationId: orgB,
          timestamp: new Date(Date.UTC(2026, 11, 9, 10, minute)).toISOString()
        }
      })
    await billing('organization.blocked', 1)
    const meetings = fake.created.length
    expect(await join(target.path, stranger)).toEqual({
      status: 'refused',
      reason: 'organization_blocked'
    })
    expect(fake.created).toHaveLength(meetings)
    await billing('organization.unblocked', 2)
    expect(await join(target.path, stranger)).toMatchObject({
      status: 'joined'
    })
  })

  it('ends a meeting when BBB lost it without calling back', async () => {
    const target = await newRoom(stranger, 'Lost')
    await call('POST', `${target.path}/start`, stranger)
    const online = async () =>
      (await call<RoomDetails>('GET', target.path, stranger)).body.online
    await pollMeetings(deps)
    expect(await online()).toBe(true)

    fake.running.delete(target.meetingId)
    await pollMeetings(deps)
    expect(await online()).toBe(false)
    expect((await events(target.id)).map(e => e.type)).toEqual([
      'com.twake.bbb.meeting.started.v1',
      'com.twake.bbb.meeting.ended.v1'
    ])
  })

  it('counts the wrong codes of the address its proxies saw, not of the one a caller claims', async () => {
    const target = await newRoom(stranger, 'Guessed')
    await call(
      'POST',
      `${target.path}/access-codes/glViewerAccessCode`,
      stranger
    )
    for (const hops of [0, 1]) {
      const behind = await buildApp({
        ...deps,
        config: { ...config, HTTP_TRUSTED_PROXY_HOPS: hops }
      })
      // The one proxy adds the address it saw after what the caller sent
      const guess = async (address: string, claimed: string) => {
        const response = await behind.inject({
          method: 'POST',
          url: `${target.path}/join`,
          remoteAddress: hops === 0 ? address : '10.0.0.1',
          headers: {
            'x-forwarded-for': hops === 0 ? claimed : `${claimed}, ${address}`
          },
          payload: { name: 'Guest', accessCode: 'wrong1' }
        })
        return response.statusCode
      }
      try {
        const answers: number[] = []
        for (const last of ['1', '2', '3', '4']) {
          answers.push(await guess('203.0.113.7', `198.51.100.${last}`))
        }
        expect(answers, `${String(hops)} hops`).toEqual([200, 200, 200, 429])
        expect(await guess('203.0.113.8', '198.51.100.1')).toBe(200)
      } finally {
        await behind.close()
      }
    }
  })

  it('answers 503 while the database is away, 500 when a query is wrong', async () => {
    const failing = async (code: string) => {
      // Drizzle wraps the error of Postgres
      const error = new Error('Failed query', {
        cause: Object.assign(new Error('from Postgres'), { code })
      })
      const broken = await buildApp({
        ...deps,
        authenticate: () => Promise.reject(error)
      })
      try {
        const response = await broken.inject({
          method: 'GET',
          url: '/api/me',
          headers: { authorization: 'Bearer token' }
        })
        return [response.statusCode, response.json<{ error: string }>().error]
      } finally {
        await broken.close()
      }
    }
    // A server shutting down, a lost connection, too many connections
    for (const code of ['57P01', 'ECONNREFUSED', '53300']) {
      expect(await failing(code), code).toEqual([503, 'unavailable'])
    }
    expect(await failing('42703')).toEqual([500, 'server_error'])
  })

  it('exports an organization, and nothing of another', async () => {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [
        fileURLToPath(
          new URL('./tools/exportOrganization.ts', import.meta.url)
        ),
        orgA
      ],
      { env: { ...process.env, DATABASE_MIGRATION_URL: database } }
    )
    const exported = JSON.parse(stdout) as {
      users: { email: string }[]
      rooms: Record<string, unknown>[]
    }
    const emails = exported.users.map(user => user.email)
    expect(emails).toEqual(expect.arrayContaining([alice.email, bob.email]))
    expect(emails).not.toContain(stranger.email)
    expect(exported).toMatchObject({
      format: 'twake-webinar-export',
      version: 1,
      organization: orgA
    })
    expect(exported.rooms.map(each => each.name)).toEqual(['Imported', 'Daily'])
    expect(exported.rooms[1]).toMatchObject({
      friendly_id: room.friendlyId,
      owner_email: alice.email,
      settings: { muteOnStart: 'true' },
      shared_with: [bob.email],
      presentation: {
        filename: 'slides.pdf',
        base64: Buffer.from('%PDF-1.4 slides').toString('base64')
      }
    })
  })

  it('deletes the recordings of a room from BBB with the room', async () => {
    const target = await newRoom(stranger, 'Archived')
    const others = fake.recordings.map(r => r.recordId)
    fake.recordings.push(
      recordingOf(target.meetingId),
      recordingOf(target.meetingId)
    )
    expect((await call('DELETE', target.path, stranger)).status).toBe(204)
    expect(fake.recordings.map(r => r.recordId)).toEqual(others)
  })

  it('erases a B2C person: their rooms, the recordings and the preferences', async () => {
    const target = await newRoom(carol, 'Personal')
    const others = fake.recordings.map(r => r.recordId)
    fake.recordings.push(recordingOf(target.meetingId))
    const event = (routingKey: string, body: Record<string, unknown>) =>
      handle({
        exchange: 'test',
        routingKey,
        messageId: `routes-${randomUUID()}`,
        body
      })
    await event('user.settings.updated', {
      version: 1,
      payload: { email: carol.email, language: 'fr' }
    })
    const left = () =>
      asSystemRaw(
        tx => tx`select 'room' as kept from rooms where owner_id = ${carol.userId}
          union all
          select 'preferences' from user_settings where email = ${carol.email}`
      )
    expect(await left()).toHaveLength(2)

    expect(
      await event('user.deleted', {
        uuid: carol.userId,
        internalEmail: carol.email,
        timestamp: new Date().toISOString()
      })
    ).toBe('handled')
    expect(await left()).toEqual([])
    expect(fake.recordings.map(r => r.recordId)).toEqual(others)
    // The rooms of the others stay
    expect((await call('GET', path, alice)).status).toBe(200)
  })

  it('removes a member, the presentation, a recording, then the room', async () => {
    expect(
      (await call('DELETE', `${path}/members/${bob.userId}`, alice)).status
    ).toBe(204)
    expect((await call('DELETE', `${path}/presentation`, alice)).status).toBe(
      204
    )
    const recordId = fake.recordings[0]?.recordId ?? ''
    expect(
      (await call('DELETE', `/api/recordings/${recordId}`, alice)).status
    ).toBe(204)
    expect((await call('DELETE', path, alice)).status).toBe(204)
    expect((await call('GET', path, alice)).status).toBe(404)
    const left = await asSystemRaw(
      tx => tx`select 1 from room_settings where room_id = ${room.id}
        union all select 1 from recordings where room_id = ${room.id}`
    )
    expect(left).toHaveLength(0)
  })

  it('refuses a session once a back-channel logout ended it, and no other', async () => {
    const sessions = new Map(
      ['sid-logout-test', 'sid-logout-other'].map(sessionId => [
        sessionId,
        { ...stranger, sessionId }
      ])
    )
    const signedIn = await buildApp({
      ...deps,
      authenticate: createAuthenticator({
        provider: {
          ...deps.provider,
          identify: token => Promise.resolve(sessions.get(token) ?? null)
        },
        isRevoked: sessionId => isSessionRevoked(db, sessionId)
      })
    })
    const me = async (sessionId: string) => {
      const response = await signedIn.inject({
        method: 'GET',
        url: '/api/me',
        headers: { authorization: `Bearer ${sessionId}` }
      })
      return response.statusCode
    }
    try {
      expect(await me('sid-logout-test')).toBe(200)
      const logout = await signedIn.inject({
        method: 'POST',
        url: '/api/auth/backchannel-logout',
        payload: { logout_token: 'logout-test' }
      })
      expect(logout.statusCode).toBe(200)
      expect(await me('sid-logout-test')).toBe(401)
      expect(await me('sid-logout-other')).toBe(200)
    } finally {
      await signedIn.close()
    }
  })

  it('deletes an organization with its rooms', async () => {
    await handle({
      exchange: 'test',
      routingKey: 'domain.organization.deleted',
      messageId: `routes-${randomUUID()}`,
      body: { organizationId: orgA }
    })
    const left = await asSystemRaw(
      tx => tx`select 1 from rooms where org_id = ${orgA}
        union all select 1 from org_members where org_id = ${orgA}
        union all select 1 from org_settings where org_id = ${orgA}`
    )
    expect(left).toHaveLength(0)
  })
})
