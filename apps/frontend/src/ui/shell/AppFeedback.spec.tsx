import { cleanup, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { fakeReporting } from '@/testing/fakeReporting'
import { renderRoute } from '@/testing/renderWithProviders'

describe('AppFeedback', () => {
  it('shows the button in the top bar, attached with the labels of the language', async () => {
    const reporting = fakeReporting()
    renderRoute('/', { reporting })

    const bar = await screen.findByRole('banner')
    expect(
      await within(bar).findByRole('button', { name: 'Something wrong?' })
    ).toBe(screen.getByTestId('twake-feedback-button'))
    // With the search of the app, which keeps the middle of the bar
    expect(
      within(bar).queryByRole('combobox', {
        name: 'Search rooms and recordings'
      })
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(reporting.attach).toHaveBeenLastCalledWith(
        screen.getByTestId('twake-feedback-button'),
        expect.objectContaining<Record<string, string>>({
          formTitle: 'Send feedback'
        })
      )
    })
  })

  it('detaches the form when the shell goes away', async () => {
    const reporting = fakeReporting()
    renderRoute('/', { reporting })
    await screen.findByTestId('twake-feedback-button')
    await waitFor(() => {
      expect(reporting.attach).toHaveBeenCalled()
    })

    cleanup()

    expect(reporting.detach).toHaveBeenCalledTimes(
      reporting.attach.mock.calls.length
    )
  })

  it('shows no button when feedback is off', async () => {
    renderRoute('/', { reporting: fakeReporting({ feedback: false }) })
    await screen.findByRole('banner')

    expect(screen.queryByTestId('twake-feedback-button')).toBeNull()
  })
})
