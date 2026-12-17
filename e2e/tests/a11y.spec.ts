import { expect, test } from '@playwright/test'

import {
  closeAll,
  closeRoom,
  createRoom,
  expectNoA11yViolations,
  guestPage,
  moreAction,
  openRoomSettings,
  roomRow,
  signedIn,
  uniqueName
} from './helpers'

test.afterEach(closeAll)

test('every screen passes the WCAG 2.1 AA checks of axe', async ({
  browser
}) => {
  const { page } = await signedIn(browser, 'user1')
  await expectNoA11yViolations(page)

  const name = uniqueName('Checked')
  const friendlyId = await createRoom(page, name)
  await expectNoA11yViolations(page)
  await expect(page).toHaveTitle(`${name} - Twake Webinar`)
  await openRoomSettings(page)
  await expectNoA11yViolations(page)

  await closeRoom(page)
  await moreAction(roomRow(page, name), 'Share')
  await expect(page.getByRole('dialog')).toBeVisible()
  // Checked once the fade in is over and no tooltip shows
  await page.mouse.move(0, 0)
  await expect(page.locator('.MuiDialog-container')).toHaveCSS('opacity', '1')
  await expect(page.getByRole('tooltip')).toHaveCount(0)
  await expectNoA11yViolations(page)
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()

  for (const path of ['/?show=shared', '/recordings']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expectNoA11yViolations(page)
  }

  const guest = await guestPage(browser)
  await guest.goto(`/rooms/${friendlyId}/join`)
  await expect(guest.getByTestId('room-name')).toHaveText(name)
  await expectNoA11yViolations(guest)
  await guest.goto(`/rooms/${friendlyId}/public_recordings`)
  await expect(guest.getByRole('heading', { level: 1 })).toBeVisible()
  await expectNoA11yViolations(guest)
})

test('a room is created and opened with the keyboard only', async ({
  browser
}) => {
  const { page } = await signedIn(browser, 'user1')
  const name = uniqueName('Keyboard')
  const newRoom = page
    .getByRole('button', { name: 'Create', exact: true })
    .first()
  // From the top of the page, Tab reaches the button
  for (
    let step = 0;
    step < 30 &&
    !(await newRoom.evaluate(element => element === document.activeElement));
    step += 1
  ) {
    await page.keyboard.press('Tab')
  }
  await expect(newRoom).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog').getByLabel('Room name')).toBeFocused()
  await page.keyboard.type(name)
  await page.keyboard.press('Enter')
  // The link of the room, then its page
  const ready = page.getByRole('dialog', { name: 'Your room is ready' })
  await expect(ready.getByRole('button', { name: 'Join now' })).toBeFocused()
  await expectNoA11yViolations(page)
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('room-title')).toHaveText(name)

  // Its back button leads back to the list, where the room has its row
  await page.getByRole('button', { name: /^Back to/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/$/)
  const row = roomRow(page, name)
  await expect(row).toBeVisible()

  // The menu of the row opens with the keyboard on its first action, the
  // arrows reach its settings past the meeting section and the two tabs
  // before them
  const menu = row.getByTestId('room-menu')
  await menu.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menuitem', { name: 'Start' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Settings' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('tab', { name: 'Settings' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
})

test('the app fits a phone screen, its navigation and its search on demand', async ({
  browser
}) => {
  const { page } = await signedIn(browser, 'user1')
  const name = uniqueName('Phone')
  await createRoom(page, name)
  await page.setViewportSize({ width: 390, height: 844 })

  // The session is the one action of a room out of its menu
  await expect(page.getByTestId('room-start')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Share' })).toHaveCount(0)
  await expectNoA11yViolations(page)
  // The menu of a phone is a sheet of plain items
  await page.getByTestId('room-page-menu').click()
  await page.getByText('Share', { exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText(name)
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await closeRoom(page)

  // The button of the sidebar gives way to the floating one
  await expect(
    page.getByRole('button', { name: 'Create', exact: true })
  ).toHaveCount(1)
  // Nothing out of the screen: neither the page nor the frame scrolls
  const overflow = await page.evaluate(() => {
    const { scrollWidth, scrollHeight } = document.documentElement
    const main = document.querySelector('main')?.getBoundingClientRect()
    return { scrollWidth, scrollHeight, bottom: main?.bottom }
  })
  expect(overflow).toEqual({ scrollWidth: 390, scrollHeight: 844, bottom: 844 })
  await expectNoA11yViolations(page)
  await page.screenshot({ path: 'results/phone.png' })

  await page.getByRole('button', { name: 'Open the menu' }).click()
  await expect(page.getByRole('link', { name: 'Rooms' })).toBeVisible()
  // Off the entry that slid under it
  await page.mouse.move(380, 500)
  await expectNoA11yViolations(page)
  await page.getByRole('link', { name: 'Recordings' }).click()
  await expect(page).toHaveURL(/\/recordings$/)
  await expect(page.getByRole('link', { name: 'Recordings' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Open the menu' }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Search rooms and recordings' })
    .click()
  const field = page.getByRole('textbox', {
    name: 'Search rooms and recordings'
  })
  await expect(field).toBeFocused()
  await expectNoA11yViolations(page)
  await field.fill(name)
  await expect(page.getByTestId('search-result')).toHaveCount(1)
  await expectNoA11yViolations(page)
  await page.getByTestId('search-result').click()
  await expect(page.getByTestId('room-title')).toHaveText(name)
  await expect(field).toHaveCount(0)
})
