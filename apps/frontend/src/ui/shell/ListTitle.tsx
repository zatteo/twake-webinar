import { Typography } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

/** The title of a list view */
export function ListTitle({ children }: { children: string }): ReactElement {
  return (
    <Typography variant="h4" component="h1" className="u-mt-half u-mb-1-half">
      {children}
    </Typography>
  )
}
