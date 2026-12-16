import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { fakeDrive } from '@/testing/fakeDrive'
import { fakeUser } from '@/testing/fakeSession'
import { aRecording, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderWithProviders } from '@/testing/renderWithProviders'
import { RecordingList } from '@/ui/recordings/RecordingList'

// The platform client would exchange the token with the Workplace at once
vi.mock('@linagora/twake-sdk', () => ({ createSdk: () => ({}) }))

const onWorkplace = fakeUser({
  workplaceFqdn: 'alice.workplace.test',
  idToken: 'id-token'
})

describe('RecordingList', () => {
  it('saves the mp4 of a recording to Drive and links to it', async () => {
    const recording = aRecording({ name: 'Weekly' })
    const api = fakeWebinarApi({ recordings: [recording] })
    const drive = fakeDrive()
    renderWithProviders(
      <RecordingList
        recordings={[recording]}
        editable={false}
        allowed={[]}
        saveToDrive
      />,
      { api, user: onWorkplace, connectDrive: () => drive }
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'More actions for Weekly' })
    )
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Save to Drive' })
    )
    expect(
      await screen.findByRole('link', { name: 'See in Drive' })
    ).toHaveAttribute('href', 'https://drive.workplace.test/#/file/file-1')
    const [file, container, frameTitle] = drive.saveUrl.mock.calls[0] ?? []
    expect(file?.url).toBe(recording.formats[1]?.url)
    expect(file?.name).toMatch(/^Weekly \d{4}-\d\d-\d\d \d\d\.\d\d\.mp4$/)
    expect(container).toBe(screen.getByTestId('drive-frames'))
    expect(frameTitle).toBe('Twake Drive')
  })

  it('names its playbacks by what they show, on hover and in the menu', async () => {
    const recording = aRecording({
      name: 'Weekly',
      formats: [
        { type: 'presentation', url: 'https://bbb.test/presentation' },
        { type: 'video', url: 'https://bbb.test/video' },
        { type: 'podcast', url: 'https://bbb.test/podcast' }
      ]
    })
    renderWithProviders(
      <RecordingList recordings={[recording]} editable={false} allowed={[]} />
    )
    // Shown on hover only: hidden from the accessibility tree until then
    await screen.findByTestId('recording-row')
    expect(screen.queryByRole('link')).toBe(null)
    const link = (name: string) => screen.getByLabelText(name)
    expect(link('View the presentation')).toHaveAttribute(
      'href',
      'https://bbb.test/presentation'
    )
    expect(link('Watch the video')).toHaveAttribute(
      'href',
      'https://bbb.test/video'
    )
    expect(link('Open podcast')).toHaveAttribute(
      'href',
      'https://bbb.test/podcast'
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'More actions for Weekly' })
    )
    const items = await screen.findAllByRole('menuitem')
    expect(items.map(item => item.textContent)).toEqual([
      'View the presentation',
      'Watch the video',
      'Open podcast'
    ])
  })

  it('shows its playbacks as named buttons to the visitors of the public page', async () => {
    const recording = aRecording({
      name: 'Weekly',
      formats: [
        { type: 'presentation', url: 'https://bbb.test/presentation' },
        { type: 'video', url: 'https://bbb.test/video' }
      ]
    })
    renderWithProviders(
      <RecordingList
        recordings={[recording]}
        editable={false}
        allowed={[]}
        playbacks="buttons"
      />
    )
    expect(
      await screen.findByRole('link', { name: 'View the presentation' })
    ).toHaveAttribute('href', 'https://bbb.test/presentation')
    expect(
      screen.getByRole('link', { name: 'Watch the video' })
    ).toHaveAttribute('href', 'https://bbb.test/video')
    // Nothing else to do with the recording: no menu
    expect(
      screen.queryByRole('button', { name: 'More actions for Weekly' })
    ).toBe(null)
  })

  it('offers no Drive off the Workplace', async () => {
    const recording = aRecording({ name: 'Weekly' })
    renderWithProviders(
      <RecordingList
        recordings={[recording]}
        editable={false}
        allowed={[]}
        saveToDrive
      />,
      { connectDrive: () => fakeDrive() }
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'More actions for Weekly' })
    )
    await screen.findAllByRole('menuitem')
    expect(screen.queryByRole('menuitem', { name: 'Save to Drive' })).toBe(null)
  })

  it('renames a recording the person may edit', async () => {
    const recording = aRecording({ name: 'Weekly' })
    const api = fakeWebinarApi({ recordings: [recording] })
    renderWithProviders(
      <RecordingList
        recordings={[recording]}
        editable
        allowed={['Published', 'Unpublished']}
      />,
      { api }
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'More actions for Weekly' })
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Rename' }))
    const name = await screen.findByLabelText('Name')
    fireEvent.change(name, { target: { value: 'Retro' } })
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }))
    await vi.waitFor(() => {
      expect(api.data.recordings[0]?.name).toBe('Retro')
    })
  })

  it('sorts the recordings by its headers, the latest first', async () => {
    const recordings = [
      aRecording({ name: 'Alpha', recordedAt: '2026-12-01T10:00:00Z' }),
      aRecording({ name: 'Beta', recordedAt: '2026-12-08T10:00:00Z' })
    ]
    renderWithProviders(
      <RecordingList recordings={recordings} editable={false} allowed={[]} />
    )
    const first = () => screen.getAllByTestId('recording-row')[0]?.textContent
    await screen.findAllByTestId('recording-row')
    expect(first()).toContain('Beta')
    fireEvent.click(screen.getByRole('button', { name: 'Name' }))
    expect(first()).toContain('Alpha')
  })

  it('puts the playbacks after the name, then the columns, then the menu', async () => {
    const recording = aRecording({ name: 'Weekly', visibility: 'Published' })
    renderWithProviders(
      <RecordingList recordings={[recording]} editable allowed={[]} />
    )
    const row = await screen.findByTestId('recording-row')
    const [name, playbacks, date, length, visibility, menu] =
      within(row).getAllByRole('cell')
    expect(name).toHaveTextContent('Weekly')
    expect(playbacks?.querySelector('a')).toBeInTheDocument()
    expect(date).toBeInTheDocument()
    expect(length).toHaveTextContent('min')
    expect(visibility).toHaveTextContent('Published')
    expect(menu?.querySelector('button')).toHaveAccessibleName(
      'More actions for Weekly'
    )
  })

  it('copies the link of a recording anyone may watch, of no other', async () => {
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    })
    const open = aRecording({ name: 'Weekly', visibility: 'Published' })
    const closed = aRecording({ name: 'Retro', visibility: 'Unpublished' })
    renderWithProviders(
      <RecordingList recordings={[open, closed]} editable allowed={[]} />
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'More actions for Weekly' })
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Copy link' }))
    expect(writeText).toHaveBeenCalledWith(open.formats[1]?.url)
    fireEvent.click(
      screen.getByRole('button', {
        name: 'More actions for Retro',
        hidden: true
      })
    )
    await screen.findByRole('menuitem', { name: 'Change visibility' })
    expect(screen.queryByRole('menuitem', { name: 'Copy link' })).toBeNull()
  })

  it('changes who may watch a recording from its menu', async () => {
    const recording = aRecording({ name: 'Weekly', visibility: 'Published' })
    const api = fakeWebinarApi({ recordings: [recording] })
    renderWithProviders(
      <RecordingList
        recordings={[recording]}
        editable
        allowed={['Published', 'Public']}
      />,
      { api }
    )
    expect(await screen.findByTestId('recording-visibility')).toHaveTextContent(
      'Published'
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'More actions for Weekly' })
    )
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Change visibility' })
    )
    const dialog = await screen.findByRole('dialog', { name: 'Visibility' })
    // Not allowed by the organization: not offered
    expect(within(dialog).queryByLabelText('Protected')).toBe(null)
    fireEvent.click(within(dialog).getByLabelText('Public'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => {
      expect(api.data.recordings[0]?.visibility).toBe('Public')
    })
  })
})
