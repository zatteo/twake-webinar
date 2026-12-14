import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  createAuthenticator,
  discoverIdentityProvider,
  type Identity,
  type IdentityProvider
} from './auth.ts'

const ISSUER = 'https://sso.test'
const AUDIENCE = 'webinar'
const CLIENT_ID = 'webinar-backend'
// A URL-encoded Basic header would change these characters
const CLIENT_SECRET = 's3cr+t/ &='
// `webinar-backend:s3cr+t/ &=` in base64, as `base64` gives it
const BASIC = 'Basic d2ViaW5hci1iYWNrZW5kOnMzY3IrdC8gJj0='
const LOGOUT_EVENT = 'http://schemas.openid.net/event/backchannel-logout'

type Claims = Record<string, unknown>
type Key = Awaited<ReturnType<typeof generateKeyPair>>['privateKey']

const inAnHour = () => Math.floor(Date.now() / 1000) + 3600

const alice = {
  sub: 'alice',
  sid: 'session-1',
  uuid: '0b0d9c66-5a0e-4d3b-9a43-3f1f7a0d4c11',
  email: 'Alice.Martin@Example.com',
  given_name: 'Alice',
  family_name: 'Martin',
  org_id: 'org-1',
  org_role: 'admin'
}

describe('the identity provider', () => {
  // The SSO as the backend calls it: discovery, introspection, userinfo, keys
  const tokens = new Map<string, { introspection: Claims; userinfo: Claims }>()
  const credentials: (string | null)[] = []
  let provider: IdentityProvider
  let signed: (claims: Claims, by?: Key) => Promise<string>

  let issued = 0
  /** A token of the SSO, active for an hour and meant for the app */
  const tokenWith = (introspection: Claims = {}, userinfo: Claims = {}) => {
    issued += 1
    const token = `token-${String(issued)}`
    tokens.set(token, {
      introspection: {
        active: true,
        sub: 'alice',
        aud: AUDIENCE,
        exp: inAnHour(),
        ...introspection
      },
      userinfo: { ...alice, ...userinfo }
    })
    return token
  }

  beforeAll(async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256')
    const key = {
      ...(await exportJWK(publicKey)),
      kid: 'sso-key',
      alg: 'RS256'
    }
    signed = (claims, by = privateKey) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'RS256', kid: 'sso-key' })
        .sign(by)

    const answer = async (request: Request): Promise<Response> => {
      const { origin, pathname } = new URL(request.url)
      if (origin !== ISSUER) return Response.json({}, { status: 404 })
      if (pathname === '/.well-known/openid-configuration') {
        return Response.json({
          issuer: ISSUER,
          introspection_endpoint: `${ISSUER}/introspect`,
          userinfo_endpoint: `${ISSUER}/userinfo`,
          jwks_uri: `${ISSUER}/jwks`
        })
      }
      if (pathname === '/jwks') return Response.json({ keys: [key] })
      if (pathname === '/introspect') {
        const authorization = request.headers.get('authorization')
        credentials.push(authorization)
        if (authorization !== BASIC) {
          return Response.json({ error: 'invalid_client' }, { status: 401 })
        }
        const form = new URLSearchParams(await request.text())
        return Response.json(
          tokens.get(form.get('token') ?? '')?.introspection ?? {
            active: false
          }
        )
      }
      if (pathname === '/userinfo') {
        const bearer = request.headers.get('authorization') ?? ''
        const known = tokens.get(bearer.replace(/^Bearer /, ''))
        return known
          ? Response.json(known.userinfo)
          : Response.json({ error: 'invalid_token' }, { status: 401 })
      }
      return Response.json({}, { status: 404 })
    }
    const sso: typeof fetch = (input, init) => answer(new Request(input, init))
    vi.stubGlobal('fetch', sso)
    provider = await discoverIdentityProvider({
      issuer: new URL(ISSUER),
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      audience: AUDIENCE
    })
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it('gives the identity of the person an active token belongs to', async () => {
    const exp = inAnHour()
    expect(await provider.identify(tokenWith({ exp }))).toEqual({
      subject: 'alice',
      userId: '0b0d9c66-5a0e-4d3b-9a43-3f1f7a0d4c11',
      email: 'alice.martin@example.com',
      name: 'Alice Martin',
      sessionId: 'session-1',
      expiresAt: new Date(exp * 1000),
      organizationId: 'org-1',
      organizationRole: 'admin'
    })
  })

  it('gives the SSO the client secret as it is, not URL-encoded', async () => {
    credentials.length = 0
    await provider.identify(tokenWith())
    expect(credentials).toEqual([BASIC])
  })

  it('gives no organization to a person the SSO puts in none', async () => {
    const alone = await provider.identify(
      tokenWith({}, { org_id: undefined, org_role: undefined })
    )
    expect(alone).toMatchObject({
      organizationId: null,
      organizationRole: null
    })
    // A role the app does not know gives no right
    const odd = await provider.identify(tokenWith({}, { org_role: 'janitor' }))
    expect(odd).toMatchObject({
      organizationId: 'org-1',
      organizationRole: null
    })
  })

  it('names a person by their given and family names, else by their name', async () => {
    const nameOf = async (userinfo: Claims) =>
      (await provider.identify(tokenWith({}, userinfo)))?.name
    // LemonLDAP may put the family name in the given name too
    expect(
      await nameOf({ given_name: 'Alice Martin', family_name: 'Martin' })
    ).toBe('Alice Martin')
    expect(
      await nameOf({
        given_name: undefined,
        family_name: undefined,
        name: 'A. Martin'
      })
    ).toBe('A. Martin')
    expect(
      await nameOf({ given_name: undefined, family_name: undefined })
    ).toBeNull()
  })

  it('refuses a token the SSO does not know, or that ended', async () => {
    const past = Math.floor(Date.now() / 1000) - 1
    expect(await provider.identify('unknown')).toBeNull()
    expect(await provider.identify(tokenWith({ active: false }))).toBeNull()
    expect(await provider.identify(tokenWith({ exp: past }))).toBeNull()
    expect(await provider.identify(tokenWith({ exp: undefined }))).toBeNull()
  })

  it('refuses a token meant for another application', async () => {
    expect(await provider.identify(tokenWith({ aud: 'mail' }))).toBeNull()
    expect(await provider.identify(tokenWith({ aud: ['mail'] }))).toBeNull()
    expect(await provider.identify(tokenWith({ aud: undefined }))).toBeNull()
    expect(
      await provider.identify(tokenWith({ aud: ['mail', AUDIENCE] }))
    ).toMatchObject({ subject: 'alice' })
  })

  it('refuses a token when the SSO describes someone else for it', async () => {
    expect(
      await provider.identify(tokenWith({ sub: 'alice' }, { sub: 'mallory' }))
    ).toBeNull()
  })

  it('refuses a person the SSO describes without an id, a session or an email', async () => {
    for (const userinfo of [
      { uuid: undefined },
      { uuid: 'not-a-uuid' },
      { sid: undefined },
      { email: 'not an email' }
    ]) {
      expect(
        await provider.identify(tokenWith({}, userinfo)),
        JSON.stringify(userinfo)
      ).toBeNull()
    }
  })

  const logout = (changes: Claims = {}): Claims => ({
    iss: ISSUER,
    aud: AUDIENCE,
    iat: Math.floor(Date.now() / 1000),
    sid: 'session-1',
    events: { [LOGOUT_EVENT]: {} },
    ...changes
  })

  it('gives the session a logout token of the SSO ends', async () => {
    expect(await provider.verifyLogoutToken(await signed(logout()))).toBe(
      'session-1'
    )
  })

  it('refuses a logout token that the SSO did not make for the app', async () => {
    const other = await generateKeyPair('RS256')
    const refused: [string, Promise<string>][] = [
      ['another key', signed(logout(), other.privateKey)],
      ['another issuer', signed(logout({ iss: 'https://sso.example' }))],
      ['another application', signed(logout({ aud: 'mail' }))],
      ['out of date', signed(logout({ exp: 1 }))],
      ['no date', signed(logout({ iat: undefined }))],
      ['no session', signed(logout({ sid: undefined }))],
      ['no event', signed(logout({ events: undefined }))],
      ['another event', signed(logout({ events: { other: {} } }))],
      // A nonce marks an ID token, which must not end a session
      ['an ID token', signed(logout({ nonce: 'n-0S6_WzA2Mj' }))]
    ]
    for (const [label, token] of refused) {
      await expect(
        provider.verifyLogoutToken(await token),
        label
      ).rejects.toThrow()
    }
  })
})

