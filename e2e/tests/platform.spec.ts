import { expect, test, type Page } from '@playwright/test'

import {
  closeAll,
  createRoom,
  expectNoA11yViolations,
  joinAsGuest,
  openRoomSettings,
  signedIn,
  toggle,
  uniqueName
} from './helpers'
import { publishEvent } from './platform'
import { bbbRoom } from './standIns'
import { MAIL_DOMAIN } from './target'

test.afterEach(closeAll)

/**
 * Starts the meeting of a room, and ends it if it started: an event takes a
 * moment to reach the backend, so the test tries again until it has.
 */
async function tryToStart(
  page: Page,
  friendlyId: string
): Promise<'started' | 'refused'> {
  await page.goto(`/rooms/${friendlyId}`)
  await page.getByTestId('room-start').click()
  const end = page.getByRole('button', { name: 'End meeting' })
  const refusal = page.getByText(
    'Your organization cannot start meetings at the moment.'
  )
  await expect(end.or(refusal)).toBeVisible()
  if (await refusal.isVisible()) return 'refused'
  await end.click()
  await page.waitForURL(url => url.pathname.endsWith('/join'))
  return 'started'
}

test(
  'a blocked organization starts no meeting, until it is unblocked',
  { tag: '@stack' },
  async ({ browser }) => {
    // The organization of everyone in the stack (e2e/oidc/server.ts)
    const organization = { organizationId: 'org-e2e' }
    const { page } = await signedIn(browser, 'user1')
    const friendlyId = await createRoom(page, uniqueName('Unpaid'))
    await openRoomSettings(page)
    await toggle(page, 'Let anyone start the session', true)

    try {
      await publishEvent('organization.blocked', organization)
      await expect
        .poll(() => tryToStart(page, friendlyId), { timeout: 30_000 })
        .toBe('refused')
      const guest = await joinAsGuest(browser, friendlyId, 'Early Guest')
      await expect(
        guest.getByText('This meeting cannot start at the moment.')
      ).toBeVisible()
      expect((await bbbRoom(friendlyId)).meetings).toEqual([])
    } finally {
      await publishEvent('organization.unblocked', organization)
    }

    await expect
      .poll(() => tryToStart(page, friendlyId), { timeout: 30_000 })
      .toBe('started')
  }
)

test(
  'the app follows the language and the dark theme of the person',
  { tag: '@stack' },
  async ({ browser }) => {
    const { page } = await signedIn(browser, 'user3')
    const name = uniqueName('Salon')
    await createRoom(page, name)
    const follow = (language: string, theme: string) =>
      publishEvent('user.settings.updated', {
        version: Date.now(),
        payload: { email: `user3@${MAIL_DOMAIN}`, language, theme }
      })

    try {
      await follow('fr', 'dark')
      await expect(async () => {
        await page.goto('/')
        await expect(
          page.getByRole('heading', { name: 'Salles', level: 1 })
        ).toBeVisible({ timeout: 2_000 })
      }).toPass({ timeout: 30_000 })
      const html = page.locator('html')
      await expect(html).toHaveAttribute('lang', 'fr')
      await expect(html).toHaveCSS('color-scheme', 'dark')
      await expectNoA11yViolations(page)
      await page.getByText(name).click()
      await page.getByRole('tab', { name: 'Paramètres' }).click()
      await expect(page.getByTestId('room-settings')).toBeVisible()
      await expectNoA11yViolations(page)
      await page.goto('/recordings')
      await expect(
        page.getByRole('heading', { name: 'Enregistrements', level: 1 })
      ).toBeVisible()
      await expectNoA11yViolations(page)
    } finally {
      await follow('en', 'light')
    }
  }
)
