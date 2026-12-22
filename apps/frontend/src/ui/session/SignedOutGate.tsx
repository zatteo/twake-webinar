import { Button, Empty } from '@linagora/twake-mui'
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'

import { GuestFrame } from '@/ds/GuestFrame/GuestFrame'
import { useT } from '@/ui/i18n/useI18n'
import { useSession } from '@/ui/session/SessionProvider'
import { useDocumentTitle } from '@/ui/useDocumentTitle'

function SignedOutScreen(): ReactElement {
  const t = useT()
  const { signIn } = useSession()
  const button = useRef<HTMLButtonElement>(null)
  useDocumentTitle(null)
  // What had the focus is gone
  useEffect(() => {
    button.current?.focus()
  }, [])
  return (
    <GuestFrame>
      <Empty title={t('app.signedOut')}>
        <Button ref={button} onClick={() => void signIn()}>
          {t('app.signIn')}
        </Button>
      </Empty>
    </GuestFrame>
  )
}

/**
 * Hides the app as soon as another tab signs out. It offers to sign in rather
 * than going to the SSO: the other tab may not have ended the session there
 * yet, and the SSO would sign the person in again.
 */
export function SignedOutGate({
  children
}: {
  children: ReactNode
}): ReactNode {
  const { endedElsewhere } = useSession()
  return endedElsewhere ? <SignedOutScreen /> : children
}
