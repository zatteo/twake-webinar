import { readFileSync } from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import {
  closeAll,
  closeRoom,
  createRoom,
  editRoom,
  expectInMeeting,
  expectNoA11yViolations,
  guestPage,
  joinAudio,
  moreAction,
  openRoomSettings,
  openShare,
  roomRow,
  settingSwitch,
  shareWith,
  signedIn,
  startButton,
  startMeeting,
  toggle,
  uniqueName
} from './helpers'
import { bbbRoom } from './standIns'
import { MAIL_DOMAIN } from './target'

test.afterEach(closeAll)

const SLIDES = readFileSync(new URL('./fixtures/slides.pdf', import.meta.url))

test('a room shared before the first sign-in reaches the colleague', async ({
  browser
}) => {
  const { page } = await signedIn(browser, 'user1')
  const name = uniqueName('Shared')
  const friendlyId = await createRoom(page, name)
  await closeRoom(page)
  await moreAction(roomRow(page, name), 'Share')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('combobox', { name: 'Add people' })
  await search.fill(`user2@${MAIL_DOMAIN}`)
  await search.press('Enter')
  await dialog.getByRole('button', { name: 'Send', exact: true }).click()
  // user2 may never have signed in here: an invite until then
  await expect(dialog.getByTestId('members')).toContainText(
    `user2@${MAIL_DOMAIN}`
  )
  await dialog.getByRole('button', { name: 'Close' }).click()

  const colleague = await signedIn(browser, 'user2')
  await colleague.page.getByRole('button', { name: 'Shared with me' }).click()
  await expect(colleague.page).toHaveURL(/\/\?show=shared$/)
  const row = roomRow(colleague.page, name)
  await expect(row).toContainText('Shared by User One')
  // A shared user may start and edit it, not share, rename or delete it
  await expect(startButton(colleague.page, name)).toBeVisible()
  await row.getByRole('button', { name: /^More actions for/ }).click()
  await expect(colleague.page.getByRole('menuitem')).toHaveText([
    'Start',
    'Copy link',
    'Details',
    'Recordings'
  ])
  await colleague.page.getByRole('menuitem', { name: 'Details' }).click()
  await expect(colleague.page).toHaveURL(new RegExp(`/shared/${friendlyId}$`))
  // Nor change its settings
  await expect(colleague.page.getByTestId('room-title')).toHaveText(name)
  await expect(colleague.page.getByTestId('room-settings')).toHaveCount(0)

  await page.reload()
  await moreAction(roomRow(page, name), 'Share')
  await expect(page.getByRole('dialog').getByTestId('members')).toContainText(
    `user2@${MAIL_DOMAIN}`
  )

  // Outside the share, a member of the same organization sees nothing
  const other = await signedIn(browser, 'user3')
  await expect(roomRow(other.page, name)).toHaveCount(0)
  await other.page.goto('/shared')
  await expect(roomRow(other.page, name)).toHaveCount(0)
  await other.page.goto(`/rooms/${friendlyId}`)
  await expect(other.page.getByText('This page does not exist.')).toBeVisible()
  await expect(other.page.getByTestId('room-settings')).toHaveCount(0)
})

test('access codes and sign-in requirement guard the join page', async ({
  browser
}) => {
  const { context, page } = await signedIn(browser, 'user1')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const name = uniqueName('Guarded')
  const friendlyId = await createRoom(page, name)
  await openRoomSettings(page)
  const viewerCode = page.getByTestId('setting-glViewerAccessCode')
  await viewerCode.getByRole('button', { name: 'Add code' }).click()
  const code =
    (await page.getByTestId('code-glViewerAccessCode').textContent())?.trim() ??
    ''
  expect(code).toMatch(/^[a-z0-9]{6}$/)
  await viewerCode.getByRole('button', { name: 'Copy the code' }).click()
  // Read out by screen readers, although the modal hides the rest of the page
  await expect(
    page.getByRole('alert').filter({ hasText: 'Code copied' })
  ).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code)
  await toggle(page, 'Let anyone start the session', true)

  const guest = await guestPage(browser)
  await guest.goto(`/rooms/${friendlyId}/join`)
  await guest.getByLabel('Your name').fill('Grace Guest')
  await guest.getByLabel('Access code').fill('nope00')
  await guest.getByRole('button', { name: 'Join meeting' }).click()
  await expect(guest.getByText('This access code is not valid.')).toBeVisible()
  await guest.getByLabel('Access code').fill(code)
  await guest.getByRole('button', { name: 'Join meeting' }).click()
  // Anyone may start it: the guest creates the meeting and goes in
  await expectInMeeting(guest)

  await toggle(page, 'Require sign-in', true)
  const second = await guestPage(browser)
  await second.goto(`/rooms/${friendlyId}/join`)
  await second.getByLabel('Your name').fill('Late Guest')
  await second.getByLabel('Access code').fill(code)
  await second.getByRole('button', { name: 'Join meeting' }).click()
  await expect(
    second.getByText('You must sign in to join this meeting.')
  ).toBeVisible()
  await second
    .getByRole('main')
    .getByRole('button', { name: 'Sign in' })
    .click()
  await second.locator('input[name=user]').fill('user3')
  await second.locator('input[name=password]').fill('user3')
  await second.locator('button[type=submit]').first().click()
  // Back on the join page, signed in
  await expect(second.getByText('Signed in as')).toBeVisible()
  await second.getByLabel('Access code').fill(code)
  await second.getByRole('button', { name: 'Join meeting' }).click()
  await expectInMeeting(second)
})

