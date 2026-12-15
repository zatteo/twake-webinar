import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { aMe, aRecording, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

// A member of this organization may only publish or unpublish
const admin = aMe({ isAdmin: true, role: 'admin' })

const names = () =>
  screen
    .queryAllByTestId('recording-row')
    .map(row => within(row).getAllByRole('cell')[0]?.textContent)

describe('RecordingsAdmin', () => {
  it('lists the recordings of every room, each with its room', async () => {
    const api = fakeWebinarApi({
      me: admin,
      recordings: [
        aRecording({ name: 'Kickoff' }),
        aRecording({
          name: 'Demo',
          room: { friendlyId: 'mno-pqr-stu-vwx', name: 'Sprint review' }
        })
      ]
    })
    renderRoute('/admin/recordings', { api })
    const rows = await screen.findAllByTestId('recording-row')
    expect(
      rows.map(row =>
        within(row)
          .getAllByRole('cell')
          .slice(0, 2)
          .map(cell => cell.textContent)
      )
    ).toEqual([
      ['Kickoff3 participants', 'Weekly'],
      ['Demo3 participants', 'Sprint review']
    ])
  })

  it('searches the recordings by name', async () => {
    const api = fakeWebinarApi({
      me: admin,
      recordings: [
        aRecording({ name: 'Kickoff' }),
        aRecording({ name: 'Demo' })
      ]
    })
    renderRoute('/admin/recordings', { api })
    const search = await screen.findByLabelText('Search recordings')
    fireEvent.change(search, { target: { value: 'dem' } })
    await waitFor(() => {
      expect(names()).toEqual(['Demo3 participants'])
    })
    fireEvent.change(search, { target: { value: 'budget' } })
    expect(
      await screen.findByText('No recording matches your search.')
    ).toBeInTheDocument()
  })

  it('says where recordings come from while the organization has none', async () => {
    renderRoute('/admin/recordings', { api: fakeWebinarApi({ me: admin }) })
    expect(await screen.findByText('No recording yet')).toBeInTheDocument()
    expect(
      screen.getByText(
        'Recordings of every room of your organization show here once BBB has processed them.'
      )
    ).toBeInTheDocument()
  })

  it('lets the admin give a recording a visibility members may not choose', async () => {
    const api = fakeWebinarApi({
      me: admin,
      recordings: [aRecording({ name: 'Kickoff' })]
    })
    renderRoute('/admin/recordings', { api })
    fireEvent.click(
      await screen.findByRole('button', { name: 'More actions for Kickoff' })
    )
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Change visibility' })
    )
    const dialog = await screen.findByRole('dialog', { name: 'Visibility' })
    fireEvent.click(within(dialog).getByLabelText('Protected'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(api.data.recordings[0]?.visibility).toBe('Protected')
    })
  })
})
