import { expect, test, type Page } from '@playwright/test'

import {
  closeAll,
  createRoom,
  settingSwitch,
  signedIn,
  uniqueName
} from './helpers'

test.afterEach(closeAll)

/**
 * Calls the administration API as the person signed in on the page, as the
 * Twake admin app does: Webinar has no screen for it.
 */
async function adminApi(page: Page) {
  const asked = page.waitForRequest(request =>
    request.url().endsWith('/api/me')
  )
  await page.reload()
  const authorization = (await (await asked).allHeaders()).authorization ?? ''
  const headers = { authorization }
  return {
    get: (path: string) => page.request.get(`/api/admin${path}`, { headers }),
    configure: async (name: string, value: string) => {
      const answer = await page.request.put('/api/admin/room-configuration', {
        headers,
        data: { name, value }
      })
      expect(answer.status()).toBe(200)
    }
  }
}

test('an organization admin sees its rooms and sets what members may change', async ({
  browser
}) => {
  const member = await signedIn(browser, 'user3')
  const name = uniqueName('Member room')
  const friendlyId = await createRoom(member.page, name)
  // A member administers nothing
  const refused = await (await adminApi(member.page)).get('/rooms')
  expect(refused.status()).toBe(403)

  const { page } = await signedIn(browser, 'user1')
  const admin = await adminApi(page)
  const found = await admin.get(`/rooms?q=${encodeURIComponent(name)}`)
  expect(await found.json()).toMatchObject({
    rooms: [{ friendlyId, name, owner: { name: 'User Three' } }]
  })
  // The admin manages any room of the organization
  await page.goto(`/rooms/${friendlyId}`)
  await expect(page.getByTestId('room-title')).toHaveText(name)

  try {
    // Forced, on or off: members see it, and cannot change it
    await admin.configure('muteOnStart', 'true')
    await admin.configure('record', 'false')
    await member.page.goto(`/rooms/${friendlyId}/settings`)
    const mute = settingSwitch(member.page, 'Mute people when they join')
    await expect(mute).toBeChecked()
    await expect(mute).toBeDisabled()
    const record = settingSwitch(member.page, 'Allow recording')
    await expect(record).not.toBeChecked()
    await expect(record).toBeDisabled()
    await expect(
      member.page.getByText('Set by your organization.')
    ).toHaveCount(2)
  } finally {
    await admin.configure('muteOnStart', 'optional')
    await admin.configure('record', 'optional')
  }
})
