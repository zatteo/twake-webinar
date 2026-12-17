import { SdkProvider, TwakeBar } from '@linagora/twake-bar'
import { Button, Typography, useBreakpoints } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

import { useT } from '@/ui/i18n/useI18n'
import { useSession } from '@/ui/session/SessionProvider'

/**
 * The Twake bar: the apps of the Workplace from the platform client, else
 * from its fallback; a sign-in button for a guest.
 */
export function PlatformBar({
  search,
  right
}: {
  /** The search of the app, in the middle of the bar */
  search?: ReactNode
  /** What the app adds on the right of the bar, before the apps and the account */
  right?: ReactNode
}): ReactElement {
  const t = useT()
  const { isMobile } = useBreakpoints()
  const { user, sdk, signIn, signOut } = useSession()
  const app = {
    slug: 'webinar',
    name: t('app.name'),
    icon: new URL('/icon.svg', window.location.origin).href,
    textIcon: new URL('/text-icon.svg', window.location.origin).href
  }
  const fallback = user
    ? { user: { name: user.name ?? user.email ?? '', email: user.email ?? '' } }
    : { userMenu: false as const }
  // On a phone the bar shows its button to the Workplace alone: the app is
  // named there instead
  const left = isMobile ? (
    <div className="u-flex u-flex-items-center">
      <img src={app.icon} alt="" className="u-w-2 u-h-2 u-mh-half" />
      <Typography variant="h4" component="span">
        {app.name}
      </Typography>
    </div>
  ) : undefined
  const bar = (
    <TwakeBar
      app={app}
      onLogOut={() => void signOut()}
      fallback={fallback}
      slots={
        user
          ? { left, search, right }
          : {
              left,
              right: (
                <Button onClick={() => void signIn()}>{t('app.signIn')}</Button>
              )
            }
      }
    />
  )
  return (
    // TwakeBar draws its own <header>: a wrapper only
    <div id="twake-bar" className="u-flex-shrink-0">
      {sdk ? <SdkProvider client={sdk}>{bar}</SdkProvider> : bar}
    </div>
  )
}
