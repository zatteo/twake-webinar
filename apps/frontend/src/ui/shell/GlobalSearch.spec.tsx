import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { aRecording, aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

const weekly = aRoom({ name: 'Weekly' })
const planning = aRoom({ name: 'Planning poker' })
const shared = aRoom({
  name: 'Sprint planning',
  access: 'shared',
  owner: { userId: 'bob', email: 'bob@example.com', name: 'Bob Smith' }
})
const room = (each: typeof weekly) => ({
  friendlyId: each.friendlyId,
  name: each.name
})
const recordings = [
  aRecording({ name: 'Kickoff', room: room(weekly) }),
  aRecording({ name: 'Plan of the year', room: room(weekly) }),
  aRecording({ name: 'Plan of the sprint', room: room(shared) })
]
const data = { rooms: [weekly, planning, shared], recordings }

const search = async (text: string) => {
  const field = await screen.findByRole('combobox', {
    name: 'Search rooms and recordings'
  })
  fireEvent.change(field, { target: { value: text } })
  return field
}

const results = () =>
  screen.getAllByTestId('search-result').map(result => result.textContent)

describe('GlobalSearch', () => {
  it('fills the bar between its two ends, as the search of Twake Drive', async () => {
    renderRoute('/', { api: fakeWebinarApi(data) })
    const field = await screen.findByRole('combobox', {
      name: 'Search rooms and recordings'
    })
    const root = field.closest('.MuiAutocomplete-root')
    // 32px from what is on each side of it, and no width of its own
    expect(root).toHaveClass('u-flex-grow', 'u-mh-2')
    expect(root).not.toHaveClass('u-maw-6')
  })

  it('finds the rooms and the recordings from the bar, on every view', async () => {
    renderRoute('/recordings', { api: fakeWebinarApi(data) })
    await search('plan')
    await waitFor(() => {
      expect(screen.getAllByTestId('search-result')).toHaveLength(4)
    })
    expect(results()).toEqual([
      expect.stringContaining('Planning poker'),
      expect.stringContaining('Sprint planning'),
      expect.stringMatching(/Plan of the year.*Weekly/),
      expect.stringMatching(/Plan of the sprint.*Sprint planning/)
    ])
    const groups = within(screen.getByRole('listbox'))
    expect(groups.queryByText('Rooms')).toBeInTheDocument()
    expect(groups.queryByText('Recordings')).toBeInTheDocument()
  })

  it('keeps the recordings in sight when many rooms match: the first five of each', async () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      aRoom({ name: `Planning ${String(index + 1)}` })
    )
    const filmed = many.map(each =>
      aRecording({ name: `Plan ${each.name}`, room: room(each) })
    )
    renderRoute('/', {
      api: fakeWebinarApi({ rooms: many, recordings: filmed })
    })
    await search('plan')
    await waitFor(() => {
      expect(screen.getAllByTestId('search-result')).toHaveLength(10)
    })
    expect(results()[4]).toContain('Planning 5')
    expect(results()[5]).toContain('Plan Planning')
  })

  it('suggests nothing before a search', async () => {
    renderRoute('/', { api: fakeWebinarApi(data) })
    fireEvent.focus(
      await screen.findByRole('combobox', {
        name: 'Search rooms and recordings'
      })
    )
    expect(screen.queryByRole('listbox')).toBe(null)
  })

  it('opens the page of the room picked, and is ready for another search', async () => {
    renderRoute('/recordings', { api: fakeWebinarApi(data) })
    const field = await search('poker')
    fireEvent.click(await screen.findByTestId('search-result'))
    expect(
      await screen.findByRole('heading', { name: 'Planning poker', level: 1 })
    ).toBeInTheDocument()
    expect(field).toHaveValue('')
    expect(screen.queryByRole('listbox')).toBe(null)
  })

  it('opens the recordings of its room for the recording picked', async () => {
    renderRoute('/', { api: fakeWebinarApi(data) })
    await search('year')
    fireEvent.click(await screen.findByTestId('search-result'))
    expect(
      await screen.findByRole('heading', { name: 'Weekly', level: 1 })
    ).toBeInTheDocument()
    expect(screen.queryByTestId('room-panel-recordings')).toBeInTheDocument()
  })

  it('opens a recording of a room shared with the person at the address of that room', async () => {
    renderRoute('/', { api: fakeWebinarApi(data) })
    await search('of the sprint')
    fireEvent.click(await screen.findByTestId('search-result'))
    expect(
      await screen.findByRole('heading', { name: 'Sprint planning', level: 1 })
    ).toBeInTheDocument()
    expect(screen.queryByTestId('room-panel-recordings')).toBeInTheDocument()
  })

  it('says so when nothing matches', async () => {
    renderRoute('/', { api: fakeWebinarApi(data) })
    await search('nothing like it')
    expect(
      await screen.findByText('No room or recording matches your search.')
    ).toBeInTheDocument()
  })

  it('replaces the search of the list of rooms and of the list of recordings', async () => {
    const api = fakeWebinarApi(data)
    const { unmount } = renderRoute('/', { api })
    await screen.findAllByTestId('room-row')
    expect(screen.queryByLabelText('Search rooms')).toBe(null)
    unmount()
    renderRoute('/recordings', { api })
    await screen.findAllByTestId('recording-row')
    expect(screen.queryByLabelText('Search recordings')).toBe(null)
  })

  it('is not offered to a guest on a public page', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}/public_recordings`, {
      api: fakeWebinarApi(data),
      user: null
    })
    expect(await screen.findByTestId('twake-bar')).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).toBe(null)
  })
})
