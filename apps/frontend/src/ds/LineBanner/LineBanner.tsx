// A banner of one line above a view: an icon, its text, then its actions
// beside it.
// Upstream candidate: twake-mui has no plain Banner, only ProgressionBanner.
import { styled } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

const Line = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1.5),
  minHeight: 56,
  padding: theme.spacing(0, 1.5),
  color: theme.vars.palette.text.primary
}))

/**
 * Holds the banners. Past a few lines it scrolls, so that on a phone they
 * leave room to the view under them.
 */
export const LineBanners = styled('section')(({ theme }) => ({
  maxHeight: 'min(14rem, 30vh)',
  overflowY: 'auto',
  flexShrink: 0,
  backgroundColor: theme.vars.palette.background.default
}))

export interface LineBannerProps {
  icon: ReactElement
  /** Shrinks and is cut first when the line is too short */
  children: ReactNode
  actions: ReactNode
  'data-testid'?: string
}

export function LineBanner({
  icon,
  children,
  actions,
  ...props
}: LineBannerProps): ReactElement {
  return (
    <Line {...props}>
      {icon}
      {children}
      {actions}
    </Line>
  )
}
