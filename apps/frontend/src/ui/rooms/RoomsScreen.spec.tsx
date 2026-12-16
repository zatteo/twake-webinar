import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

const weekly = aRoom({ name: 'Weekly' })
const shared = aRoom({
  name: 'Design review',
  access: 'shared',
  owner: { userId: 'bob', email: 'bob@example.com', name: 'Bob Smith' }
})

const names = () =>
  screen.getAllByTestId('room-row').map(row => row.textContent)

describe('RoomsScreen', () => {
  it('lists every room, and filters the shared ones from the others', async () => {
    const api = fakeWebinarApi({ rooms: [weekly, shared] })
    renderRoute('/', { api })
    expect(
      await screen.findByRole('heading', { name: 'Rooms', level: 1 })
    ).toBeInTheDocument()
    expect(await screen.findAllByTestId('room-row')).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'Mine' }))
    expect(names()).toEqual([expect.stringContaining('Weekly')])
    expect(screen.getByRole('button', { name: 'Mine' })).toHaveAttribute(
      'aria-pressed',
      'true'
    )

    fireEvent.click(screen.getByRole('button', { name: 'Shared with me' }))
    expect(names()).toEqual([
      expect.stringMatching(/Design review.*Shared by Bob Smith/)
    ])
  })

  it('draws the icon of a room on a round background', async () => {
    renderRoute('/', { api: fakeWebinarApi({ rooms: [weekly] }) })
    const row = await screen.findByTestId('room-row')
    const icon = within(row).getByTestId('row-icon')
    expect(icon).toHaveStyle({ borderRadius: '50%' })
    // In the size the avatar gives it
    expect(icon.querySelector('svg')).not.toHaveClass('u-w-1')
  })

  it('draws the button that starts a room in grey', async () => {
    renderRoute('/', { api: fakeWebinarApi({ rooms: [weekly] }) })
    expect(await screen.findByTestId('start-meeting')).toHaveClass(
      'MuiButton-ghost',
      'MuiButton-colorSecondary'
    )
  })

  it('opens the former page of the shared rooms on their filter', async () => {
    const api = fakeWebinarApi({ rooms: [weekly, shared] })
    renderRoute('/shared', { api })
    await screen.findAllByTestId('room-row')
    expect(names()).toEqual([expect.stringContaining('Design review')])
  })

  it('sorts the rooms as chosen in its menu', async () => {
    const api = fakeWebinarApi({
      rooms: [
        aRoom({ name: 'Alpha', lastSession: '2026-12-01T10:00:00Z' }),
        aRoom({ name: 'Beta', lastSession: '2026-12-08T10:00:00Z' })
      ]
    })
    renderRoute('/', { api })
    await screen.findAllByTestId('room-row')
    expect(names()[0]).toContain('Beta')
    fireEvent.click(
      screen.getByRole('button', { name: 'Sort: Latest session first' })
    )
    fireEvent.click(
      await screen.findByRole('menuitemradio', { name: 'Name, A to Z' })
    )
    await waitFor(() => {
      expect(names()[0]).toContain('Alpha')
    })
  })

  it('sorts the rooms by their creation, and then says when each was created', async () => {
    const api = fakeWebinarApi({
      rooms: [
        aRoom({
          name: 'Alpha',
          createdAt: '2026-03-01T10:00:00Z',
          lastSession: '2026-12-08T10:00:00Z'
        }),
        aRoom({
          name: 'Beta',
          createdAt: '2026-09-01T10:00:00Z',
          lastSession: '2026-12-01T10:00:00Z'
        })
      ]
    })
    renderRoute('/', { api })
    await screen.findAllByTestId('room-row')
    expect(names()).toEqual([
      expect.stringMatching(/Alpha.*Last session/),
      expect.stringMatching(/Beta.*Last session/)
    ])
    fireEvent.click(
      screen.getByRole('button', { name: 'Sort: Latest session first' })
    )
    fireEvent.click(
      await screen.findByRole('menuitemradio', { name: 'Newest room first' })
    )
    await waitFor(() => {
      expect(names()).toEqual([
        expect.stringMatching(/Beta.*Created/),
        expect.stringMatching(/Alpha.*Created/)
      ])
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Sort: Newest room first' })
    )
    fireEvent.click(
      await screen.findByRole('menuitemradio', { name: 'Oldest room first' })
    )
    await waitFor(() => {
      expect(names()[0]).toContain('Alpha')
    })
  })

  it('opens the page of a room on a double click on its row, as Drive', async () => {
    const api = fakeWebinarApi({ rooms: [weekly] })
    renderRoute('/', { api })
    const row = await screen.findByTestId('room-row')
    // A click selects nothing and opens nothing
    fireEvent.click(within(row).getByText('Weekly'))
    expect(screen.queryByTestId('room-detail')).toBeNull()
    // Nor does a double click on its buttons
    fireEvent.doubleClick(
      within(row).getByRole('button', { name: 'More actions for Weekly' })
    )
    expect(screen.queryByTestId('room-detail')).toBeNull()
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: 'Escape'
    })

    fireEvent.doubleClick(within(row).getByText('Weekly'))
    expect(await screen.findByTestId('room-panel-general')).toBeInTheDocument()
    expect(screen.getByTestId('room-title')).toHaveTextContent('Weekly')
  })

  it('opens the settings of a room from its row menu', async () => {
    const api = fakeWebinarApi({ rooms: [weekly] })
    renderRoute('/', { api })
    const row = await screen.findByTestId('room-row')
    fireEvent.click(
      within(row).getByRole('button', { name: 'More actions for Weekly' })
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Settings' }))
    expect(await screen.findByTestId('room-settings')).toBeInTheDocument()
    expect(screen.getByTestId('room-title')).toHaveTextContent('Weekly')
  })

  it('offers the owner every action', async () => {
    const api = fakeWebinarApi({ rooms: [weekly] })
    renderRoute('/', { api })
    fireEvent.click(
      await screen.findByRole('button', { name: 'More actions for Weekly' })
    )
    const items = await screen.findAllByRole('menuitem')
    expect(items.map(item => item.textContent)).toEqual([
      'Start',
      'Copy link',
      'Overview',
      'Recordings',
      'Settings',
      'Share',
      'Rename',
      'Delete room'
    ])
  })

  it('offers a member of a shared room to start it, copy its link and open the tabs of its page', async () => {
    const api = fakeWebinarApi({ rooms: [shared] })
    renderRoute('/shared', { api })
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'More actions for Design review'
      })
    )
    const items = await screen.findAllByRole('menuitem')
    expect(items.map(item => item.textContent)).toEqual([
      'Start',
      'Copy link',
      'Overview',
      'Recordings'
    ])
  })

  it('says so when the room does not exist', async () => {
    renderRoute('/rooms/abc-def-ghi-zzz')
    expect(
      await screen.findByText('This page does not exist.')
    ).toBeInTheDocument()
  })

  it('creates a room, gives its link, then opens it', async () => {
    const api = fakeWebinarApi()
    renderRoute('/', { api })
    fireEvent.click(
      (await screen.findAllByRole('button', { name: 'Create' }))[0] ??
        document.body
    )
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Room name'), {
      target: { value: 'Retro' }
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }))
    const ready = await screen.findByRole('dialog', {
      name: 'Your room is ready'
    })
    expect(ready).toHaveTextContent(
      `/rooms/${api.data.rooms[0]?.friendlyId ?? ''}/join`
    )
    expect(
      within(ready).getByRole('button', { name: 'Join now' })
    ).toHaveFocus()
    fireEvent.click(within(ready).getByRole('button', { name: 'Done' }))
    await waitFor(() => {
      expect(screen.getByTestId('room-title')).toHaveTextContent('Retro')
    })
    expect(api.data.rooms.map(room => room.name)).toEqual(['Retro'])
  })
})