describe('the authenticator', () => {
  const identity = (changes: Partial<Identity> = {}): Identity => ({
    subject: 'alice',
    userId: '0b0d9c66-5a0e-4d3b-9a43-3f1f7a0d4c11',
    email: 'alice@example.com',
    name: 'Alice',
    sessionId: 'session-1',
    expiresAt: new Date('2026-12-14T10:00:00Z'),
    organizationId: null,
    organizationRole: null,
    ...changes
  })

  // An SSO that knows the tokens of the case, a clock and the ended sessions
  function authenticatorOf(known: Record<string, Identity>) {
    const identities = new Map(Object.entries(known))
    const asked: string[] = []
    const revoked = new Set<string>()
    let at = Date.parse('2026-12-14T09:00:00Z')
    const authenticate = createAuthenticator({
      provider: {
        identify: token => {
          asked.push(token)
          return Promise.resolve(identities.get(token) ?? null)
        },
        verifyLogoutToken: () => Promise.reject(new Error('not asked'))
      },
      isRevoked: sessionId => Promise.resolve(revoked.has(sessionId)),
      now: () => at
    })
    const wait = (seconds: number) => {
      at += seconds * 1000
    }
    return { authenticate, identities, asked, revoked, wait }
  }

  it('asks the SSO about a token once a minute', async () => {
    const { authenticate, asked, wait } = authenticatorOf({ a: identity() })
    expect(await authenticate('a')).toEqual(identity())
    wait(59)
    expect(await authenticate('a')).toEqual(identity())
    expect(asked).toEqual(['a'])
    wait(2)
    expect(await authenticate('a')).toEqual(identity())
    expect(asked).toEqual(['a', 'a'])
  })

  it('asks once for the requests that come together', async () => {
    const { authenticate, asked } = authenticatorOf({ a: identity() })
    expect(await Promise.all([authenticate('a'), authenticate('a')])).toEqual([
      identity(),
      identity()
    ])
    expect(asked).toEqual(['a'])
  })

  it('keeps the tokens apart', async () => {
    const bob = identity({ subject: 'bob', sessionId: 'session-2' })
    const { authenticate } = authenticatorOf({ a: identity(), b: bob })
    expect(await authenticate('a')).toEqual(identity())
    expect(await authenticate('b')).toEqual(bob)
    expect(await authenticate('a')).toEqual(identity())
  })

  it('asks again when a token ends within the minute', async () => {
    const soon = identity({ expiresAt: new Date('2026-12-14T09:00:10Z') })
    const { authenticate, identities, wait } = authenticatorOf({ a: soon })
    expect(await authenticate('a')).toEqual(soon)
    // The SSO no longer knows the token once it ended
    identities.delete('a')
    wait(11)
    expect(await authenticate('a')).toBeNull()
  })

  it('remembers for a minute that the SSO refused a token', async () => {
    const { authenticate, identities, asked, wait } = authenticatorOf({})
    expect(await authenticate('a')).toBeNull()
    identities.set('a', identity())
    expect(await authenticate('a')).toBeNull()
    expect(asked).toEqual(['a'])
    wait(61)
    expect(await authenticate('a')).toEqual(identity())
  })

  it('refuses a session at once when it is ended, and no other', async () => {
    const bob = identity({ subject: 'bob', sessionId: 'session-2' })
    const { authenticate, revoked } = authenticatorOf({ a: identity(), b: bob })
    expect(await authenticate('a')).toEqual(identity())
    revoked.add('session-1')
    expect(await authenticate('a')).toBeNull()
    expect(await authenticate('b')).toEqual(bob)
  })
})
