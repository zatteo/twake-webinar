import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { aRecording, aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

const weekly = aRoom({ name: 'Weekly' })
const retro = aRoom({ name: 'Retro', recordingsProcessing: 1 })
const room = (each: typeof weekly) => ({
  friendlyId: each.friendlyId,
  name: each.name
})
const recordings = [
  aRecording({ name: 'Kickoff', room: room(weekly) }),
  aRecording({ name: 'Planning', room: room(weekly) }),
  aRecording({ name: 'Sprint 1', room: room(retro) })
]

const listed = () =>
  screen
    .getAllByTestId('recording-row')
    .map(row => row.textContent)
    .join()

describe('RecordingsScreen', () => {
  it('lists the recordings of every room, and searches them', async () => {
    const api = fakeWebinarApi({ rooms: [weekly, retro], recordings })
    renderRoute('/recordings', { api })
    await waitFor(() => {
      expect(screen.getAllByTestId('recording-row')).toHaveLength(3)
    })
    fireEvent.change(screen.getByLabelText('Search recordings'), {
      target: { value: 'plan' }
    })
    await waitFor(() => {
      expect(listed()).toBe(screen.getByTestId('recording-row').textContent)
    })
    expect(listed()).toContain('Planning')
  })

  it('lists the recordings of one room in its page', async () => {
    const api = fakeWebinarApi({ rooms: [weekly, retro], recordings })
    renderRoute(`/rooms/${weekly.friendlyId}/recordings`, { api })
    await waitFor(() => {
      expect(screen.getAllByTestId('recording-row')).toHaveLength(2)
    })
    expect(listed()).not.toContain('Sprint 1')
  })

  it('says what BBB still processes for the room', async () => {
    const api = fakeWebinarApi({ rooms: [weekly, retro], recordings: [] })
    renderRoute(`/rooms/${retro.friendlyId}/recordings`, { api })
    expect(
      await screen.findByText('1 recording processing')
    ).toBeInTheDocument()
    expect(screen.queryByText('No recording yet')).toBeNull()
  })
})
