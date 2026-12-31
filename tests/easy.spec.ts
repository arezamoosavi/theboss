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

test('the mentor builds a temporary day, starts a focus timer and keeps completion credit', async ({
  page,
}) => {
  const before = await saved(page)
  await click(page, 'Easy mode')
  await expect(page.getByText('What needs to stay today?')).toBeVisible()
  await click(page, 'Continue')
  await click(page, 'Okay')
  await click(page, 'Finish something')
  await click(page, 'Use this plan')
  await expect(page.locator('.hero h2')).toHaveText('Do one small task')
  await click(page, 'Start 25 min')
  await page.reload()
  await expect(page.locator('.hero h2')).toHaveText('Do one small task')
  await click(page, 'End session')
  await click(page, 'Complete Do one small task')
  await click(page, 'Exit easy mode')
  await expect(page.locator('.hero h2')).toHaveText('Focus sprint')
  const after = await saved(page)
  expect(after.dates).toEqual(before.dates)
  expect(after.routine).toEqual(before.routine)
  expect(Object.values(after.completed['2027-01-01'])).toContainEqual({ kind: 'focus', offline: true })
  expect(await page.evaluate(() => localStorage.getItem('daymark-previous'))).toBeNull()
})

test('easy mode keeps a completed walk checked and suggests a different action when replanning', async ({
  page,
}) => {
  const planMovement = async () => {
    await click(page, 'Continue')
    await click(page, 'Low')
    await click(page, 'Get moving')
    await click(page, 'Use this plan')
  }
  await click(page, 'Easy mode')
  await planMovement()
  await click(page, 'Complete Step outside')
  const completedWalk = page
    .locator('.easy-agenda .block-item.checked')
    .getByRole('button', { name: 'Undo completion of Step outside', exact: true })
  await expect(completedWalk).toBeVisible()
  await page.reload()
  await expect(completedWalk).toBeVisible()
  await click(page, 'Replan today')
  await planMovement()
  await expect(page.locator('.hero h2')).toHaveText('Do one small task')
  await expect(agenda(page).filter({ hasText: 'Step outside' })).toHaveCount(0)
})

test('guided easy mode still gives an action on an empty day and expires at midnight', async ({
  page,
}) => {
  await click(page, 'Routines')
  await click(page, 'Clear all schedules')
  await click(page, 'Confirm clear')
  await click(page, 'Today')
  await click(page, 'Easy mode')
  await expect(page.getByText('There are no remaining commitments.')).toBeVisible()
  await click(page, 'Continue')
  await click(page, 'Low')
  await click(page, 'Get moving')
  await click(page, 'Use this plan')
  await expect(agenda(page)).toHaveCount(1)
  await expect(agenda(page).first()).toContainText('Step outside')
  await page.reload()
  await expect(agenda(page).first()).toContainText('Step outside')
  await page.clock.setFixedTime(new Date('2027-01-02T00:01:00+01:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByRole('button', { name: 'Easy mode', exact: true })).toBeVisible()
  await expect(page.getByText('Quick start')).toBeVisible()
})

test('easy mode keeps pins and works with larger text, a hidden banner and a narrow phone', async ({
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
  await expect(page.getByText(/Lunch outside · Kept/)).toBeVisible()
  await page.getByRole('switch', { name: /Dinner/ }).click()
  await click(page, 'Decide for me')
  await click(page, 'Leave today open')
  await click(page, 'Use this plan')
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
