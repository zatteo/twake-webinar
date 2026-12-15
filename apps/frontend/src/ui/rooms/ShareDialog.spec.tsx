import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ApiError } from '@/application/api'
import type { Person, RoomDetails } from '@/domain/room'
import {
  aRoom,
  fakeWebinarApi,
  type FakeWebinarApi
} from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

const bob: Person = {
  userId: 'bob',
  email: 'bob@example.com',
  name: 'Bob Smith'
}
const dan: Person = { userId: 'dan', email: 'dan@example.com', name: 'Dan Lee' }

/** A room of Alice shared with Bob, and with Erin who never signed in */
const sharedRoom = () =>
  aRoom({ name: 'Weekly', members: [bob], invites: ['erin@example.com'] })

/** Opens the sharing of the room from the menu of its page */
async function openShare(api: FakeWebinarApi, room: RoomDetails) {
  renderRoute(`/rooms/${room.friendlyId}`, { api })
  fireEvent.click(
    await screen.findByRole('button', { name: `More actions for ${room.name}` })
  )
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Share' }))
  return screen.findByRole('dialog', { name: `Share "${room.name}"` })
}

/** Who the dialog says has access, one text per person */
const access = () =>
  within(screen.getByTestId('members'))
    .getAllByRole('listitem')
    .map(item => item.textContent)

const send = () => screen.getByRole('button', { name: 'Send' })

describe('ShareDialog', () => {
  it('lists who has access: the owner, the members and the invited', async () => {
    const room = sharedRoom()
    await openShare(fakeWebinarApi({ rooms: [room] }), room)
    expect(access()).toEqual([
      'AMYoualice@example.comOwner',
      'BSBob Smithbob@example.com',
      'EEerin@example.comGets access at their first sign-in'
    ])
    // Nobody picked yet: nothing to send
    expect(send()).toBeDisabled()
  })

  it('shares with a colleague found by search, leaving out who has access', async () => {
    const room = sharedRoom()
    const api = fakeWebinarApi({ rooms: [room], people: [bob, dan] })
    const dialog = await openShare(api, room)
    fireEvent.change(
      within(dialog).getByRole('combobox', { name: 'Add people' }),
      { target: { value: 'example' } }
    )
    // Bob matches too, and has access already
    const options = await screen.findAllByRole('option')
    expect(options.map(option => option.textContent)).toEqual([
      'DLDan Leedan@example.com'
    ])
    fireEvent.click(screen.getByRole('option', { name: /Dan Lee/ }))
    await waitFor(() => {
      expect(send()).toBeEnabled()
    })
    fireEvent.click(send())
    await waitFor(() => {
      expect(access()).toContain('DLDan Leedan@example.com')
    })
    expect(api.data.rooms[0]?.members).toEqual([bob, dan])
    // The field is empty again for the next person
    expect(send()).toBeDisabled()
  })

  it('invites the addresses typed, and nothing that is not one', async () => {
    const room = aRoom({ name: 'Weekly' })
    const api = fakeWebinarApi({ rooms: [room] })
    const dialog = await openShare(api, room)
    const field = within(dialog).getByRole('combobox', { name: 'Add people' })
    fireEvent.change(field, {
      target: { value: 'zoe@example.org; yan@example.org, nobody' }
    })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => {
      expect(send()).toBeEnabled()
    })
    fireEvent.click(send())
    await waitFor(() => {
      expect(access()).toEqual([
        'AMYoualice@example.comOwner',
        'ZEzoe@example.orgGets access at their first sign-in',
        'YEyan@example.orgGets access at their first sign-in'
      ])
    })
    expect(api.data.rooms[0]?.invites).toEqual([
      'zoe@example.org',
      'yan@example.org'
    ])
  })

  it('takes the room back from a member, and an invitation back', async () => {
    const room = sharedRoom()
    const api = fakeWebinarApi({ rooms: [room] })
    const dialog = await openShare(api, room)
    // The owner stays: nothing removes them
    expect(
      within(dialog)
        .getAllByRole('button', { name: /^Remove / })
        .map(button => button.getAttribute('aria-label'))
    ).toEqual(['Remove Bob Smith', 'Remove erin@example.com'])

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Remove Bob Smith' })
    )
    await waitFor(() => {
      expect(access()).toEqual([
        'AMYoualice@example.comOwner',
        'EEerin@example.comGets access at their first sign-in'
      ])
    })
    expect(api.data.rooms[0]).toMatchObject({
      members: [],
      invites: ['erin@example.com']
    })

    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Remove erin@example.com' })
    )
    await waitFor(() => {
      expect(access()).toEqual(['AMYoualice@example.comOwner'])
    })
    expect(api.data.rooms[0]?.invites).toEqual([])
  })

  it('says so when the room could not be shared, and keeps who was picked', async () => {
    const room = aRoom({ name: 'Weekly' })
    const api = fakeWebinarApi({ rooms: [room], people: [dan] })
    api.shareRoom = () => Promise.reject(new ApiError(403, 'sharing_disabled'))
    const dialog = await openShare(api, room)
    fireEvent.change(
      within(dialog).getByRole('combobox', { name: 'Add people' }),
      { target: { value: 'dan' } }
    )
    fireEvent.click(await screen.findByRole('option', { name: /Dan Lee/ }))
    await waitFor(() => {
      expect(send()).toBeEnabled()
    })
    fireEvent.click(send())
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Something went wrong. Try again.'
    )
    expect(access()).toEqual(['AMYoualice@example.comOwner'])
    // Still picked, to send again
    expect(send()).toBeEnabled()
  })
})
