import { act, fireEvent, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { fakeSession } from '@/testing/fakeSession'
import { fakeWebinarApi, aRoom } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

describe('SessionProvider', () => {
  it('hides everything once another tab signs out, and offers to sign in again', async () => {
    const session = fakeSession()
    const room = aRoom({ name: 'Board meeting' })
    renderRoute('/', { session, api: fakeWebinarApi({ rooms: [room] }) })
    await screen.findByText('Board meeting')

    act(() => {
      session.endElsewhere()
    })
    expect(screen.queryByText('Board meeting')).toBe(null)
    expect(screen.queryByRole('banner')).toBe(null)
    expect(
      screen.getByText('Your session ended in another tab.')
    ).toBeInTheDocument()
    expect(document.title).not.toContain('Rooms')
    // Not by itself: the SSO session may not be over yet
    expect(session.signIn).not.toHaveBeenCalled()

    const signIn = screen.getByRole('button', { name: 'Sign in' })
    expect(signIn).toHaveFocus()
    fireEvent.click(signIn)
    expect(session.signIn).toHaveBeenCalledTimes(1)
  })

  it('leaves a guest on the page of the meeting', async () => {
    const session = fakeSession()
    const room = aRoom({ name: 'Board meeting' })
    renderRoute(`/rooms/${room.friendlyId}/join`, {
      user: null,
      session,
      api: fakeWebinarApi({ rooms: [room] })
    })
    await screen.findByTestId('room-name')
    act(() => {
      session.endElsewhere()
    })
    expect(screen.getByTestId('room-name')).toHaveTextContent('Board meeting')
  })
})
