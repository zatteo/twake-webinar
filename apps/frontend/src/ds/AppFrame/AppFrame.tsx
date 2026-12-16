// The page frame of an app opened outside the workplace: the Twake bar stays
// at the top, the twake-mui Layout takes the rest of the height. FabSlot places the floating action button of mobile
// above the bottom navigation the Sidebar becomes there.
// Upstream candidate: twake-mui's Main reserves room for a top bar drawn by
// cozy-bar, not for a Twake bar in the page flow.
import { SIDEBAR_MOBILE_HEIGHT, styled } from '@linagora/twake-mui'
import type { ComponentProps, ReactElement, ReactNode } from 'react'

const Root = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  height: '100%'
})

const Body = styled('div')({
  display: 'flex',
  flex: '1 1 auto',
  minHeight: 0
})

export interface AppFrameProps {
  /** The bar */
  top: ReactNode
  children: ReactNode
}

export function AppFrame({ top, children }: AppFrameProps): ReactElement {
  return (
    <Root>
      {top}
      <Body>{children}</Body>
    </Root>
  )
}

export const FabSlot = styled('div')(({ theme }) => ({
  display: 'none',
  [theme.breakpoints.down('lg')]: {
    display: 'block',
    position: 'fixed',
    right: theme.spacing(2),
    bottom: `calc(var(${SIDEBAR_MOBILE_HEIGHT}) + ${theme.spacing(2)})`,
    zIndex: theme.zIndex.speedDial
  }
}))

/**
 * The view inside the twake-mui Content: fills it, lets its panes scroll, and
 * takes the focus on navigation without drawing a ring around the whole view.
 */
export const ViewRoot = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  flex: '1 1 auto',
  minHeight: 0,
  '&:focus': { outline: 'none' }
})

const ListScroller = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  flex: '1 1 auto',
  minHeight: 0,
  overflowY: 'auto',
  padding: theme.spacing(3, 4),
  [theme.breakpoints.down('lg')]: { padding: theme.spacing(2) }
}))

const ListColumn = styled('div')({
  display: 'flex',
  flexDirection: 'column',
  flex: '1 0 auto',
  width: '100%',
  maxWidth: 1080,
  marginLeft: 0
})

/**
 * A list view that scrolls inside the content, over its whole width. What it
 * shows stays in a column of 1080px on the left: a column, so that an empty
 * state takes the room left under the title and centres in it.
 */
export function ListPane({
  children,
  ...props
}: ComponentProps<typeof ListScroller>): ReactElement {
  return (
    <ListScroller {...props}>
      <ListColumn>{children}</ListColumn>
    </ListScroller>
  )
}
