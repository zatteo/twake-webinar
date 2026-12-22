import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { JoinOutcome } from '@/application/rooms'
import { fakeSession } from '@/testing/fakeSession'
import { aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

const room = aRoom({ name: 'Weekly' })
const path = `/rooms/${room.friendlyId}/join`

describe('JoinScreen', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('welcomes a guest on the wallpaper, with a way to sign in and the logo in place of the bar', async () => {
    const session = fakeSession()
    const api = fakeWebinarApi({ rooms: [room] })
    renderRoute(path, { api, session, user: null })
    await screen.findByTestId('room-name')
    expect(screen.queryByTestId('wallpaper')).toBeInTheDocument()
    expect(
      within(screen.getByRole('contentinfo')).queryByRole('img', {
        name: 'Twake Webinar'
      })
    ).toBeInTheDocument()
    // One banner: the bar is gone
    fireEvent.click(
      within(screen.getByRole('banner')).getByRole('button', {
        name: 'Sign in'
      })
    )
    expect(session.signIn).toHaveBeenCalled()
  })

  it('keeps the bar of a signed-in person on the wallpaper, without the logo at the foot', async () => {
    const api = fakeWebinarApi({ rooms: [room] })
    renderRoute(path, { api })
    await screen.findByTestId('room-name')
    expect(screen.queryByTestId('wallpaper')).toBeInTheDocument()
    expect(screen.queryByRole('contentinfo')).toBe(null)
    expect(
      within(screen.getByRole('banner')).queryByRole('button', {
        name: 'Sign in'
      })
    ).toBe(null)
  })

  it('shows the picture of the room over its name, its host with their initials, and where its recordings are', async () => {
    const api = fakeWebinarApi({ rooms: [room] })
    renderRoute(path, { api, user: null })
    const name = await screen.findByTestId('room-name')
    const picture = screen.getByTestId('room-picture')
    expect(
      picture.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(screen.getByTestId('room-host')).toHaveTextContent(
      /^AMHosted by Alice Martin$/
    )
    expect(
      screen.getByRole('link', { name: 'Public recordings' })
    ).toHaveAttribute('href', `/rooms/${room.friendlyId}/public_recordings`)
  })

  it('lets a guest wait, and joins again once the meeting starts', async () => {
    const outcomes: JoinOutcome[] = [
      { status: 'waiting' },
      { status: 'refused', reason: 'access_code' }
    ]
    const join = vi.fn(
      (): JoinOutcome => outcomes.shift() ?? { status: 'waiting' }
    )
    const api = fakeWebinarApi({ rooms: [room] }, join)
    renderRoute(path, { api, user: null })
    expect(await screen.findByTestId('room-name')).toHaveTextContent('Weekly')
    fireEvent.change(screen.getByLabelText(/Your name/), {
      target: { value: ' Ada Guest ' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }))
    expect(await screen.findByTestId('waiting')).toBeInTheDocument()
    expect(join).toHaveBeenCalledWith(expect.anything(), {
      name: 'Ada Guest',
      recordingConsent: false
    })
    act(() => {
      api.setOnline(room.friendlyId, true)
    })
    expect(
      await screen.findByText('This access code is not valid.')
    ).toBeInTheDocument()
    expect(join).toHaveBeenCalledTimes(2)
  })

  it('says under which name it joins, in place of the form, until the meeting opens', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { assign })
    const api = fakeWebinarApi({ rooms: [room] }, () => ({
      status: 'joined',
      url: 'https://meet.example.com/join'
    }))
    renderRoute(path, { api, user: null })
    fireEvent.change(await screen.findByLabelText(/Your name/), {
      target: { value: 'Ada Guest' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Joining as Ada Guest…'
    )
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('https://meet.example.com/join')
    })
    // The page stays while the meeting loads
    expect(screen.getByRole('status')).toHaveTextContent(
      'Joining as Ada Guest…'
    )
    expect(screen.queryByLabelText(/Your name/)).toBe(null)
    expect(screen.getByRole('button', { name: 'Join meeting' })).toBeDisabled()

    // Back from the meeting, the browser shows the page as it left it
    fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }))
    expect(await screen.findByLabelText(/Your name/)).toHaveValue('Ada Guest')
    expect(screen.getByRole('button', { name: 'Join meeting' })).toBeEnabled()
  })

  it('asks a guest to accept the recording, and sends their answer', async () => {
    const recorded = aRoom({
      name: 'Recorded',
      access: 'shared',
      settings: { ...room.settings, record: 'true' }
    })
    const join = vi.fn(
      (_room: unknown, request: { recordingConsent?: boolean }): JoinOutcome =>
        request.recordingConsent
          ? { status: 'waiting' }
          : { status: 'refused', reason: 'recording_consent' }
    )
    const api = fakeWebinarApi({ rooms: [recorded] }, join)
    renderRoute(`/rooms/${recorded.friendlyId}/join`, { api, user: null })
    fireEvent.change(await screen.findByLabelText(/Your name/), {
      target: { value: 'Ada' }
    })
    const consent = screen.getByRole('checkbox', {
      name: /I agree that this meeting may be recorded/
    })
    expect(consent).not.toBeChecked()
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }))
    expect(
      await screen.findByText('Accept the recording to join this meeting.')
    ).toBeInTheDocument()

    fireEvent.click(consent)
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }))
    expect(await screen.findByTestId('waiting')).toBeInTheDocument()
    expect(join).toHaveBeenLastCalledWith(expect.anything(), {
      name: 'Ada',
      recordingConsent: true
    })
  })

  it('offers to sign in when the room asks for it', async () => {
    const session = fakeSession()
    const api = fakeWebinarApi({ rooms: [room] }, () => ({
      status: 'refused',
      reason: 'authentication_required'
    }))
    renderRoute(path, { api, session, user: null })
    fireEvent.change(await screen.findByLabelText(/Your name/), {
      target: { value: 'Ada' }
    })
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }))
    expect(
      await screen.findByText('You must sign in to join this meeting.')
    ).toBeInTheDocument()
    const signIns = screen.getAllByRole('button', { name: 'Sign in' })
    fireEvent.click(signIns[signIns.length - 1] ?? document.body)
    expect(session.signIn).toHaveBeenCalled()
  })

  it('joins under the name of the signed-in person', async () => {
    const join = vi.fn((): JoinOutcome => ({ status: 'waiting' }))
    const api = fakeWebinarApi({ rooms: [room] }, join)
    renderRoute(path, { api })
    expect(
      await screen.findByText('Signed in as Alice Martin')
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }))
    expect(await screen.findByTestId('waiting')).toBeInTheDocument()
    expect(join).toHaveBeenCalledWith(expect.anything(), {
      recordingConsent: false
    })
  })
})
