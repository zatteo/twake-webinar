// The frame of a screen people open from a link, guests first: a pastel
// wallpaper behind, in the light theme only, the bar of the app or a corner
// for one action at the top, the content centred in a narrow column, and a
// foot.
import { styled } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

const Root = styled('div')(({ theme }) => ({
  position: 'relative',
  height: '100%',
  overflowY: 'auto',
  // The colour the picture ends on, while it loads
  backgroundColor: '#DDEAFF',
  ...theme.applyStyles('dark', {
    backgroundColor: theme.vars.palette.background.default
  }),
  ...theme.applyStyles('contrast', {
    backgroundColor: theme.vars.palette.background.default
  })
}))

const Picture = styled('img')(({ theme }) => ({
  position: 'fixed',
  inset: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
  ...theme.applyStyles('dark', { display: 'none' }),
  ...theme.applyStyles('contrast', { display: 'none' })
}))

// Positioned, so that it draws over the picture
const Front = styled('div')({
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100%'
})

const Corner = styled('header')(({ theme }) => ({
  display: 'flex',
  justifyContent: 'flex-end',
  padding: theme.spacing(2, 2, 0)
}))

const Column = styled('main')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  // Centred in the height left, which it takes: the foot stays at the bottom
  justifyContent: 'center',
  flex: '1 0 auto',
  width: '100%',
  maxWidth: 544,
  boxSizing: 'content-box',
  margin: '0 auto',
  padding: theme.spacing(3, 2),
  [theme.breakpoints.down('sm')]: { boxSizing: 'border-box' }
}))

// A list: wider, and from the top
const WideColumn = styled(Column)({
  justifyContent: 'flex-start',
  maxWidth: 1080
})

const Foot = styled('footer')(({ theme }) => ({
  display: 'flex',
  justifyContent: 'center',
  padding: theme.spacing(0, 2, 3)
}))

export interface GuestFrameProps {
  /** The bar of the app, for who has one */
  top?: ReactNode
  /** One action at the top right, for who has no bar */
  corner?: ReactNode
  foot?: ReactNode
  /** For a list, in place of a form */
  wide?: boolean
  children: ReactNode
}

export function GuestFrame({
  top,
  corner,
  foot,
  wide = false,
  children
}: GuestFrameProps): ReactElement {
  const Content = wide ? WideColumn : Column
  return (
    <Root>
      <Picture src="/wallpaper.svg" alt="" data-testid="wallpaper" />
      <Front>
        {top}
        {corner && <Corner>{corner}</Corner>}
        <Content>{children}</Content>
        {foot && <Foot>{foot}</Foot>}
      </Front>
    </Root>
  )
}
