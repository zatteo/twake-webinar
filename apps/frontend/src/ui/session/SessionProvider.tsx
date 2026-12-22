import { createSdk, type Sdk } from '@linagora/twake-sdk'
import {
  createContext,
  use,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'

import type { SessionService, User } from '@/application/session'

export interface Session {
  /** Null on a public page opened without an SSO session */
  user: User | null
  /** The person was signed in, until another tab signed out */
  endedElsewhere: boolean
  /** The client of the user's Twake Workplace: the bar, the intents of Drive */
  sdk: Sdk | null
  signIn: () => Promise<void>
  signOut: () => Promise<void>
}

const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = use(SessionContext)
  if (!session) {
    throw new Error('useSession must be used inside SessionProvider')
  }
  return session
}

/**
 * The person signed in when the app started, and the one client of their
 * Workplace, made at once: it exchanges the id token for its own.
 */
export function SessionProvider({
  service,
  user,
  children
}: {
  service: SessionService
  user: User | null
  children: ReactNode
}): ReactElement {
  const [endedElsewhere, setEndedElsewhere] = useState(false)
  const signedIn = user !== null
  // A guest has no session to end
  useEffect(() => {
    if (!signedIn) return
    return service.onEndedElsewhere(() => {
      setEndedElsewhere(true)
    })
  }, [service, signedIn])
  const session = useMemo(
    () => ({
      user: endedElsewhere ? null : user,
      endedElsewhere,
      sdk:
        !endedElsewhere && user?.workplaceFqdn && user.idToken
          ? createSdk({
              platformURL: `https://${user.workplaceFqdn}`,
              idToken: user.idToken
            })
          : null,
      signIn: service.signIn,
      signOut: service.signOut
    }),
    [service, user, endedElsewhere]
  )
  return <SessionContext value={session}>{children}</SessionContext>
}
