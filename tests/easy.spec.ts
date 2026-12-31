import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
const saved = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('daymark-v2')!).plan)
const agenda = (p: Page) => p.locator('.agenda .block-main')
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T11:00:00+01:00'))
  await page.goto('/')
  await page.waitForFunction(() => !!localStorage.getItem('daymark-v2'))
})

test('one tap gives today three essentials, open time and a reversible switch without a plan edit', async ({
  page,
}) => {
  const before = await saved(page)
  await click(page, 'Easy mode')
  await expect(page.locator('.hero')).toContainText('25 min left')
  await expect(agenda(page)).toHaveCount(3)
  await expect(agenda(page).nth(1)).toContainText('15 min')
  await expect(agenda(page).nth(2)).toContainText('Go to the gym')
  await expect(page.getByText('Quick start')).toHaveCount(0)
  await click(page, 'Week')
  await expect(page.locator('.block-main')).toHaveCount(3)
  await page.locator('.block-main').first().click()
  await expect(page.getByLabel('Starts', { exact: true })).toHaveValue('10:30')
  await expect(page.getByLabel('Ends', { exact: true })).toHaveValue('12:00')
  await click(page, 'Close dialog')
  await click(page, 'Edit full day')
  await expect(page.locator('.block-main')).toHaveCount(before.routine[4].length)
  await click(page, 'Today')
  await click(page, 'Leave today open')
  await page.reload()
  await expect(page.locator('.hero h2')).toHaveText('Free time')
  await expect(agenda(page)).toHaveCount(0)
  await expect(page.getByText('The rest of today is open')).toBeVisible()
  await click(page, 'Show essentials')
  await expect(agenda(page)).toHaveCount(3)
  await click(page, 'Exit easy mode')
  await expect(page.locator('.hero')).toContainText('1 hr left')
  await expect(page.getByText('Quick start')).toBeVisible()
  const after = await saved(page)
  expect(after.dates).toEqual(before.dates)
  expect(after.routine).toEqual(before.routine)
  expect(await page.evaluate(() => localStorage.getItem('daymark-previous'))).toBeNull()
})

test('easy mode keeps completions through reload and expires at local midnight', async ({ page }) => {
  await click(page, 'Easy mode')
  await click(page, 'Complete Focus sprint')
  await expect(agenda(page)).toHaveCount(2)
  await page.reload()
  await expect(agenda(page)).toHaveCount(2)
  await expect(page.locator('.hero h2')).toHaveText('Free time')
  await click(page, 'Exit easy mode')
  await click(page, 'View full day')
  await expect(page.getByRole('button', { name: 'Undo completion of Focus sprint' })).toBeVisible()
  await click(page, 'Easy mode')
  await click(page, 'Leave today open')
  await page.clock.setFixedTime(new Date('2027-01-02T00:01:00+01:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('button', { name: 'Easy mode', exact: true })).toBeVisible()
  await expect(page.getByText('Quick start')).toBeVisible()
  await expect(agenda(page).first()).toContainText('Morning walk')
})

test('easy mode works with pins, larger text, a hidden banner and a narrow phone', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await click(page, 'Week')
  await page.locator('.block-main').filter({ hasText: 'Lunch outside' }).click()
  await page.getByRole('switch', { name: /Pin this time/ }).click()
  await click(page, 'Save changes')
  await click(page, 'Today')
  await click(page, 'Banner options')
  await click(page, 'Hide banner and silence alerts')
  await click(page, 'Settings')
  await page.getByRole('switch', { name: 'Larger text' }).click()
  await click(page, 'Close dialog')
  await click(page, 'Easy mode')
  await click(page, 'Keep pins only')
  await expect(agenda(page)).toHaveCount(1)
  await expect(agenda(page).first()).toContainText('Lunch outside')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  if (browserName === 'chromium') {
    const results = await new AxeBuilder({ page }).include('.today-layout').analyze()
    expect(results.violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary])).toEqual(
      [],
    )
  }
})
