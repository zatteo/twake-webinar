import { Button } from '@linagora/twake-mui'
import type { ReactElement, ReactNode } from 'react'

import { AppLogo } from '@/ds/AppLogo/AppLogo'
import { GuestFrame } from '@/ds/GuestFrame/GuestFrame'
import { useT } from '@/ui/i18n/useI18n'
import { useSession } from '@/ui/session/SessionProvider'
import { PlatformBar } from '@/ui/shell/PlatformBar'

/**
 * The frame of the screens a link opens to anyone: a guest gets a way to sign
 * in and the logo of the app, a signed-in person keeps the bar.
 */
export function GuestShell({
  wide = false,
  children
}: {
  /** For a list, in place of a form */
  wide?: boolean
  children: ReactNode
}): ReactElement {
  const t = useT()
  const { user, signIn } = useSession()
  return (
    <GuestFrame
      wide={wide}
      {...(user
        ? { top: <PlatformBar /> }
        : {
            corner: (
              <Button onClick={() => void signIn()}>{t('app.signIn')}</Button>
            ),
            foot: (
              <AppLogo
                label={`Twake ${t('app.name')}`}
                icon="/icon.svg"
                textIcon="/text-icon.svg"
              />
            )
          })}
    >
      {children}
    </GuestFrame>
  )
}
