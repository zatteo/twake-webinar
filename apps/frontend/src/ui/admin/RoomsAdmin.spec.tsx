import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ApiError } from '@/application/api'
import { aMe, aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

/** The rooms of an organization, as its admin finds them */
function organization() {
  const rooms = [
    aRoom({ name: 'Weekly', online: true }),
    aRoom({
      name: 'Retro',
      lastSession: '2020-12-07T09:05:00.000Z',
      owner: { userId: 'bob', email: 'bob@example.com', name: null }
    }),
    aRoom({ name: 'Idle' })
  ]
  const api = fakeWebinarApi({
    me: aMe({ isAdmin: true, role: 'admin' }),
    rooms
  })
  return { api, rooms }
}

const rows = () =>
  screen.queryAllByTestId('admin-room-row').map(row => row.textContent)

describe('RoomsAdmin', () => {
  it('lists every room with its owner and when it last met', async () => {
    const { api, rooms } = organization()
    renderRoute('/admin/rooms', { api })
    await screen.findAllByTestId('admin-room-row')
    expect(rows()).toEqual([
      'WeeklyAlice MartinIn progress',
      // An owner without a name shows by their address
      'Retrobob@example.comDec 7, 2020',
      'IdleAlice MartinNo session yet'
    ])
    // The name of a room opens it, as its owner would
    expect(screen.getByRole('link', { name: 'Retro' })).toHaveAttribute(
      'href',
      `/rooms/${rooms[1]?.friendlyId ?? ''}`
    )
  })

  it('searches the rooms by name', async () => {
    const { api } = organization()
    renderRoute('/admin/rooms', { api })
    const search = await screen.findByLabelText('Search rooms')
    fireEvent.change(search, { target: { value: 'ret' } })
    await waitFor(() => {
      expect(rows()).toEqual(['Retrobob@example.comDec 7, 2020'])
    })
    fireEvent.change(search, { target: { value: 'budget' } })
    expect(
      await screen.findByText('No room matches your search.')
    ).toBeInTheDocument()
    expect(rows()).toEqual([])
  })

  it('deletes the room of a member, once confirmed', async () => {
    const { api } = organization()
    renderRoute('/admin/rooms', { api })
    fireEvent.click(
      await screen.findByRole('button', { name: 'More actions for Retro' })
    )
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Delete room' })
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent(
      'Delete "Retro" and its recordings? This cannot be undone.'
    )
    // Nothing is deleted before the admin confirms
    expect(api.data.rooms.map(room => room.name)).toEqual([
      'Weekly',
      'Retro',
      'Idle'
    ])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => {
      expect(rows()).toEqual([
        'WeeklyAlice MartinIn progress',
        'IdleAlice MartinNo session yet'
      ])
    })
    expect(api.data.rooms.map(room => room.name)).toEqual(['Weekly', 'Idle'])
  })

  it('says so when a room could not be deleted, and keeps it', async () => {
    const { api } = organization()
    api.deleteRoom = () => Promise.reject(new ApiError(500, 'server_error'))
    renderRoute('/admin/rooms', { api })
    fireEvent.click(
      await screen.findByRole('button', { name: 'More actions for Retro' })
    )
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Delete room' })
    )
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(
      await screen.findByText('Something went wrong. Try again.')
    ).toBeInTheDocument()
    expect(rows()).toHaveLength(3)
  })
})