/** Mutes the room on join, gives it a presentation and renames it, then starts it. */
async function prepareLecture(
  page: Page
): Promise<{ friendlyId: string; renamed: string }> {
  const name = uniqueName('Lecture')
  const friendlyId = await createRoom(page, name)

  await openRoomSettings(page)
  await toggle(page, 'Mute people when they join', true)
  await page.reload()
  await expect(settingSwitch(page, 'Mute people when they join')).toBeChecked()

  await page.getByRole('tab', { name: 'Details' }).click()
  await page.getByTestId('presentation-input').setInputFiles({
    name: 'slides.pdf',
    mimeType: 'application/pdf',
    buffer: SLIDES
  })
  await expect(page.getByTestId('presentation-name')).toHaveText('slides.pdf')
  // The card still offers to upload one, in its place
  await expect(page.getByText('Upload', { exact: true })).toBeVisible()

  // Its pages, drawn from the file the backend stored
  await page.getByRole('button', { name: 'Preview', exact: true }).click()
  const viewer = page.getByRole('dialog', { name: 'slides.pdf' })
  await expect(viewer.getByTestId('slide-viewer-page')).toBeVisible()
  await expect(viewer.getByText(/^1 \/ \d+$/)).toBeVisible()
  await expectNoA11yViolations(page)
  await viewer.getByRole('button', { name: 'Close' }).click()
  await expect(viewer).toHaveCount(0)

  await closeRoom(page)
  const renamed = `${name} renamed`
  await moreAction(roomRow(page, name), 'Rename')
  const field = page.getByRole('dialog').getByLabel('Room name')
  await field.fill(renamed)
  await field.press('Enter')
  await expect(roomRow(page, renamed)).toBeVisible()

  await startMeeting(page, renamed)
  await expectInMeeting(page)
  return { friendlyId, renamed }
}

test(
  'settings, presentation and rename reach BBB',
  { tag: '@workplace' },
  async ({ browser }) => {
    const { page } = await signedIn(browser, 'user1')
    const { renamed } = await prepareLecture(page)
    await expect(page.getByText(renamed).first()).toBeVisible()
    await joinAudio(page)
    // Muted on join, as the room says
    await expect(page.locator('[data-test="unmuteMicButton"]')).toBeVisible()
    // BBB fetched the upload from its signed link and shows it instead of its default slide
    await expect(page.getByText('Welcome To BigBlueButton')).toHaveCount(0)
    await page.waitForTimeout(5_000)
    await page.screenshot({ path: 'results/presentation.png' })
  }
)

test(
  'settings, presentation and rename reach the BBB stand-in',
  { tag: '@stack' },
  async ({ browser }) => {
    const { page } = await signedIn(browser, 'user1')
    const { friendlyId, renamed } = await prepareLecture(page)
    await expect(page.getByTestId('bbb-meeting-name')).toHaveText(renamed)
    await expect(page.getByTestId('bbb-microphone')).toHaveText('Muted on join')
    // BBB fetched the upload from its signed link
    await expect(page.getByTestId('bbb-presentation')).toHaveText(
      `Presentation: slides.pdf (${String(SLIDES.length)} bytes)`
    )
    const [meeting] = (await bbbRoom(friendlyId)).meetings
    expect(meeting?.participants).toEqual(['User One (moderator)'])
  }
)

test('a room opens on its page from its row and from its menu', async ({
  browser
}) => {
  const { page } = await signedIn(browser, 'user1')
  const name = uniqueName('Page')
  await createRoom(page, name)
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  await closeRoom(page)

  // A click on the row opens its page
  await roomRow(page, name).getByText(name).click()
  await expect(page).toHaveURL(/\/rooms\/[^/]+$/)
  await expect(page.getByTestId('room-panel-general')).toBeVisible()
  await closeRoom(page)

  // Settings opens it on that tab, the back button returns to the list
  await editRoom(page, name)
  await expect(page).toHaveURL(/\/rooms\/[^/]+\/settings$/)
  await closeRoom(page)
  await expect(page).toHaveURL(/\/$/)
  await expect(roomRow(page, name)).toBeVisible()
})

