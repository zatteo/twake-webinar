import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

describe('NewRoomDialog', () => {
  it('shows the picture of a room over its title, when it asks its name and once it is ready', async () => {
    renderRoute('/', { api: fakeWebinarApi() })
    const sidebar = await screen.findByLabelText('Webinar navigation')
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Create' }))
    const dialog = await screen.findByRole('dialog', { name: 'New room' })
    const picture = within(dialog).getByTestId('room-picture')
    const title = within(dialog).getByRole('heading', { name: 'New room' })
    expect(
      picture.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()

    fireEvent.change(within(dialog).getByLabelText('Room name'), {
      target: { value: 'Weekly' }
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }))
    const ready = await screen.findByRole('dialog', {
      name: 'Your room is ready'
    })
    expect(within(ready).queryByTestId('room-picture')).toBeInTheDocument()
  })
})
