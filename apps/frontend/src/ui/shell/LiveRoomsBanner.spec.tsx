import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

const live = aRoom({ name: 'Weekly', online: true, participants: 12 })
const sharedLive = aRoom({
  name: 'Design review',
  access: 'shared',
  online: true,
  participants: 3,
  owner: { userId: 'bob', email: 'bob@example.com', name: 'Bob Smith' }
})
const idle = aRoom({ name: 'Retro' })

describe('LiveRoomsBanner', () => {
  it('shows each room in progress, the shared ones too, with its participants', async () => {
    const api = fakeWebinarApi({ rooms: [live, sharedLive, idle] })
    renderRoute('/', { api })
    const banners = await screen.findAllByTestId('live-room')
    expect(banners.map(banner => banner.textContent)).toEqual([
      expect.stringMatching(/Weekly.*12 participants/),
      expect.stringMatching(/Design review.*3 participants/)
    ])
  })

  it('interrupts no screen reader as rooms start and their counts change', async () => {
    const api = fakeWebinarApi({ rooms: [live] })
    renderRoute('/', { api })
    expect(await screen.findByTestId('live-room')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBe(null)
    expect(screen.getByRole('region', { name: 'Rooms in progress' })).toBe(
      screen.getByTestId('live-room').parentElement
    )
  })

  it('stays above the other views', async () => {
    const api = fakeWebinarApi({ rooms: [sharedLive] })
    renderRoute('/recordings', { api })
    expect(await screen.findByTestId('live-room')).toHaveTextContent(
      'Design review'
    )
  })

  it('shows nothing when no room is in progress', async () => {
    const api = fakeWebinarApi({ rooms: [idle] })
    renderRoute('/', { api })
    await screen.findByTestId('room-row')
    expect(screen.queryByTestId('live-room')).toBeNull()
  })

  it('keeps the icon, the name and the buttons of a room on one line, on the left', async () => {
    const api = fakeWebinarApi({ rooms: [live] })
    renderRoute('/', { api })
    const banner = await screen.findByTestId('live-room')
    const line = within(banner).getByTestId('live-room-line')
    expect(line).toHaveTextContent(/^Weekly/)
    // Nothing but the cross is drawn beside the line: its items share one
    // centre and one gap
    const cross = within(banner).getByRole('button', { name: 'Hide Weekly' })
    const drawn = [...banner.querySelectorAll('svg, button')]
    expect(
      drawn.filter(item => !line.contains(item) && !cross.contains(item))
    ).toEqual([])
    expect(line).toContainElement(
      within(banner).getByRole('button', { name: 'Copy link Weekly' })
    )
    expect(line).toContainElement(
      within(banner).getByRole('button', { name: 'Join Weekly' })
    )
  })

  it('hides the banner of a room from its cross, and keeps the others', async () => {
    const api = fakeWebinarApi({ rooms: [live, sharedLive] })
    renderRoute('/', { api })
    const cross = await screen.findByRole('button', { name: 'Hide Weekly' })
    // Not "Close", which would read as ending the meeting
    expect(cross).toHaveAttribute('title', 'Hide')
    fireEvent.click(cross)
    expect(
      screen.getAllByTestId('live-room').map(each => each.textContent)
    ).toEqual([expect.stringContaining('Design review')])
    // The room is still in the list, to join
    expect(
      within(screen.getByRole('table')).queryByRole('button', {
        name: 'Join Weekly'
      })
    ).toBeInTheDocument()
  })

  it('shows nothing once the banner of every room in progress is hidden', async () => {
    renderRoute('/', { api: fakeWebinarApi({ rooms: [live] }) })
    fireEvent.click(await screen.findByRole('button', { name: 'Hide Weekly' }))
    expect(screen.queryByRole('region', { name: 'Rooms in progress' })).toBe(
      null
    )
  })

  it('hides the banner in the other tabs of the browser as well', async () => {
    renderRoute('/', { api: fakeWebinarApi({ rooms: [live] }) })
    expect(await screen.findByTestId('live-room')).toBeInTheDocument()
    // What another tab does on hiding it
    const session = `${live.id}@`
    localStorage.setItem('webinar.liveRooms.hidden', JSON.stringify([session]))
    fireEvent(
      window,
      new StorageEvent('storage', { key: 'webinar.liveRooms.hidden' })
    )
    await waitFor(() => {
      expect(screen.queryByTestId('live-room')).toBe(null)
    })
    // Kept by the browser, not by the tab
    expect(sessionStorage.getItem('webinar.liveRooms.hidden')).toBe(null)
  })

  it('keeps a banner hidden in this browser, on a page loaded again', async () => {
    const first = renderRoute('/', { api: fakeWebinarApi({ rooms: [live] }) })
    fireEvent.click(await screen.findByRole('button', { name: 'Hide Weekly' }))
    first.unmount()
    expect(localStorage.getItem('webinar.liveRooms.hidden')).toBe(
      JSON.stringify([`${live.id}@`])
    )

    renderRoute('/recordings', { api: fakeWebinarApi({ rooms: [live] }) })
    await screen.findByRole('heading', { name: 'Recordings', level: 1 })
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Join Weekly' })).toBe(null)
    })
    expect(screen.queryByTestId('live-room')).toBe(null)
  })

  it('shows the banner again for the next session of the room', async () => {
    const started = { ...live, lastSession: '2026-12-16T09:00:00.000Z' }
    const first = renderRoute('/', {
      api: fakeWebinarApi({ rooms: [started] })
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Hide Weekly' }))
    first.unmount()

    const again = { ...started, lastSession: '2026-12-16T14:00:00.000Z' }
    renderRoute('/', { api: fakeWebinarApi({ rooms: [again] }) })
    expect(await screen.findByTestId('live-room')).toHaveTextContent('Weekly')
  })

  it('copies the join link of the room', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    })
    const api = fakeWebinarApi({ rooms: [live] })
    renderRoute('/', { api })
    const banner = await screen.findByTestId('live-room')
    fireEvent.click(
      within(banner).getByRole('button', { name: 'Copy link Weekly' })
    )
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/rooms/${live.friendlyId}/join`
      )
    })
  })

  it('joins the meeting of the room', async () => {
    const api = fakeWebinarApi({ rooms: [live] })
    const startMeeting = vi.spyOn(api, 'startMeeting')
    renderRoute('/', { api })
    const banner = await screen.findByTestId('live-room')
    fireEvent.click(within(banner).getByRole('button', { name: 'Join Weekly' }))
    await waitFor(() => {
      expect(startMeeting).toHaveBeenCalledWith(live.friendlyId)
    })
  })
})
