import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ApiError } from '@/application/api'
import { aMe, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

const asAdmin = () =>
  fakeWebinarApi({ me: aMe({ isAdmin: true, role: 'admin' }) })

const title = () => screen.findByRole('heading', { level: 1 })

/** The entries of the sidebar, in order */
const entries = () =>
  screen
    .getAllByRole('navigation')
    .flatMap(navigation => within(navigation).queryAllByRole('link'))
    .map(link => link.textContent)

describe('AdminScreen', () => {
  it('opens on the rooms of the organization', async () => {
    renderRoute('/admin', { api: asAdmin() })
    expect(await title()).toHaveTextContent('Rooms')
    await waitFor(() => {
      expect(document.title).toBe('Rooms - Administration - Twake Webinar')
    })
  })

  it('opens an unknown section on the rooms', async () => {
    renderRoute('/admin/billing', { api: asAdmin() })
    expect(await title()).toHaveTextContent('Rooms')
  })

  it('moves between its sections from the sidebar', async () => {
    renderRoute('/admin/settings', { api: asAdmin() })
    expect(await title()).toHaveTextContent('Site settings')
    // The entry of the administration, then its four sections
    expect(entries()).toEqual([
      'Rooms',
      'Recordings',
      'Administration',
      'Rooms',
      'Recordings',
      'Site settings',
      'Room configuration'
    ])
    fireEvent.click(screen.getByRole('link', { name: 'Room configuration' }))
    expect(await title()).toHaveTextContent('Room configuration')
    expect(
      screen.getByRole('link', { name: 'Room configuration' })
    ).toHaveAttribute('aria-current', 'page')
  })

  it('sends a member back to their rooms, with no way in', async () => {
    renderRoute('/admin/settings', { api: fakeWebinarApi() })
    expect(await title()).toHaveTextContent('Rooms')
    expect(screen.queryByText('Site settings')).toBe(null)
    expect(screen.queryByRole('button', { name: 'Save' })).toBe(null)
    expect(entries()).toEqual(['Rooms', 'Recordings'])
  })
  it.each([
    { section: 'rooms', read: 'adminRooms' },
    { section: 'recordings', read: 'adminRecordings' },
    { section: 'settings', read: 'organizationSettings' },
    { section: 'configuration', read: 'roomConfiguration' }
  ] as const)(
    'says so when the $section could not be read',
    async ({ section, read }) => {
      const api = asAdmin()
      api[read] = (): Promise<never> =>
        Promise.reject(new ApiError(500, 'server_error'))
      renderRoute(`/admin/${section}`, { api })
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Something went wrong. Try again.'
      )
      expect(screen.queryByRole('progressbar')).toBe(null)
    }
  )
})
