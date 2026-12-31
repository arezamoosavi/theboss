import { test, expect, type Page } from '@playwright/test'
import { preview } from 'vite'
import AxeBuilder from '@axe-core/playwright'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const click = (page: Page, name: string) => button(page, name).click()
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Focus sprint' })).toBeVisible()
})
test('keeps schedule edits offline and resumes sessions after sleep', async ({
  page,
  context,
  browserName,
}) => {
  // Stopping the origin also tests WebKit, whose forced-offline switch can abort navigation before dispatching fetch.
  let stalled = false
  let release = () => {}
  const site = await preview({
    plugins: [
      {
        name: 'stall-recording',
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            if (!req.url?.startsWith('/audio/ember.mp3')) return next()
            stalled = true
            release = () => {
              res.writeHead(503)
              res.end()
            }
          })
        },
      },
    ],
    preview: { port: browserName === 'webkit' ? 43873 : 43872, host: '127.0.0.1', strictPort: true },
  })
  const url = site.resolvedUrls!.local[0]
  try {
    await page.goto(url)
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
    await expect.poll(() => stalled).toBe(true)
    const offline = await page.reload()
    expect(offline?.fromServiceWorker()).toBe(true)
    await expect(page.locator('.hero h2')).toHaveText('Focus sprint')
  } finally {
    release()
    await site.close()
  }
  await page.locator('.block-main').first().click()
  await page.getByLabel('Title', { exact: true }).fill('Lunch at the park')
  await click(page, 'Save changes')
  await expect(page.getByText('Lunch at the park')).toBeVisible()
  await page.locator('.tile.read').click()
  await click(page, 'Start 20 min session')
  await expect(page.locator('.hero h2')).toHaveText('Read a book')
  if (browserName === 'chromium') await context.setOffline(true)
  const response = await page.goto(url + '?cold-start')
  expect(response?.fromServiceWorker()).toBe(true)
  await page.reload()
  await expect(page.locator('.hero h2')).toHaveText('Read a book')
  await expect(page.getByText('Lunch at the park')).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-31T11:10:00Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.locator('.hero h2')).toHaveText('Lunch at the park')
})
test('allows replacing all leisure choices before previewing the week', async ({ page }) => {
  await click(page, 'Plan my week')
  await click(page, 'Continue')
  const dialog = page.getByRole('dialog')
  for (const name of ['Read', 'Movie', 'Walk']) {
    await dialog.getByRole('button', { name, exact: true }).click()
  }
  await expect(button(page, 'Preview week')).toBeDisabled()
  await dialog.getByRole('button', { name: 'Open time' }).click()
  await click(page, 'Preview week')
  await expect(page.getByRole('region', { name: 'Day preview' })).toContainText('Free time')
})
test('plans, moves, completes and restores a repeating block', async ({ page }) => {
  await click(page, 'Plan my week')
  await page.getByRole('group', { name: 'Start with a walk?' }).getByText('No').click()
  await click(page, 'Continue')
  await click(page, 'Preview week')
  await expect(page.getByText('Slow morning')).toBeVisible()
  await click(page, 'Use this plan')
  await page.locator('.block-main').first().click()
  await click(page, 'Move later')
  await expect(page.locator('.block-main').first()).toContainText('Breakfast')
  await click(page, 'Complete Breakfast')
  await page.reload()
  await click(page, 'View full day')
  await expect(button(page, 'Undo completion of Breakfast')).toBeVisible()
  await click(page, 'Week')
  await click(page, 'Use routine')
  await click(page, 'Confirm reset')
  await expect(page.locator('.block-main').first()).toContainText('Slow morning')
})
test('opens, hides and restores the banner and exports a calendar', async ({ page }) => {
  await click(page, 'Expand banner')
  await click(page, 'Exit focus view')
  await click(page, 'Banner options')
  await click(page, 'Hide banner and silence alerts')
  await page.reload()
  await click(page, 'Show banner')
  await click(page, 'Banner and reminders')
  const download = page.waitForEvent('download')
  await click(page, 'Export calendar reminders')
  expect((await download).suggestedFilename()).toBe('Daymark-reminders.ics')
})
test('edits independent rules and records a screen time entry', async ({ page }) => {
  await click(page, 'Routines')
  await click(page, 'Add')
  await page.getByLabel('Name', { exact: true }).fill('Study')
  await click(page, 'Save window')
  await page.getByRole('switch', { name: 'Enable Study' }).click()
  await click(page, 'Insights')
  await click(page, 'Log time')
  await page.getByLabel('Total screen time in minutes').fill('96')
  await click(page, 'Add an app')
  await page.getByLabel('App name').fill('Maps')
  await page.getByLabel('Minutes', { exact: true }).fill('22')
  await click(page, 'Save entry')
  await expect(page.getByText('Maps · 22 min')).toBeVisible()
  await click(page, 'Routines')
  await expect(page.getByRole('switch', { name: 'Enable Study' })).not.toBeChecked()
})
test('primary screens fit a narrow phone and pass accessibility scan', async ({ page, browserName }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 375, height: 812 })
  for (const tab of ['Today', 'Week', 'Routines', 'Insights']) {
    await click(page, tab)
    await expect(page.getByRole('heading', { name: tab, exact: true })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
    if (browserName === 'chromium') {
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(
        violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]),
        tab,
      ).toEqual([])
    }
  }
})
test('dragging changes positions while keeping the original durations', async ({ page }) => {
  await click(page, 'Week')
  const rows = page.locator('.block-item')
  await rows.first().evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.evaluate(() => document.fonts.ready)
  const first = await rows.first().locator('.grip').boundingBox()
  const second = await rows.nth(1).locator('.grip').boundingBox()
  if (!first || !second) throw new Error('Missing handles')
  await page.mouse.move(first.x + 15, first.y + 20)
  await page.mouse.down()
  await page.mouse.move(second.x + 15, second.y + 22, { steps: 10 })
  await expect(rows.first()).toHaveClass(/dragging/)
  await page.mouse.up()
  await expect(rows.first()).toContainText('Breakfast')
  await expect(rows.nth(1)).toContainText('07:30')
  await expect(rows.nth(1)).toContainText('Morning walk')
})
test('restoring a backup keeps all edits and rejects broken files', async ({ page }) => {
  await click(page, 'Complete Lunch outside')
  await click(page, 'Settings')
  const waiting = page.waitForEvent('download')
  await click(page, 'Back up')
  const backup = await (await waiting).path()
  await click(page, 'Close dialog')
  await click(page, 'Undo completion of Lunch outside')
  await click(page, 'Settings')
  const input = page.locator('input[type=file]')
  await input.setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await expect(page.getByRole('alert')).toBeVisible()
  await input.setInputFiles(backup)
  await click(page, 'Replace with backup')
  await expect(button(page, 'Undo completion of Lunch outside')).toBeVisible()
})
test('the reminder follows the current block and stays available below the banner', async ({ page }) => {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await expect(page.locator('.compact-banner')).toContainText('Focus sprint')
  await page.clock.setFixedTime(new Date('2026-12-31T12:15:00Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.locator('.compact-banner')).toContainText('Work at a café')
  await click(page, 'Current activity options')
  await click(page, 'Hide banner and silence alerts')
  await expect(page.locator('.compact-banner')).toHaveCount(0)
})
test('custom blocks and precise phone-free windows work together', async ({ page }) => {
  await click(page, 'Add block')
  await page.getByRole('combobox', { name: 'Activity' }).selectOption('custom')
  await page.getByLabel('Title', { exact: true }).fill('Practice piano')
  await page.getByLabel('Starts', { exact: true }).fill('11:00')
  await page.getByLabel('Ends', { exact: true }).fill('11:15')
  await click(page, 'Add to plan')
  await expect(page.locator('.hero h2')).toHaveText('Practice piano')
  await expect(page.locator('.hero .badge')).toHaveCount(0)
  await click(page, 'Routines')
  await click(page, 'Add')
  await page.getByLabel('Starts', { exact: true }).fill('10:50')
  await page.getByLabel('Ends', { exact: true }).fill('11:25')
  await click(page, 'Save window')
  await click(page, 'Today')
  await expect(page.locator('.hero h2')).toHaveText('Practice piano')
  await expect(page.locator('.hero .badge')).toHaveText('No phone')
})

test('tomorrow stays selected through expansion and editing across New Year', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T21:30:00Z'))
  await page.reload()
  await expect(page.locator('.evening')).toBeVisible()
  await click(page, 'View full day')
  await expect(page.getByText('Jan 1, 2027')).toBeVisible()
  await page.locator('.block-main').first().click()
  await page.getByLabel('Title', { exact: true }).fill('New Year walk')
  await click(page, 'Save changes')
  await page.reload()
  await expect(page.locator('.block-main').first()).toContainText('New Year walk')
  await click(page, 'Week')
  await expect(page.locator('.block-main').first()).toContainText('Morning walk')
})
test('one-tap focus fits large text and a hidden banner stays hidden through sessions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await click(page, 'Settings')
  await page.getByRole('switch', { name: 'Larger text' }).click()
  await click(page, 'Close dialog')
  await expect(button(page, 'Start 25 min')).toBeInViewport({ ratio: 1 })
  await click(page, 'Start 25 min')
  await expect(button(page, 'End session')).toBeVisible()
  await click(page, 'End session')
  await click(page, 'Banner options')
  await click(page, 'Hide banner and silence alerts')
  await page.locator('.tile.read').click()
  await click(page, 'Start 20 min session')
  await page.reload()
  await expect(page.locator('.hero')).toHaveCount(0)
  await click(page, 'End session')
  await expect(button(page, 'Show banner')).toBeVisible()
})
test('session takes precedence through a block transition and resumes the remaining plan', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-31T10:50:00Z'))
  await page.locator('.tile.read').click()
  await click(page, 'Start 20 min session')
  const next = page.locator('.block-main').first()
  await expect(next).toContainText('12:10')
  await expect(next).toContainText('Lunch outside')
  await expect(page.locator('.sr-only')).toHaveText('Read a book. No phone.')
  await click(page, 'View full day')
  await expect(page.locator('.now-tag')).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2026-12-31T11:05:00Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.locator('.now-tag')).toHaveCount(0)
  await click(page, 'End session')
  await expect(page.locator('.hero h2')).toHaveText('Lunch outside')
  await expect(page.locator('.block-item:has(.now-tag)')).toContainText('Lunch outside')
})
test('a failed restore keeps the original plan and the pending backup for retry', async ({ page }) => {
  // The initial save acquires a Web Lock after the first render.
  await page.waitForFunction(() => localStorage.getItem('daymark-v1') !== null)
  const backup = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('daymark-v1')!)
    d.banner = false
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
    return JSON.stringify(d)
  })
  const load = async () => {
    await click(page, 'Settings')
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
    await click(page, 'Replace with backup')
  }
  await load()
  await expect(page.getByRole('alert')).toContainText('Your plan hasn’t changed')
  await expect(button(page, 'Retry restore')).toBeVisible()
  await expect(page.getByText('Backup restored')).toHaveCount(0)
  await expect(page.locator('.hero')).toBeVisible()
  await page.reload()
  await expect(page.locator('.hero')).toBeVisible()
  await load()
  await expect(button(page, 'Show banner')).toBeVisible()
})
