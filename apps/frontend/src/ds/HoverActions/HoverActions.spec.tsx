import {
  Table,
  TableBody,
  TableCell,
  TwakeMuiThemeProvider
} from '@linagora/twake-mui'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { HoverActions, HoverRow } from '@/ds/HoverActions/HoverActions'

describe('HoverRow', () => {
  it('hides its actions until hover, its other cells not', () => {
    render(
      <TwakeMuiThemeProvider>
        <Table>
          <TableBody>
            <HoverRow>
              <TableCell>Weekly</TableCell>
              <TableCell>
                <HoverActions>
                  <button type="button">Start</button>
                </HoverActions>
              </TableCell>
              <TableCell>
                <button type="button">More</button>
              </TableCell>
            </HoverRow>
          </TableBody>
        </Table>
      </TwakeMuiThemeProvider>
    )
    // Out of the accessibility tree until the row is hovered or focused
    expect(screen.queryByRole('button', { name: 'Start' })).toBe(null)
    expect(
      screen.getByRole('button', { name: 'Start', hidden: true })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'More' })).toBeVisible()
    expect(screen.getByText('Weekly')).toBeVisible()
  })
})
