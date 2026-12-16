import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { fakeSession } from '@/testing/fakeSession'
import { aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

const room = aRoom({ name: 'Weekly' })
const path = `/rooms/${room.friendlyId}/public_recordings`

describe('PublicRecordingsScreen', () => {
  it('shows a guest the recordings on the wallpaper, with a way to sign in and the logo in place of the bar', async () => {
    const session = fakeSession()
    const api = fakeWebinarApi({ rooms: [room] })
    renderRoute(path, { api, session, user: null })
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Public recordings of Weekly'
      })
    ).toBeInTheDocument()
    expect(screen.queryByTestId('wallpaper')).toBeInTheDocument()
    expect(
      within(screen.getByRole('contentinfo')).queryByRole('img', {
        name: 'Twake Webinar'
      })
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Join meeting' })).toHaveAttribute(
      'href',
      `/rooms/${room.friendlyId}/join`
    )
    // One banner: the bar is gone
    fireEvent.click(
      within(screen.getByRole('banner')).getByRole('button', {
        name: 'Sign in'
      })
    )
    expect(session.signIn).toHaveBeenCalled()
  })

  it('keeps the bar of a signed-in person, without the logo at the foot', async () => {
    const api = fakeWebinarApi({ rooms: [room] })
    renderRoute(path, { api })
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByTestId('wallpaper')).toBeInTheDocument()
    expect(screen.queryByRole('contentinfo')).toBe(null)
  })
})