test('a deleted room is gone for its owner, for a colleague and for its link', async ({
  browser
}) => {
  const { page } = await signedIn(browser, 'user1')
  const name = uniqueName('Doomed')
  const friendlyId = await createRoom(page, name)
  await closeRoom(page)
  const share = await openShare(page, name)
  await shareWith(share, `user2@${MAIL_DOMAIN}`)
  await share.getByRole('button', { name: 'Close' }).click()
  const colleague = await signedIn(browser, 'user2')
  await expect(roomRow(colleague.page, name)).toBeVisible()
  const guest = await guestPage(browser)
  await guest.goto(`/rooms/${friendlyId}/join`)
  await expect(guest.getByTestId('room-name')).toHaveText(name)

  await moreAction(roomRow(page, name), 'Delete room')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText(name)
  await dialog.getByRole('button', { name: 'Delete' }).click()
  await expect(roomRow(page, name)).toHaveCount(0)

  await colleague.page.reload()
  await expect(
    colleague.page.getByRole('heading', { name: 'Rooms', level: 1 })
  ).toBeVisible()
  await expect(roomRow(colleague.page, name)).toHaveCount(0)
  await colleague.page.goto(`/shared/${friendlyId}`)
  await expect(
    colleague.page.getByText('This page does not exist.')
  ).toBeVisible()
  for (const view of ['join', 'public_recordings']) {
    await guest.goto(`/rooms/${friendlyId}/${view}`)
    await expect(guest.getByText('This page does not exist.')).toBeVisible()
    await expect(guest.getByText(name)).toHaveCount(0)
  }
})

test(
  'the share search suggests the common contacts of the platform',
  { tag: '@stack' },
  async ({ browser }) => {
    const { page } = await signedIn(browser, 'user1')
    const name = uniqueName('Partners')
    await createRoom(page, name)
    await closeRoom(page)
    await moreAction(roomRow(page, name), 'Share')
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('combobox', { name: 'Add people' }).fill('grace')
    // From the contacts search of the platform (e2e/contacts/server.ts)
    await page
      .getByRole('option', { name: /Grace Hopper.*grace@partner\.e2e\.test/ })
      .click()
    await dialog.getByRole('button', { name: 'Send', exact: true }).click()
    await expect(dialog.getByTestId('members')).toContainText(
      'grace@partner.e2e.test'
    )
  }
)

test('a room taken back from a colleague is gone for them, and so is an invitation', async ({
  browser
}) => {
  // Signed in once: a member, no invitation
  const colleague = await signedIn(browser, 'user2')
  const { page } = await signedIn(browser, 'user1')
  const name = uniqueName('Taken back')
  const friendlyId = await createRoom(page, name)
  await closeRoom(page)
  const dialog = await openShare(page, name)
  await shareWith(dialog, `user2@${MAIL_DOMAIN}`)
  const invited = `later-${Date.now().toString(36)}@${MAIL_DOMAIN}`
  await shareWith(dialog, invited)

  await colleague.page.goto(`/shared/${friendlyId}`)
  await expect(colleague.page.getByTestId('room-title')).toHaveText(name)

  await dialog.getByRole('button', { name: 'Remove User Two' }).click()
  await dialog.getByRole('button', { name: `Remove ${invited}` }).click()
  const members = dialog.getByTestId('members')
  await expect(members).not.toContainText(`user2@${MAIL_DOMAIN}`)
  await expect(members).not.toContainText(invited)

  await colleague.page.reload()
  await expect(
    colleague.page.getByText('This page does not exist.')
  ).toBeVisible()
  await colleague.page.goto('/')
  await expect(
    colleague.page.getByRole('heading', { name: 'Rooms', level: 1 })
  ).toBeVisible()
  await expect(roomRow(colleague.page, name)).toHaveCount(0)

  // Stored, not only gone from the dialog
  await page.reload()
  const again = await openShare(page, name)
  await expect(again.getByTestId('members')).toContainText(
    `user1@${MAIL_DOMAIN}`
  )
  await expect(again.getByRole('button', { name: /^Remove / })).toHaveCount(0)
})

test(
  'a colleague gives a shared room its presentation and starts it without its owner',
  { tag: '@stack' },
  async ({ browser }) => {
    const { page } = await signedIn(browser, 'user1')
    const name = uniqueName('Relay')
    const friendlyId = await createRoom(page, name)
    await closeRoom(page)
    await shareWith(await openShare(page, name), `user2@${MAIL_DOMAIN}`)

    const colleague = await signedIn(browser, 'user2')
    await colleague.page.goto(`/shared/${friendlyId}`)
    await colleague.page.getByTestId('presentation-input').setInputFiles({
      name: 'relay.pdf',
      mimeType: 'application/pdf',
      buffer: SLIDES
    })
    await expect(colleague.page.getByTestId('presentation-name')).toHaveText(
      'relay.pdf'
    )
    await colleague.page.getByTestId('room-start').click()
    await expectInMeeting(colleague.page)
    await expect(colleague.page.getByTestId('bbb-user')).toHaveText(
      'User Two, moderator'
    )
    await expect(colleague.page.getByTestId('bbb-presentation')).toHaveText(
      `Presentation: relay.pdf (${String(SLIDES.length)} bytes)`
    )
    const [meeting] = (await bbbRoom(friendlyId)).meetings
    expect(meeting?.participants).toEqual(['User Two (moderator)'])
  }
)
