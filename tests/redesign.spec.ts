import { test, expect, type Page } from '@playwright/test'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const click = (p: Page, name: string) => button(p, name).click()
const clock = (p: Page, time: string) =>
  p.clock.setFixedTime(new Date('2026-12-31T' + time + ':00+01:00'))
const read = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('daymark-v2')!).plan)

test.beforeEach(async ({ page }) => {
  await clock(page, '10:40')
  await page.goto('/')
  await expect(page.locator('.hero h2')).toHaveText('Focus sprint')
})

test('inserting a pin while sound is playing updates the actual sprint and audio cutoff', async ({
  page,
}) => {
  await click(page, 'Add sound to focus sprints, Stillwater')
  await click(page, 'Start 25 min')
  await click(page, 'Add block')
  await page.getByLabel('Title', { exact: true }).fill('Call client')
  await page.getByLabel('Starts', { exact: true }).fill('10:45')
  await page.getByLabel('Ends', { exact: true }).fill('11:10')
  await page.getByRole('switch', { name: /Pin this time/ }).click()
  await click(page, 'Add to plan')
  await expect(page.locator('.next-pin')).toContainText('10:45 · Call client')
  await expect(page.locator('.live-timing')).toContainText('5 min left')
  await expect
    .poll(async () => (await read(page)).session.end)
    .toBe(Date.parse('2026-12-31T10:45:00+01:00'))
  await click(page, 'Focus sounds')
  await expect(page.getByText('Playing until 10:45')).toBeVisible()
  await click(page, 'Close dialog')
  await clock(page, '10:45')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.locator('.hero h2')).toHaveText('Call client')
  await expect(button(page, 'Pause sound')).toHaveCount(0)
  await page.locator('.tile.focus').click()
  await expect(button(page, 'Time protected')).toBeDisabled()
})
test('restoring one routine keeps the current settings and Insights through a reload', async ({
  page,
}) => {
  await click(page, 'Routines')
  await page.locator('.block-main').first().click()
  await page.getByLabel('Title', { exact: true }).fill('New walk')
  await click(page, 'Save changes')
  await click(page, 'Week')
  await click(page, 'Complete Breakfast')
  await click(page, 'Settings')
  await page.getByRole('switch', { name: 'Larger text' }).click()
  await page.getByText('Previous plan', { exact: true }).click()
  await click(page, 'Use previous copy')
  await page.getByLabel('What to restore').selectOption('3')
  await click(page, 'Restore selected schedule')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  const data = await read(page)
  expect(data.routine[3][0].title).toBe('Morning walk')
  expect(data.large).toBe(true)
  expect(Object.values(data.completed['2026-12-31'])).toEqual([{ kind: 'meal', offline: true }])
})
test('export reminder only appears for a changed schedule, audio labels require consent', async ({
  page,
}) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: { setActionHandler() {} },
    })
    Object.defineProperty(window, 'MediaMetadata', {
      configurable: true,
      value: class {
        constructor(values: MediaMetadataInit) {
          Object.assign(this, values)
        }
      },
    })
  })
  await click(page, 'Banner and reminders')
  await click(page, 'Lock Screen widget')
  const download = page.waitForEvent('download')
  await click(page, 'Save widget file')
  await download
  await click(page, 'Close dialog')
  await click(page, 'Add sound to focus sprints, Stillwater')
  await expect(page.locator('.widget-change')).toHaveCount(0)
  await click(page, 'Start 25 min')
  await expect(page.locator('.widget-change')).toBeVisible()
  const title = () => page.evaluate(() => navigator.mediaSession.metadata?.title)
  await expect.poll(title).toBe('Stillwater')
  await click(page, 'Banner and reminders')
  await click(page, 'Lock Screen widget')
  await expect(page.getByText(/Plan changed. Send a fresh copy/)).toBeVisible()
  const live = page.getByRole('switch', { name: /Live activity in audio controls/ })
  await live.click()
  await expect.poll(title).toBe('Focus sprint')
  await expect
    .poll(() => page.evaluate(() => navigator.mediaSession.metadata?.artist))
    .toContain('Until 11:05 · No phone')
  await live.click()
  await expect.poll(title).toBe('Stillwater')
})
test('long instructions and extra large type fit small screens', async ({ page }) => {
  await click(page, 'Banner options')
  await click(page, 'Edit block')
  await page
    .getByLabel('Title', { exact: true })
    .fill('Review the final chapter before calling the editor')
  await page
    .getByLabel('Banner message')
    .fill(
      'Read the last three pages aloud. Put the phone in the hallway, close all other windows and open the blue notebook.',
    )
  await click(page, 'Save changes')
  await click(page, 'Settings')
  await page.getByRole('switch', { name: 'Larger text' }).click()
  await click(page, 'Close dialog')
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 812 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    expect(
      await page.locator('.hero').evaluate((el) => el.clientHeight >= el.scrollHeight - 1),
    ).toBeTruthy()
    expect(
      await page
        .locator('.hero-title h2')
        .evaluate(
          (el) =>
            el.getBoundingClientRect().top >
            document.querySelector('.hero-tools')!.getBoundingClientRect().bottom,
        ),
    ).toBeTruthy()
  }
})
