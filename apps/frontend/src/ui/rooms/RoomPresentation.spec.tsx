import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { fakeDrive } from '@/testing/fakeDrive'
import { fakeUser } from '@/testing/fakeSession'
import { aRoom, fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderWithProviders } from '@/testing/renderWithProviders'
import { RoomPresentation } from '@/ui/rooms/RoomPresentation'

// The platform client would exchange the token with the Workplace at once
vi.mock('@linagora/twake-sdk', () => ({ createSdk: () => ({}) }))

// pdf.js needs a canvas and a worker, which jsdom has not
vi.mock('@/ds/PdfPage/pdf', () => ({
  openPdf: () =>
    Promise.resolve({
      numPages: 3,
      loadingTask: { destroy: () => Promise.resolve() },
      getPage: () => new Promise(() => undefined)
    })
}))

const onWorkplace = fakeUser({
  workplaceFqdn: 'alice.workplace.test',
  idToken: 'id-token'
})

const withPresentation = () =>
  aRoom({
    name: 'Weekly',
    presentation: {
      filename: 'old.pdf',
      bytes: 2_400_000,
      uploadedAt: '2020-03-04T10:00:00Z'
    }
  })

describe('RoomPresentation', () => {
  it('takes the presentation from Drive, as an upload', async () => {
    const room = aRoom({ name: 'Weekly' })
    const api = fakeWebinarApi({ rooms: [room] })
    const drive = fakeDrive()
    renderWithProviders(<RoomPresentation room={room} manage />, {
      api,
      user: onWorkplace,
      connectDrive: () => drive
    })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Choose from Drive' })
    )
    await waitFor(async () => {
      expect((await api.room(room.friendlyId)).presentation).toMatchObject({
        filename: 'slides.pdf'
      })
    })
    // One file, to take: Drive offers no sharing link
    const [options] = drive.picker.mock.calls[0] ?? []
    expect(options?.label).toBe('Use as presentation')
    expect(options?.accept).toContain('application/pdf')
  })

  it('keeps the presentation when the person cancels the picker', async () => {
    const room = aRoom({ name: 'Weekly' })
    const api = fakeWebinarApi({ rooms: [room] })
    const drive = fakeDrive({ picked: null })
    renderWithProviders(<RoomPresentation room={room} manage />, {
      api,
      user: onWorkplace,
      connectDrive: () => drive
    })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Choose from Drive' })
    )
    await waitFor(() => {
      expect(screen.queryByTestId('drive-picker')).toBe(null)
    })
    expect(drive.download).not.toHaveBeenCalled()
    expect((await api.room(room.friendlyId)).presentation).toBe(null)
  })

  it('says so when Drive ends without a file to download', async () => {
    const room = aRoom({ name: 'Weekly' })
    const api = fakeWebinarApi({ rooms: [room] })
    const drive = { ...fakeDrive(), readPicked: () => null }
    renderWithProviders(<RoomPresentation room={room} manage />, {
      api,
      user: onWorkplace,
      connectDrive: () => drive
    })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Choose from Drive' })
    )
    expect(
      await screen.findByText('The file could not be fetched from Drive.')
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.queryByTestId('drive-picker')).toBe(null)
    })
    expect(drive.download).not.toHaveBeenCalled()
    expect((await api.room(room.friendlyId)).presentation).toBe(null)
  })

  it('offers the same choice to replace the presentation the room has: the computer or Drive', async () => {
    const room = withPresentation()
    const api = fakeWebinarApi({ rooms: [room] })
    const drive = fakeDrive()
    renderWithProviders(<RoomPresentation room={room} manage />, {
      api,
      user: onWorkplace,
      connectDrive: () => drive
    })
    expect(await screen.findByTestId('presentation-name')).toHaveTextContent(
      'old.pdf'
    )
    // The buttons of a room without a presentation, under the same names
    expect(screen.queryByText('Upload')).toBeInTheDocument()
    expect(screen.queryByText('Replace')).toBe(null)
    fireEvent.click(
      await screen.findByRole('button', { name: 'Choose from Drive' })
    )
    await waitFor(async () => {
      expect((await api.room(room.friendlyId)).presentation).toMatchObject({
        filename: 'slides.pdf'
      })
    })
  })

  it('offers no Drive to a person who may not change the presentation', async () => {
    const room = withPresentation()
    const drive = fakeDrive()
    renderWithProviders(<RoomPresentation room={room} manage={false} />, {
      api: fakeWebinarApi({ rooms: [room] }),
      user: onWorkplace,
      connectDrive: () => drive
    })
    expect(await screen.findByTestId('presentation-name')).toBeInTheDocument()
    await waitFor(() => {
      expect(drive.findPickApp).toHaveBeenCalled()
    })
    expect(screen.queryByRole('button', { name: 'Choose from Drive' })).toBe(
      null
    )
    expect(screen.queryByText('Upload')).toBe(null)
  })

  it('offers no Drive off the Workplace', async () => {
    const room = aRoom({ name: 'Weekly' })
    renderWithProviders(<RoomPresentation room={room} manage />, {
      connectDrive: () => fakeDrive()
    })
    expect(await screen.findByText('Upload')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose from Drive' })).toBe(
      null
    )
  })

  it('offers no Drive when the Workplace has no app to pick files', async () => {
    const room = aRoom({ name: 'Weekly' })
    const drive = fakeDrive({ pickApp: null })
    renderWithProviders(<RoomPresentation room={room} manage />, {
      user: onWorkplace,
      connectDrive: () => drive
    })
    await waitFor(() => {
      expect(drive.findPickApp).toHaveBeenCalled()
    })
    expect(await screen.findByText('Upload')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Choose from Drive' })).toBe(
      null
    )
  })
})
