import { expect, test } from '@playwright/test'

import {
  closeAll,
  createRoom,
  guestPage,
  signedIn,
  signInOnPortal,
  uniqueName
} from './helpers'
import { AUTH } from './target'

test.afterEach(closeAll)

test('a private link opened signed out leads back to it after the sign-in', async ({
  browser
}) => {
  const { page } = await signedIn(browser, 'user1')
  const name = uniqueName('Linked')
  const path = `/rooms/${await createRoom(page, name)}/settings`

  const later = await guestPage(browser)
  await later.goto(path)
  await signInOnPortal(later, 'user1')
  await expect(later.getByTestId('room-title')).toHaveText(name)
  await expect(later.getByTestId('room-settings')).toBeVisible()
  expect(new URL(later.url()).pathname).toBe(path)
})

test(
  'signing out ends the session, in the other tab and for its token too',
  { tag: '@stack' },
  async ({ browser }) => {
    const { context, page } = await signedIn(browser, 'user1')
    const tab = await context.newPage()
    const asked = tab.waitForRequest(request =>
      request.url().endsWith('/api/me')
    )
    await tab.goto('/recordings')
    await expect(
      tab.getByRole('heading', { name: 'Recordings', level: 1 })
    ).toBeVisible()
    const { authorization = '' } = await (await asked).allHeaders()
    const headers = { authorization }
    const before = await page.request.get('/api/me', { headers })
    expect(before.status()).toBe(200)

    await page
      .getByRole('banner')
      .getByRole('button', { name: 'Account' })
      .click()
    await page.getByTestId('twake-bar-logout').click()
    // Private again: both tabs ask to sign in, the other one once a request
    // of its own is refused
    for (const who of [page, tab]) {
      await who.waitForURL(url => url.origin === AUTH)
      await expect(who.locator('input[name=user]')).toBeVisible()
    }
    // The SSO told the backend: the token of the session is refused at once
    const after = await page.request.get('/api/me', { headers })
    expect(after.status()).toBe(401)
  }
)
