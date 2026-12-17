import { expect, test, type Browser, type Page } from '@playwright/test'

import {
  closeAll,
  closeRoom,
  createRoom,
  expectInMeeting,
  guestPage,
  joinAudio,
  moreAction,
  roomRow,
  signedIn,
  startButton,
  startMeeting,
  uniqueName
} from './helpers'
import { bbbRoom } from './standIns'
import { MAIL_DOMAIN } from './target'

test.afterEach(closeAll)

/**
 * A guest who comes before the meeting waits for it, then joins on their
 * own once the owner starts it.
 */
async function startWithWaitingGuest(browser: Browser) {
  const { context, page } = await signedIn(browser, 'user1')
  const name = uniqueName('Standup')
  const friendlyId = await createRoom(page, name)

  const guest = await guestPage(browser)
  await guest.goto(`/rooms/${friendlyId}/join`)
  await expect(guest.getByTestId('room-name')).toHaveText(name)
  await guest.getByLabel('Your name').fill('Ada Guest')
  await guest.getByRole('button', { name: 'Join meeting' }).click()
  await expect(guest.getByTestId('waiting')).toBeVisible()

  await closeRoom(page)
  await startMeeting(page, name)
  await expectInMeeting(page)
  await page.screenshot({ path: 'results/meeting-owner.png' })

  // The guest joins on their own once the meeting runs
  await expectInMeeting(guest)
  return { context, page, guest, friendlyId, name }
}

test(
  'the owner starts a meeting and a guest joins it from the link',
  { tag: '@workplace' },
  async ({ browser }) => {
    const { page, guest } = await startWithWaitingGuest(browser)
    // Audio goes through LiveKit
    await joinAudio(page)
    await joinAudio(guest)
    for (const who of [page, guest]) {
      await expect(who.getByText('Ada Guest').first()).toBeVisible()
      await expect(who.getByText('User One').first()).toBeVisible()
    }
    await guest.screenshot({ path: 'results/meeting-guest.png' })
  }
)

/** The banner of a room in progress, above every view. */
const liveRoom = (page: Page, name: string) =>
  page.getByTestId('live-room').filter({ hasText: name })

/** The participants BBB shows, in any order: the guest may come in first. */
async function expectParticipants(page: Page, names: string[]) {
  const items = page.getByTestId('bbb-participants').getByRole('listitem')
  await expect
    .poll(async () => (await items.allTextContents()).sort())
    .toEqual([...names].sort())
}

test(
  'the owner starts a meeting, a guest joins it from the link, the end reaches the app',
  { tag: '@stack' },
  async ({ browser }) => {
    const { context, page, guest, friendlyId, name } =
      await startWithWaitingGuest(browser)
    // BBB has them both, the owner as moderator, under the names the app gave
    await expect(page.getByTestId('bbb-user')).toHaveText('User One, moderator')
    await expect(guest.getByTestId('bbb-user')).toHaveText('Ada Guest, viewer')
    for (const who of [page, guest])
      await expectParticipants(who, ['User One (moderator)', 'Ada Guest'])

    // The app shows the meeting as running, and its banner the participants
    // BBB counts
    const room = await context.newPage()
    await room.goto('/')
    await expect(roomRow(room, name)).toContainText('In progress')
    await expect(liveRoom(room, name)).toContainText('2 participants')
    await expect(startButton(room, name)).toHaveAccessibleName(`Join ${name}`)

    // A phone shows the whole banner too: nothing of it is cut
    const desktop = room.viewportSize()
    await room.setViewportSize({ width: 390, height: 844 })
    const banner = liveRoom(room, name)
    for (const part of [
      banner.getByText(name, { exact: true }),
      banner.getByRole('button', { name: `Copy link ${name}` }),
      banner.getByRole('button', { name: `Join ${name}` }),
      banner.getByRole('button', { name: `Hide ${name}` })
    ])
      await expect(part).toBeInViewport({ ratio: 1 })
    if (desktop) await room.setViewportSize(desktop)

    // Ending it calls meeting_ended: BBB sends everyone back to the app
    await page.getByRole('button', { name: 'End meeting' }).click()
    for (const who of [page, guest])
      await expect(who).toHaveURL(new RegExp(`/rooms/${friendlyId}/join$`))
    expect((await bbbRoom(friendlyId)).meetings).toEqual([])
    await room.reload()
    await expect(startButton(room, name)).toHaveAccessibleName(`Start ${name}`)
    await expect(liveRoom(room, name)).toHaveCount(0)
  }
)

test('a colleague hides the banner of a shared room in progress in a browser, and joins from another', async ({
  browser
}) => {
  const { page } = await signedIn(browser, 'user1')
  const name = uniqueName('Committee')
  await createRoom(page, name)
  await closeRoom(page)
  await moreAction(roomRow(page, name), 'Share')
  const dialog = page.getByRole('dialog')
  const search = dialog.getByRole('combobox', { name: 'Add people' })
  await search.fill(`user2@${MAIL_DOMAIN}`)
  await search.press('Enter')
  await dialog.getByRole('button', { name: 'Send', exact: true }).click()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await startMeeting(page, name)
  await expectInMeeting(page)

  // The banner shows it on every view, the recordings too
  const colleague = await signedIn(browser, 'user2')
  await colleague.page.getByRole('link', { name: 'Recordings' }).click()
  const banner = liveRoom(colleague.page, name)
  await expect(banner).toContainText(name)
  // Its icon, its name, its count and its buttons share one centre line,
  // the name 12px from the icon and the rest 16px from one another: for a
  // button without text, its icon counts
  const { centres, gaps } = await banner
    .getByTestId('live-room-line')
    .evaluate(line => {
      const items = [...line.children].flatMap(item =>
        item.matches('[data-testid=live-room-name]') ? [...item.children] : item
      )
      const drawn = items.map(item =>
        (item.tagName === 'BUTTON' && item.textContent === ''
          ? (item.querySelector('svg') ?? item)
          : item
        ).getBoundingClientRect()
      )
      return {
        centres: drawn.map(box => box.top + box.height / 2),
        gaps: drawn
          .slice(1)
          .map((box, index) => box.left - (drawn[index]?.right ?? 0))
      }
    })
  expect(Math.max(...centres) - Math.min(...centres)).toBeLessThan(1)
  expect(gaps.map(gap => Math.round(gap))).toEqual([12, 16, 16, 16])

  // Hidden from its cross, it leaves the other tab of this browser too, and
  // stays hidden on a page loaded again: the list of rooms still has the
  // room, to join
  const tab = await colleague.context.newPage()
  await tab.goto('/')
  await expect(liveRoom(tab, name)).toBeVisible()
  await banner.getByRole('button', { name: `Hide ${name}` }).click()
  await expect(banner).toHaveCount(0)
  await expect(liveRoom(tab, name)).toHaveCount(0)
  await colleague.page.goto('/')
  await expect(startButton(colleague.page, name)).toHaveAccessibleName(
    `Join ${name}`
  )
  await expect(liveRoom(colleague.page, name)).toHaveCount(0)

  // Another browser shows it
  const elsewhere = await signedIn(browser, 'user2')
  await liveRoom(elsewhere.page, name)
    .getByRole('button', { name: `Join ${name}` })
    .click()
  await expectInMeeting(elsewhere.page)
})
