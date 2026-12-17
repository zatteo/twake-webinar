import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { aRecording, aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'
import { setWindowWidth, WIDTHS } from '@/testing/viewport'

const weekly = aRoom({ name: 'Weekly' })
const api = () =>
  fakeWebinarApi({
    rooms: [weekly],
    recordings: [
      aRecording({
        name: 'Kickoff',
        room: { friendlyId: weekly.friendlyId, name: weekly.name }
      })
    ]
  })

const openMenu = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Open the menu' }))
  return within(await screen.findByLabelText('Webinar navigation'))
}

const expectMenuClosed = () =>
  waitFor(() => {
    expect(screen.queryByLabelText('Webinar navigation')).toBe(null)
  })

describe('NavMenu', () => {
  it('is a sidebar on a desktop, with no button to open it', async () => {
    renderRoute('/', { api: api() })
    const sidebar = await screen.findByLabelText('Webinar navigation')
    expect(within(sidebar).getAllByRole('link')).toHaveLength(2)
    await screen.findByRole('heading', { name: 'Rooms', level: 1 })
    expect(screen.queryByRole('button', { name: 'Open the menu' })).toBe(null)
  })

  describe.each(['phone', 'tablet'] as const)('on a %s', device => {
    beforeEach(() => {
      setWindowWidth(WIDTHS[device])
    })

    it('opens from the title of a list, and closes on the view it leads to', async () => {
      renderRoute('/', { api: api() })
      await screen.findByRole('heading', { name: 'Rooms', level: 1 })
      expect(screen.queryByLabelText('Webinar navigation')).toBe(null)
      const menu = await openMenu()
      expect(menu.getByRole('link', { name: 'Rooms' })).toHaveAttribute(
        'aria-current',
        'page'
      )
      fireEvent.click(menu.getByRole('link', { name: 'Recordings' }))
      await expectMenuClosed()
      expect(
        screen.getByRole('heading', { name: 'Recordings', level: 1 })
      ).toBeInTheDocument()
      expect(
        screen.getByRole('button', { name: 'Open the menu' })
      ).toBeInTheDocument()
    })

    it('gives way to the creation of a room, ready to type its name', async () => {
      renderRoute('/', { api: api() })
      const menu = await openMenu()
      fireEvent.click(menu.getByRole('button', { name: 'Create' }))
      await expectMenuClosed()
      await waitFor(() => {
        expect(screen.getByLabelText('Room name')).toHaveFocus()
      })
    })
  })

  it('leaves the search to the bar on a tablet', async () => {
    setWindowWidth(WIDTHS.tablet)
    renderRoute('/', { api: api() })
    const menu = await openMenu()
    expect(
      menu.queryByRole('button', { name: 'Search rooms and recordings' })
    ).toBe(null)
  })

  it('gives way to the search on a phone', async () => {
    setWindowWidth(WIDTHS.phone)
    renderRoute('/', { api: api() })
    const menu = await openMenu()
    fireEvent.click(
      menu.getByRole('button', { name: 'Search rooms and recordings' })
    )
    await expectMenuClosed()
    await waitFor(() => {
      expect(screen.getByRole('textbox')).toHaveFocus()
    })
  })
})
