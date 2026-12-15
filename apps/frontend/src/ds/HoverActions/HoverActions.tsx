// A row of twake-mui's Table whose quick actions show on hover, as in Twake
// Mail. Upstream candidate: no component of twake-mui shows actions on hover.
import { styled, TableRow } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

const Actions = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: theme.spacing(0.5),
  visibility: 'hidden'
}))

/**
 * The actions of a HoverRow. They keep their room while hidden: the columns
 * do not move on hover.
 */
export function HoverActions({
  children
}: {
  children: ReactNode
}): ReactElement {
  return <Actions className="hover-actions">{children}</Actions>
}

/**
 * A row showing its HoverActions on hover, or when the keyboard reaches it. A
 * touch screen has no hover: the row must offer these actions elsewhere, such
 * as in its menu.
 */
export const HoverRow = styled(TableRow)({
  '@media (hover: hover)': {
    '&:hover .hover-actions, &:focus-within .hover-actions': {
      visibility: 'visible'
    }
  }
})
