import * as oidc from '@linagora/twake-oidc'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { oidcSession } from '@/adapters/oidc/oidcSession'

// The SSO, as twake-oidc reaches it: each case says what it answers.
vi.mock('@linagora/twake-oidc')

const ORIGIN = 'https://webinar.test'
const ROOM = '/rooms/abc-def-ghi-jkl'

/** What the SSO answers to a sign-in: who it is, and their tokens */
const answer = (workplaceFqdn = 'alice.twake.app'): oidc.SignInResult => ({
  userinfo: {
    sub: 'alice',
    name: 'Alice Martin',
    email: 'alice@example.com',
    workplaceFqdn
  },
  // The answer of the token endpoint, without the helpers openid-client adds
  tokenSet: {
    access_token: 'access',
    token_type: 'bearer',
    id_token: 'id-token'
  } as oidc.TokenSet
})

const refused = () => Promise.reject(new Error('state mismatch'))

/** The session started on `path`, as the app does when it loads */
function startOn(path: string, settings: oidc.SsoSettings = {}) {
  window.history.replaceState(null, '', path)
  return oidcSession(settings, ORIGIN).start()
}

describe('oidcSession', () => {
  beforeEach(() => {
    vi.mocked(oidc.resumeSession).mockResolvedValue(null)
    vi.mocked(oidc.signInSilently).mockImplementation(refused)
    vi.mocked(oidc.getPendingReturnTo).mockReturnValue(null)
  })

  it('gives the person the SSO session belongs to', async () => {
    vi.mocked(oidc.resumeSession).mockResolvedValue(answer())
    expect(await startOn('/')).toEqual({
      name: 'Alice Martin',
      email: 'alice@example.com',
      workplaceFqdn: 'alice.twake.app',
      idToken: 'id-token'
    })
  })

  it('gives no Workplace to a person the SSO gives none', async () => {
    vi.mocked(oidc.resumeSession).mockResolvedValue(answer(''))
    expect(await startOn('/')).toMatchObject({ workplaceFqdn: null })
  })

  it('gives nobody while the browser leaves for the SSO', async () => {
    expect(await startOn('/recordings')).toBeNull()
    expect(oidc.signInSilently).not.toHaveBeenCalled()
  })

  it('signs in on a public page only when an SSO session exists', async () => {
    vi.mocked(oidc.signInSilently).mockResolvedValue(answer())
    expect(await startOn(`${ROOM}/join`)).toMatchObject({
      email: 'alice@example.com'
    })
    // Without a session the guest stays on the page: nothing sends to the SSO
    vi.mocked(oidc.signInSilently).mockImplementation(refused)
    expect(await startOn(`${ROOM}/public_recordings`)).toBeNull()
    expect(oidc.resumeSession).not.toHaveBeenCalled()
    expect(oidc.startLogin).not.toHaveBeenCalled()
  })

  it('fails on a private page when the SSO refuses the session', async () => {
    vi.mocked(oidc.resumeSession).mockImplementation(refused)
    await expect(startOn(ROOM)).rejects.toThrow('state mismatch')
    expect(oidc.startLogin).not.toHaveBeenCalled()
  })

  it('asks the SSO once more when it answers another sign-in, then goes back to the page', async () => {
    // LemonLDAP answers the request of a refused silent sign-in
    vi.mocked(oidc.getPendingReturnTo).mockReturnValue(`${ROOM}/settings`)
    vi.mocked(oidc.resumeSession).mockImplementation(refused)
    expect(await startOn('/auth/callback?code=1&state=theirs')).toBeNull()
    expect(oidc.startLogin).toHaveBeenCalledTimes(1)

    // The browser comes back with the answer to that second request
    vi.mocked(oidc.resumeSession).mockResolvedValue(answer())
    expect(await startOn('/auth/callback?code=2&state=ours')).toMatchObject({
      email: 'alice@example.com'
    })
    expect(window.location.pathname).toBe(`${ROOM}/settings`)
    expect(oidc.startLogin).toHaveBeenCalledTimes(1)

    // A later sign-in gets its own second request
    vi.mocked(oidc.resumeSession).mockImplementation(refused)
    expect(await startOn('/auth/callback?code=3&state=theirs')).toBeNull()
    expect(oidc.startLogin).toHaveBeenCalledTimes(2)
  })

  it('asks the SSO once more only: a second refusal fails', async () => {
    vi.mocked(oidc.resumeSession).mockImplementation(refused)
    expect(await startOn('/auth/callback?code=1')).toBeNull()
    await expect(startOn('/auth/callback?code=2')).rejects.toThrow(
      'state mismatch'
    )
    expect(oidc.startLogin).toHaveBeenCalledTimes(1)
  })

  it('signs in where it is when the page to go back to is not one of the app', async () => {
    vi.mocked(oidc.getPendingReturnTo).mockReturnValue('//evil.test/rooms')
    vi.mocked(oidc.resumeSession).mockImplementation(refused)
    await startOn('/auth/callback?code=1')
    vi.mocked(oidc.resumeSession).mockResolvedValue(answer())
    // The browser refuses to show another site: asking for it would fail
    expect(await startOn('/auth/callback?code=2')).toMatchObject({
      email: 'alice@example.com'
    })
    expect(window.location.href).toBe(
      `${window.location.origin}/auth/callback?code=2`
    )
    expect(oidc.startLogin).toHaveBeenCalledTimes(1)
  })

  it('takes the sign-in back on the address the SSO is given', async () => {
    const settings = { SSO_REDIRECT_URI: `${ORIGIN}/signed-in` }
    vi.mocked(oidc.resumeSession).mockImplementation(refused)
    await expect(startOn('/auth/callback', settings)).rejects.toThrow(
      'state mismatch'
    )
    expect(await startOn('/signed-in?code=1', settings)).toBeNull()
    expect(oidc.startLogin).toHaveBeenCalledTimes(1)
  })
})
