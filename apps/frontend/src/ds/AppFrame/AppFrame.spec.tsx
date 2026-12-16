import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ListPane } from '@/ds/AppFrame/AppFrame'

describe('ListPane', () => {
  it('keeps its content in a column of 1080px on the left, and scrolls over the whole width', () => {
    render(
      <TwakeMuiThemeProvider>
        <ListPane data-testid="pane">
          <p>Rooms</p>
        </ListPane>
      </TwakeMuiThemeProvider>
    )
    const pane = screen.getByTestId('pane')
    const column = screen.getByText('Rooms').parentElement
    expect(pane).toHaveStyle({ overflowY: 'auto' })
    expect(pane).not.toHaveStyle({ maxWidth: '1080px' })
    expect(column).not.toBe(pane)
    expect(column).toHaveStyle({ maxWidth: '1080px', marginLeft: '0px' })
  })
})
