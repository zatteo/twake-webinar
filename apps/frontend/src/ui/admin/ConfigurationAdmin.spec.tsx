import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { aConfiguration, aMe, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

/** The room configuration of the organization, opened by its admin */
async function openConfiguration() {
  const api = fakeWebinarApi({
    me: aMe({ isAdmin: true, role: 'admin' }),
    configuration: aConfiguration({
      record: 'false',
      muteOnStart: 'default_enabled',
      glRequireAuthentication: 'true'
    })
  })
  renderRoute('/admin/configuration', { api })
  const list = await screen.findByTestId('room-configuration')
  return { api, list }
}

// MUI ends the text of a select with a zero-width space
const textOf = (element: HTMLElement) => element.textContent.replaceAll('​', '')

describe('ConfigurationAdmin', () => {
  it('says for each room setting whether members may change it', async () => {
    const { list } = await openConfiguration()
    expect(within(list).getAllByRole('listitem').map(textOf)).toEqual([
      'Allow room to be recordedDisabled',
      'Mute users when they joinOptional, on by default',
      'Require moderator approval before joiningOptional',
      'Allow any user to start this meetingOptional',
      'All users join as moderatorsOptional',
      'Require users to be signed in before joiningAlways enabled',
      'Access code for viewersOptional',
      'Access code for moderatorsOptional'
    ])
  })

  it('sets one room setting, at once, leaving the others', async () => {
    const { api, list } = await openConfiguration()
    const setting = within(list).getByRole('combobox', {
      name: /Allow any user to start this meeting/
    })
    fireEvent.mouseDown(setting)
    const options = await screen.findAllByRole('option')
    expect(options.map(option => option.textContent)).toEqual([
      'Always enabled',
      'Disabled',
      'Optional',
      'Optional, on by default'
    ])
    fireEvent.click(screen.getByRole('option', { name: 'Disabled' }))
    await waitFor(() => {
      expect(textOf(setting)).toBe('Disabled')
    })
    expect(api.data.configuration).toEqual({
      record: 'false',
      muteOnStart: 'default_enabled',
      guestPolicy: 'optional',
      glAnyoneCanStart: 'false',
      glAnyoneJoinAsModerator: 'optional',
      glRequireAuthentication: 'true',
      glViewerAccessCode: 'optional',
      glModeratorAccessCode: 'optional'
    })
  })
})
