import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import type { OrganizationSettings } from '@/application/admin'
import { ApiError } from '@/application/api'
import { aMe, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

const held: OrganizationSettings = {
  shareRooms: true,
  presentationUpload: false,
  defaultVisibility: 'Unpublished',
  roomLimit: 5,
  canRecord: true,
  allowedVisibilities: ['Published', 'Unpublished']
}

/** The settings of the organization, opened by its admin */
async function openSettings(settings: OrganizationSettings = held) {
  const api = fakeWebinarApi({
    me: aMe({ isAdmin: true, role: 'admin' }),
    settings
  })
  renderRoute('/admin/settings', { api })
  await screen.findByRole('button', { name: 'Save' })
  return api
}

const feature = (name: string) => screen.getByRole('switch', { name })
const limit = () => screen.getByLabelText('Rooms per user (empty: no limit)')
const visibility = (name: string) => screen.getByRole('checkbox', { name })
const defaultVisibility = () =>
  screen.getByRole('combobox', { name: /Default recording visibility/ })
const save = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
}

describe('SettingsAdmin', () => {
  it('shows what the organization holds', async () => {
    await openSettings()
    expect(feature('Allow users to share rooms')).toBeChecked()
    expect(feature('Allow users to upload presentations')).not.toBeChecked()
    expect(feature('Allow recording')).toBeChecked()
    expect(limit()).toHaveValue(5)
    expect(
      screen
        .getAllByRole('checkbox')
        .filter(box => (box as HTMLInputElement).checked)
        .map(box => box.closest('label')?.textContent)
    ).toEqual(['Published', 'Unpublished'])
    expect(defaultVisibility()).toHaveTextContent('Unpublished')
  })

  it('saves what the admin changed, once they save', async () => {
    const api = await openSettings()
    const saved: OrganizationSettings[] = []
    api.saveOrganizationSettings = settings => {
      saved.push(settings)
      api.data.settings = settings
      return Promise.resolve()
    }
    fireEvent.click(feature('Allow users to share rooms'))
    fireEvent.change(limit(), { target: { value: '3' } })
    fireEvent.click(visibility('Public'))
    fireEvent.click(visibility('Published'))
    save()
    expect(await screen.findByText('Saved')).toBeInTheDocument()
    // One save, with every change: none reached the organization before
    expect(saved).toEqual([
      {
        shareRooms: false,
        presentationUpload: false,
        defaultVisibility: 'Unpublished',
        roomLimit: 3,
        canRecord: true,
        allowedVisibilities: ['Unpublished', 'Public']
      }
    ])
    expect(feature('Allow users to share rooms')).not.toBeChecked()
  })

  it('removes the limit of rooms when its field is emptied', async () => {
    const api = await openSettings()
    fireEvent.change(limit(), { target: { value: '' } })
    save()
    await waitFor(() => {
      expect(api.data.settings.roomLimit).toBeNull()
    })
  })

  it('offers as default only a visibility members may choose', async () => {
    const api = await openSettings()
    fireEvent.click(visibility('Protected'))
    fireEvent.mouseDown(defaultVisibility())
    const options = await screen.findAllByRole('option')
    expect(options.map(option => option.textContent)).toEqual([
      'Published',
      'Unpublished',
      'Protected'
    ])
    fireEvent.click(screen.getByRole('option', { name: 'Protected' }))
    save()
    await waitFor(() => {
      expect(api.data.settings.defaultVisibility).toBe('Protected')
    })
  })

  it('says so when the settings could not be saved, and keeps the changes', async () => {
    const api = await openSettings()
    api.saveOrganizationSettings = () =>
      Promise.reject(new ApiError(500, 'internal'))
    fireEvent.click(feature('Allow recording'))
    save()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong. Try again.'
    )
    expect(feature('Allow recording')).not.toBeChecked()
    expect(api.data.settings).toEqual(held)
  })
})
