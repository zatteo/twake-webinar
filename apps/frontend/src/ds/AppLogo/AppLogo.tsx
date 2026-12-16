// The logo of a Twake app out of its bar: its icon, the Twake wordmark and
// its name, with the metrics of the Twake bar.
// Upstream candidate: twake-bar draws this lockup, and does not export it.
import { TwakeText } from '@linagora/twake-icons'
import { styled } from '@linagora/twake-mui'
import type { ReactElement } from 'react'

const Root = styled('span')({
  display: 'inline-flex',
  alignItems: 'center'
})

const Icon = styled('img')({
  width: 32,
  height: 32,
  flexShrink: 0,
  marginRight: 4
})

// Black on light, white on dark
const Wordmark = styled(TwakeText)(({ theme }) => ({
  height: 22,
  width: 'auto',
  marginRight: 8,
  fill: '#000',
  ...theme.applyStyles('dark', { fill: '#fff' })
}))

// Top aligned on the wordmark: a name with descenders hangs below its box
const Name = styled('img')({
  width: 'auto',
  height: 'auto',
  alignSelf: 'flex-start',
  marginTop: 5
})

export interface AppLogoProps {
  /** What the logo reads, as "Twake Webinar" */
  label: string
  /** The address of the icon of the app */
  icon: string
  /** The address of the picture of its name */
  textIcon: string
}

export function AppLogo({ label, icon, textIcon }: AppLogoProps): ReactElement {
  return (
    <Root role="img" aria-label={label}>
      <Icon src={icon} alt="" />
      <Wordmark aria-hidden="true" />
      <Name src={textIcon} alt="" />
    </Root>
  )
}
