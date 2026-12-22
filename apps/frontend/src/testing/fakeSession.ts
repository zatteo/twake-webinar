import { vi } from 'vitest'

import type { SessionService, User } from '@/application/session'

export const fakeUser = (overrides: Partial<User> = {}): User => ({
  name: 'Alice Martin',
  email: 'alice@example.com',
  workplaceFqdn: null,
  idToken: null,
  ...overrides
})

export function fakeSession(
  start: () => Promise<User | null> = () => Promise.resolve(fakeUser())
): SessionService & {
  /** Signs out as another tab of the app does */
  endElsewhere: () => void
} {
  const listeners = new Set<() => void>()
  return {
    start: vi.fn(start),
    signIn: vi.fn(() => Promise.resolve()),
    signOut: vi.fn(() => Promise.resolve()),
    onEndedElsewhere: onEnded => {
      listeners.add(onEnded)
      return () => {
        listeners.delete(onEnded)
      }
    },
    endElsewhere: () => {
      listeners.forEach(onEnded => {
        onEnded()
      })
    }
  }
}
