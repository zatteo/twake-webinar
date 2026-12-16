import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'

describe('Shell', () => {
  it('draws the button that creates a room with the corners of the one of Twake Drive', async () => {
    renderRoute('/', { api: fakeWebinarApi() })
    const sidebar = await screen.findByLabelText('Webinar navigation')
    expect(within(sidebar).getByRole('button', { name: 'Create' })).toHaveClass(
      'u-bdrs-6'
    )
  })
})
