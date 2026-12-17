import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { fakeWebinarApi } from '@/testing/fakeWebinarApi'
import { renderRoute } from '@/testing/renderWithProviders'
import { setWindowWidth, WIDTHS } from '@/testing/viewport'

describe('PlatformBar', () => {
  it('names the app on a phone too', async () => {
    setWindowWidth(WIDTHS.phone)
    renderRoute('/', { api: fakeWebinarApi() })
    const bar = within(await screen.findByTestId('twake-bar'))
    expect(bar.queryByText('Webinar')).toBeInTheDocument()
  })
})
