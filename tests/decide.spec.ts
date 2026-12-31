import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
const saved = (p: Page) => p.evaluate(() => JSON.parse(localStorage.getItem('daymark-v2')!).plan)

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T11:00:00+01:00'))
  await page.goto('/')
  await page.waitForFunction(() => !!localStorage.getItem('daymark-v2'))
})

test('a decision has a first step and a temporary timer, leaving the full agenda intact', async ({
  page,
}) => {
  const before = await saved(page)
  await click(page, 'Help me decide')
  await click(page, 'Focus at home')
  await click(page, 'Work at a café')
  await click(page, 'Continue')
  await expect(page.getByText('Where would you work better?')).toBeVisible()
  await click(page, 'At home')
  await expect(page.locator('.decision-result')).toContainText('Open the task')
  await click(page, 'Try another')
  await expect(page.locator('.decision-result')).toContainText('Work at a café')
  await click(page, 'Try another')
  await page.getByRole('dialog').getByRole('button', { name: 'Start 25 min' }).click()
  await expect(page.locator('.hero h2')).toHaveText('Focus at home')
  await page.reload()
  await expect(page.locator('.hero h2')).toHaveText('Focus at home')
  await click(page, 'Help me decide')
  await expect(page.getByText(/Finish or end the running timer/)).toBeVisible()
  await click(page, 'Go for a run')
  await click(page, 'Pick for me')
  await expect(page.locator('.decision-result')).toContainText('For later')
  await expect(page.locator('dialog').getByRole('button', { name: /^Start / })).toHaveCount(0)
  await click(page, 'Back to today')
  await click(page, 'End session')
  await expect(page.locator('.hero h2')).toHaveText('Focus sprint')
  const after = await saved(page)
  expect(after.routine).toEqual(before.routine)
  expect(after.dates).toEqual(before.dates)
  expect(after.done).toEqual(before.done)
})

test('custom options get questions even when their meaning is unknown, with an accessible way out', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await click(page, 'Help me decide')
  for (const title of ['Mend the blue shirt', 'Repot the basil']) {
    await page.getByLabel('Your option', { exact: true }).fill(title)
    await click(page, 'Add option')
  }
  await click(page, 'Continue')
  await expect(page.getByText('Would one be harder to do later?')).toBeVisible()
  await click(page, 'No rush')
  await click(page, 'Repot the basil')
  await expect(page.locator('.decision-result')).toContainText('Repot the basil')
  await expect(
    page.locator('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).resolves.toBeTruthy()
  if (browserName === 'chromium')
    expect((await new AxeBuilder({ page }).include('dialog').analyze()).violations).toEqual([])
  await click(page, 'Edit options')
  await click(page, 'Close dialog')
  expect((await saved(page)).session).toBeNull()
})

test('evening choices change the questions and work in Easy mode', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T19:00:00+01:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await click(page, 'Easy mode')
  await click(page, 'Continue')
  await click(page, 'Okay')
  await click(page, 'Get moving')
  await click(page, 'Use this plan')
  await click(page, 'Help me decide')
  await click(page, 'Watch a movie at home')
  await click(page, 'Go to the cinema')
  await click(page, 'Go to a party')
  await click(page, 'Continue')
  await click(page, 'Unwind')
  await click(page, 'Out and about')
  await expect(page.locator('.decision-result')).toContainText('Go to the cinema')
  await page.getByRole('dialog').getByRole('button', { name: 'Start 25 min' }).click()
  await expect(page.locator('.hero h2')).toHaveText('Go to the cinema')
  await click(page, 'End session')
  await expect(page.getByRole('button', { name: 'Exit easy mode' })).toBeVisible()
})

test('finishing a walk gives credit without checking off the underlying task', async ({ page }) => {
  const before = await saved(page)
  await click(page, 'Help me decide')
  await page.getByLabel('Your option', { exact: true }).fill('Walk by the canal')
  await click(page, 'Add option')
  await click(page, 'Pick for me')
  await click(page, 'Start 15 min')
  await click(page, 'Complete current activity, Walk by the canal')
  await expect(page.locator('.hero h2')).toHaveText('Focus sprint')
  await page.reload()
  const after = await saved(page)
  expect(after.session).toBeNull()
  expect(Object.values(after.completed['2026-12-31'])).toEqual([{ kind: 'walk', offline: true }])
  expect(after.routine).toEqual(before.routine)
})
