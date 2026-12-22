import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import {
  aConfiguration,
  aMe,
  aRoom,
  fakeWebinarApi
} from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'
import { setWindowWidth, WIDTHS } from '@/testing/viewport'

// pdf.js needs a canvas and a worker, which jsdom has not: each PDF has
// three pages, which draw nothing.
vi.mock('@/ds/PdfPage/pdf', () => ({
  openPdf: () =>
    Promise.resolve({
      numPages: 3,
      loadingTask: { destroy: () => Promise.resolve() },
      getPage: () => new Promise(() => undefined)
    })
}))

const weekly = aRoom({ name: 'Weekly' })
const shared = aRoom({
  name: 'Design review',
  access: 'shared',
  owner: { userId: 'bob', email: 'bob@example.com', name: 'Bob Smith' }
})

describe('RoomScreen', () => {
  it('opens on its details: its link, its presentation and its people', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    expect(await screen.findByTestId('room-panel-general')).toBeInTheDocument()
    expect(screen.getByTestId('room-title')).toHaveTextContent('Weekly')
    expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
      'Details',
      'Recordings',
      'Settings'
    ])
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Details')
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map(heading => heading.textContent)
    ).toEqual(['Presentation', 'People'])
    expect(screen.getByTestId('room-link')).toHaveTextContent(
      `/rooms/${weekly.friendlyId}/join`
    )
    // Whatever the tab, the meeting starts from the top of the page
    expect(screen.getByTestId('room-start')).toHaveTextContent('Start')
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeEnabled()
    await waitFor(() => {
      expect(document.title).toBe('Weekly - Twake Webinar')
    })
  })

  it('draws its secondary buttons in grey, in its dialogs too', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    await screen.findByTestId('room-panel-general')
    for (const name of ['Share', 'Start', 'Copy link', 'Upload', 'Manage']) {
      expect(screen.getByRole('button', { name })).toHaveClass(
        'MuiButton-ghost',
        'MuiButton-colorSecondary'
      )
    }
    fireEvent.click(screen.getByTestId('room-page-menu'))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveClass(
      'MuiButton-ghost',
      'MuiButton-colorSecondary'
    )
    // Not the one the dialog is for
    expect(dialog.getByRole('button', { name: 'Rename' })).toHaveClass(
      'MuiButton-contained'
    )
  })

  // Opens a menu then a confirmation: slow when the whole suite runs
  it('deletes the room from the menu of its page', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    fireEvent.click(
      await screen.findByRole('button', { name: 'More actions for Weekly' })
    )
    const items = await screen.findAllByRole('menuitem')
    // Its settings are a tab of the page
    expect(items.map(item => item.textContent)).toEqual([
      'Rename',
      'Delete room'
    ])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete room' }))
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Delete'
      })
    )
    // The room is gone: back to the list
    expect(
      await screen.findByText('Create your first room')
    ).toBeInTheDocument()
  }, 10_000)

  it('shares the room from the menu of its page on a phone', async () => {
    setWindowWidth(WIDTHS.phone)
    renderRoute(`/rooms/${weekly.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    const menu = await screen.findByTestId('room-page-menu')
    // The session is the one action left on the page
    expect(screen.queryByTestId('room-start')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Share' })).toBe(null)
    fireEvent.click(menu)
    // The menu of a phone is a sheet of plain items
    fireEvent.click(await screen.findByText('Share'))
    expect(
      await screen.findByRole('dialog', { name: 'Share "Weekly"' })
    ).toBeInTheDocument()
  })

  it('says a session is in progress, in the settings too', async () => {
    const live = aRoom({ name: 'Live', online: true, participants: 3 })
    renderRoute(`/rooms/${live.friendlyId}/settings`, {
      api: fakeWebinarApi({ rooms: [live] })
    })
    expect(await screen.findByTestId('room-online')).toHaveTextContent(
      'In progress'
    )
    expect(screen.getByTestId('room-detail')).toHaveTextContent(
      '3 participants'
    )
    // And the meeting is joined, not started
    expect(screen.getByTestId('room-start')).toHaveTextContent('Join')
  })

  it('says nothing of a meeting when none is in progress', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    expect(await screen.findByTestId('room-panel-general')).toBeInTheDocument()
    expect(screen.queryByTestId('room-online')).toBeNull()
  })

  it('renames the room from the menu of its page', async () => {
    const api = fakeWebinarApi({ rooms: [weekly] })
    renderRoute(`/rooms/${weekly.friendlyId}`, { api })
    fireEvent.click(await screen.findByTestId('room-page-menu'))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }))
    const field = within(await screen.findByRole('dialog')).getByLabelText(
      'Room name'
    )
    fireEvent.change(field, { target: { value: 'Monday' } })
    fireEvent.submit(field)
    await waitFor(() => {
      expect(screen.getByTestId('room-title')).toHaveTextContent('Monday')
    })
  })

  it('groups the settings in a tab of the room, as its details and its recordings', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}/settings`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    expect(await screen.findByTestId('room-settings')).toBeInTheDocument()
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Settings')
    expect(screen.getByRole('tabpanel')).toContainElement(
      screen.getByTestId('room-settings')
    )
    expect(screen.getByRole('tab', { name: 'Settings' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map(heading => heading.textContent)
    ).toEqual(['Access', 'During the session', 'Recording'])
    expect(
      screen.getByRole('switch', { name: 'Mute people when they join' })
    ).toHaveAccessibleDescription(
      'Microphones are off when participants arrive.'
    )
    // The page keeps the name of the room, its link and its way back
    expect(screen.getByTestId('room-title')).toHaveTextContent('Weekly')
    expect(screen.queryByTestId('room-link')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Back to Rooms' })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Details' }))
    expect(await screen.findByTestId('room-panel-general')).toBeInTheDocument()
  })

  it('gives, changes and removes an access code', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}/settings`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    const code = await screen.findByTestId('setting-glViewerAccessCode')
    fireEvent.click(within(code).getByRole('button', { name: 'Add code' }))
    expect(
      await within(code).findByTestId('code-glViewerAccessCode')
    ).toBeInTheDocument()
    expect(within(code).getByRole('button', { name: 'New code' })).toBeEnabled()
    fireEvent.click(
      within(code).getByRole('button', { name: 'Remove the code' })
    )
    expect(
      await within(code).findByRole('button', { name: 'Add code' })
    ).toBeInTheDocument()
  })

  it('shows what the organization sets, on or off, without letting it change', async () => {
    const room = aRoom({
      settings: { ...weekly.settings, muteOnStart: 'true' }
    })
    renderRoute(`/rooms/${room.friendlyId}/settings`, {
      api: fakeWebinarApi({
        rooms: [room],
        me: aMe({
          configuration: aConfiguration({
            muteOnStart: 'true',
            record: 'false',
            glViewerAccessCode: 'false'
          })
        })
      })
    })
    const forcedOn = await screen.findByTestId('setting-muteOnStart')
    expect(within(forcedOn).getByRole('switch')).toBeChecked()
    expect(within(forcedOn).getByRole('switch')).toBeDisabled()
    expect(forcedOn).toHaveTextContent('Set by your organization.')
    const forcedOff = screen.getByTestId('setting-record')
    expect(within(forcedOff).getByRole('switch')).not.toBeChecked()
    expect(within(forcedOff).getByRole('switch')).toBeDisabled()
    expect(forcedOff).toHaveTextContent('Set by your organization.')
    const code = screen.getByTestId('setting-glViewerAccessCode')
    expect(
      within(code).getByRole('button', { name: 'Add code' })
    ).toBeDisabled()
    expect(code).toHaveTextContent('Set by your organization.')
    // The others stay with the owner
    const free = screen.getByTestId('setting-glModeratorAccessCode')
    expect(within(free).getByRole('button', { name: 'Add code' })).toBeEnabled()
    expect(free).not.toHaveTextContent('Set by your organization.')
  })

  it('shows recording off when the organization does not let its members record', async () => {
    const me = aMe()
    const room = aRoom({ settings: { ...weekly.settings, record: 'true' } })
    renderRoute(`/rooms/${room.friendlyId}/settings`, {
      api: fakeWebinarApi({
        rooms: [room],
        me: { ...me, limits: { ...me.limits, canRecord: false } }
      })
    })
    const record = await screen.findByTestId('setting-record')
    expect(within(record).getByRole('switch')).not.toBeChecked()
    expect(within(record).getByRole('switch')).toBeDisabled()
    expect(record).toHaveTextContent('Set by your organization.')
  })

  it('hides recording from a person outside any organization who may not record', async () => {
    const me = aMe({ organizationId: null })
    renderRoute(`/rooms/${weekly.friendlyId}/settings`, {
      api: fakeWebinarApi({
        rooms: [weekly],
        me: { ...me, limits: { ...me.limits, canRecord: false } }
      })
    })
    expect(await screen.findByTestId('setting-muteOnStart')).toBeInTheDocument()
    expect(screen.queryByTestId('setting-record')).not.toBeInTheDocument()
  })

  it('lists who has access to the room, and manages them', async () => {
    const room = aRoom({
      name: 'Weekly',
      members: [{ userId: 'bob', email: 'bob@example.com', name: 'Bob Smith' }],
      invites: ['erin@example.com']
    })
    renderRoute(`/rooms/${room.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [room] })
    })
    const people = within(await screen.findByTestId('room-people'))
    await waitFor(() => {
      expect(
        people.getAllByRole('listitem').map(item => item.textContent)
      ).toEqual([
        'AMAlice Martin (you)Owner',
        'BSBob Smithbob@example.com',
        'EEerin@example.comGets access at their first sign-in'
      ])
    })
    expect(
      screen.getByText('3 people have access to this room')
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Manage' }))
    expect(
      await screen.findByRole('dialog', { name: 'Share "Weekly"' })
    ).toBeInTheDocument()
  })

  it('moves between tabs by their links', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    fireEvent.click(await screen.findByRole('tab', { name: 'Recordings' }))
    expect(
      await screen.findByTestId('room-panel-recordings')
    ).toBeInTheDocument()
  })

  it('opens an unknown view on the details', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}/nothing`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    expect(await screen.findByTestId('room-panel-general')).toBeInTheDocument()
  })

  it('goes back to the list', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Back to Rooms' })
    )
    expect(await screen.findAllByTestId('room-row')).toHaveLength(1)
  })

  it('gives a member of a shared room its details and its recordings', async () => {
    renderRoute(`/rooms/${shared.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [shared] })
    })
    expect(
      await screen.findByRole('heading', { name: 'Presentation', level: 2 })
    ).toBeInTheDocument()
    expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual([
      'Details',
      'Recordings'
    ])
    expect(screen.queryByTestId('room-page-menu')).toBeNull()
    expect(screen.queryByTestId('room-people')).toBeNull()
  })

  it('opens the details of a shared room for a member who asks for its settings', async () => {
    renderRoute(`/shared/${shared.friendlyId}/settings`, {
      api: fakeWebinarApi({ rooms: [shared] })
    })
    expect(await screen.findByTestId('room-panel-general')).toBeInTheDocument()
    expect(screen.queryByTestId('room-settings')).toBe(null)
  })

  it('shows a setting switched at once, the others still in use', async () => {
    const api = fakeWebinarApi({ rooms: [weekly] })
    const saved = Promise.withResolvers<null>()
    renderRoute(`/rooms/${weekly.friendlyId}/settings`, {
      api: {
        ...api,
        changeSetting: (...args) =>
          saved.promise.then(() => api.changeSetting(...args))
      }
    })
    const mute = await screen.findByRole('switch', {
      name: 'Mute people when they join'
    })
    fireEvent.click(mute)
    await waitFor(() => {
      expect(mute).toBeChecked()
    })
    expect(
      screen.getByRole('switch', { name: 'Allow recording' })
    ).toBeEnabled()
    saved.resolve(null)
    await waitFor(async () => {
      const room = await api.room(weekly.friendlyId)
      expect(room.settings.muteOnStart).toBe('true')
    })
    expect(mute).toBeChecked()
  })

  it('offers to upload a presentation, another one once the room has one', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    expect(await screen.findByText('Upload')).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('presentation-input'), {
      target: {
        files: [new File(['%PDF'], 'slides.pdf', { type: 'application/pdf' })]
      }
    })
    expect(await screen.findByTestId('presentation-name')).toHaveTextContent(
      'slides.pdf'
    )
    // Replaced from its card, under the same button
    expect(screen.getAllByText('Upload')).toHaveLength(1)

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove the presentation' })
    )
    expect(await screen.findByTestId('presentation-input')).toBeInTheDocument()
  })

  it('shows the presentation as a card, and its pages full screen', async () => {
    const room = aRoom({
      presentation: {
        filename: 'slides.pdf',
        bytes: 2_400_000,
        uploadedAt: '2020-03-04T10:00:00Z'
      }
    })
    renderRoute(`/rooms/${room.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [room] })
    })
    const thumbnail = await screen.findByRole('button', {
      name: 'Preview slides.pdf'
    })
    expect(await within(thumbnail).findByText('3 pages')).toBeInTheDocument()
    expect(screen.getByText(/^2\.4 MB · Added /)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    const viewer = await screen.findByRole('dialog', { name: 'slides.pdf' })
    expect(await within(viewer).findByText('1 / 3')).toBeInTheDocument()
    // No page before the first one
    expect(
      within(viewer).queryByRole('button', { name: 'Previous page' })
    ).toBeNull()
    fireEvent.click(within(viewer).getByRole('button', { name: 'Next page' }))
    expect(within(viewer).getByText('2 / 3')).toBeInTheDocument()
    fireEvent.keyDown(within(viewer).getByText('2 / 3'), { key: 'End' })
    expect(within(viewer).getByText('3 / 3')).toBeInTheDocument()
    expect(
      within(viewer).getByRole('link', { name: 'Download' })
    ).toHaveAttribute('download', 'slides.pdf')

    fireEvent.click(within(viewer).getByRole('button', { name: 'Close' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })

  it('only offers to download a format the browser cannot show', async () => {
    const room = aRoom({
      presentation: {
        filename: 'deck.pptx',
        bytes: 80_000,
        uploadedAt: '2020-03-04T10:00:00Z'
      }
    })
    renderRoute(`/rooms/${room.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [room] })
    })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Preview deck.pptx' })
    )
    const viewer = await screen.findByRole('dialog', { name: 'deck.pptx' })
    expect(
      await within(viewer).findByText(/This format can't be shown here/)
    ).toBeInTheDocument()
    // The link comes once the file is read
    expect(
      (await within(viewer).findAllByRole('link', { name: 'Download' }))[0]
    ).toHaveAttribute('download', 'deck.pptx')
  })

  it('replaces the presentation without removing it first', async () => {
    renderRoute(`/rooms/${weekly.friendlyId}`, {
      api: fakeWebinarApi({ rooms: [weekly] })
    })
    const upload = async (name: string) => {
      fireEvent.change(await screen.findByTestId('presentation-input'), {
        target: {
          files: [new File(['%PDF'], name, { type: 'application/pdf' })]
        }
      })
      await waitFor(() => {
        expect(screen.getByTestId('presentation-name')).toHaveTextContent(name)
      })
    }
    await upload('first.pdf')
    expect(screen.getByRole('button', { name: /Upload/ })).toBeInTheDocument()
    await upload('second.pdf')
  })
})
