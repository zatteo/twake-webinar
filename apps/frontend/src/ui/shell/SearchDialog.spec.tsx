import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { aRecording, aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'
import { setWindowWidth, WIDTHS } from '@/testing/viewport'

const weekly = aRoom({ name: 'Weekly' })
const label = 'Search rooms and recordings'

const openSearch = async () => {
  fireEvent.click(await screen.findByRole('button', { name: label }))
  return within(await screen.findByRole('dialog', { name: label }))
}

const type = (value: string) => {
  fireEvent.change(screen.getByRole('textbox', { name: label }), {
    target: { value }
  })
}

const expectClosed = () =>
  waitFor(() => {
    expect(screen.queryByRole('dialog')).toBe(null)
  })

describe('SearchDialog', () => {
  beforeEach(() => {
    setWindowWidth(WIDTHS.phone)
  })

  it('takes the whole screen of a phone, ready to type in', async () => {
    renderRoute('/', { api: fakeWebinarApi({ rooms: [weekly] }) })
    await screen.findByRole('heading', { name: 'Rooms', level: 1 })
    // The bar has no field, only the button
    expect(screen.queryByLabelText(label, { selector: 'input' })).toBe(null)
    const dialog = await openSearch()
    await waitFor(() => {
      expect(dialog.getByRole('textbox', { name: label })).toHaveFocus()
    })
  })

  it('returns to the view it was opened from', async () => {
    renderRoute('/recordings', { api: fakeWebinarApi({ rooms: [weekly] }) })
    const dialog = await openSearch()
    fireEvent.click(dialog.getByRole('button', { name: 'Back' }))
    await expectClosed()
    expect(
      screen.getByRole('heading', { name: 'Recordings', level: 1 })
    ).toBeInTheDocument()
  })

  it('shows nothing before a search, nor once it is cleared', async () => {
    renderRoute('/', { api: fakeWebinarApi({ rooms: [weekly] }) })
    const dialog = await openSearch()
    expect(dialog.queryByTestId('search-result')).toBe(null)
    type('week')
    expect(await dialog.findByTestId('search-result')).toBeInTheDocument()
    type('')
    expect(dialog.queryByTestId('search-result')).toBe(null)
    expect(dialog.getByRole('status')).toBeEmptyDOMElement()
  })

  it('shows every result in the page, not in a list over it', async () => {
    const rooms = Array.from({ length: 7 }, (_, index) =>
      aRoom({ name: `Planning ${String(index + 1)}` })
    )
    const film = aRecording({
      name: 'Plan of the year',
      room: { friendlyId: weekly.friendlyId, name: weekly.name }
    })
    renderRoute('/', {
      api: fakeWebinarApi({ rooms: [...rooms, weekly], recordings: [film] })
    })
    const dialog = await openSearch()
    type('plan')
    const found = await dialog.findByRole('list', { name: 'Rooms' })
    expect(within(found).getAllByTestId('search-result')).toHaveLength(7)
    expect(
      within(
        await dialog.findByRole('list', { name: 'Recordings' })
      ).getByTestId('search-result')
    ).toHaveTextContent(/Plan of the year.*Weekly/)
    expect(screen.queryByRole('listbox')).toBe(null)
  })

  it('finds a recording the latest ones do not hold', async () => {
    const old = aRecording({ name: 'Kickoff' })
    const api = fakeWebinarApi({ rooms: [weekly], recordings: [old] })
    const { myRecordings } = api
    // The backend gives the latest ones only, unless it searches
    api.myRecordings = query =>
      query === '' ? Promise.resolve([]) : myRecordings(query)
    renderRoute('/', { api })
    const dialog = await openSearch()
    type('kick')
    expect(await dialog.findByTestId('search-result')).toHaveTextContent(
      'Kickoff'
    )
  })

  it('says so when nothing matches', async () => {
    renderRoute('/', { api: fakeWebinarApi({ rooms: [weekly] }) })
    const dialog = await openSearch()
    type('nothing like it')
    await waitFor(() => {
      expect(dialog.getByRole('status')).toHaveTextContent(
        'No room or recording matches your search.'
      )
    })
  })

  it('puts the keyboard away on its search key', async () => {
    renderRoute('/', { api: fakeWebinarApi({ rooms: [weekly] }) })
    const dialog = await openSearch()
    const field = dialog.getByRole('textbox', { name: label })
    await waitFor(() => {
      expect(field).toHaveFocus()
    })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(field).not.toHaveFocus()
  })

  it('closes on the page of the room picked', async () => {
    renderRoute('/', { api: fakeWebinarApi({ rooms: [weekly] }) })
    const dialog = await openSearch()
    type('week')
    fireEvent.click(await dialog.findByTestId('search-result'))
    await expectClosed()
    expect(
      screen.getByRole('heading', { name: 'Weekly', level: 1 })
    ).toBeInTheDocument()
  })
})
