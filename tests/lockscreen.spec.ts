import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'

const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const source = readFileSync('src/lockscreen/Daymark.js', 'utf8')
const fixture = readFileSync('tests/fixtures/daymark-v1.json', 'utf8')

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T10:27:00Z'))
  await page.goto('/mark.svg')
  await page.evaluate((raw) => localStorage.setItem('daymark-v1', raw), fixture)
  await page.goto('/')
  await click(page, 'Banner and reminders')
  await click(page, 'Lock Screen widget')
})

test('setup on a small phone previews the banner and saves just the widget plan', async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 320, height: 680 })
  const preview = page.getByRole('region', { name: 'Lock Screen preview' })
  await expect(preview).toContainText('Write chapter four')
  await expect(preview).toContainText('No phone · Until 11:30')
  await expect(preview).not.toContainText('Open the draft')
  const download = page.waitForEvent('download')
  await click(page, 'Save widget file')
  const file = await download
  expect(file.suggestedFilename()).toBe('Daymark-widget.txt')
  const raw = readFileSync(await file.path(), 'utf8')
  expect(raw).not.toMatch(/Open the draft|custom-focus|custom-walk|usage|prefs/)
  expect(JSON.parse(raw)).toMatchObject({ format: 'daymark-widget-1' })
  await page.getByRole('switch', { name: /Include banner messages/ }).click()
  await expect(preview).toContainText('Open the draft')
  await page.getByText('Set up on iPhone', { exact: true }).click()
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }),
  )
  await click(page, 'Copy widget code')
  await expect(page.getByLabel('Copy this code manually')).toHaveValue(source)
  expect(await page.locator('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth)).toBeTruthy()
  if (browserName === 'chromium') {
    const result = await new AxeBuilder({ page }).include('dialog').analyze()
    expect(result.violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual([])
  }
})

test('the explicit share action can include cues, while the copied helper has no plan data', async ({
  page,
}) => {
  await page.evaluate(() => {
    Object.defineProperties(navigator, {
      clipboard: {
        value: {
          writeText: async (value: string) => {
            ;(window as any).copied = value
          },
        },
        configurable: true,
      },
      canShare: { value: () => true, configurable: true },
      share: {
        value: async ({ files }: ShareData) => {
          ;(window as any).shared = await files![0].text()
        },
        configurable: true,
      },
    })
  })
  await page.getByText('Set up on iPhone', { exact: true }).click()
  await click(page, 'Copy widget code')
  expect(await page.evaluate(() => (window as any).copied)).toBe(source)
  expect(source).not.toContain('Write chapter four')
  await page.getByRole('switch', { name: /Include banner messages/ }).click()
  await click(page, 'Share widget plan')
  await expect(page.getByText(/Check the preview in Scriptable/)).toBeVisible()
  const raw = await page.evaluate(() => (window as any).shared)
  expect(raw).toContain('Open the draft')
  expect(raw).not.toContain('custom-focus')
  await page.clock.setFixedTime(new Date('2026-12-31T10:31:00Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.locator('.widget-preview')).toContainText('Free time')
})

test('iPhone setup is opt-in and shares alert choices with the widget export', async ({
  page,
  browserName,
}) => {
  await click(page, 'Close dialog')
  await click(page, 'Banner and reminders')
  await click(page, 'iPhone alerts')
  const menu = page.getByRole('combobox', { name: /iPhone alerts|Remind me about/ })
  await expect(menu).toHaveValue('off')
  await menu.selectOption('both')
  await expect(page.locator('.alert-list')).toContainText('Coming up')
  await page.getByRole('switch', { name: /Lock Screen countdown/ }).click()
  if (browserName === 'chromium') {
    const result = await new AxeBuilder({ page }).include('dialog').analyze()
    expect(result.violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual([])
  }
  const download = page.waitForEvent('download')
  await click(page, 'Save iPhone file')
  const plan = JSON.parse(readFileSync(await (await download).path(), 'utf8'))
  expect(plan.countdown).toBe(true)
  expect(plan.alerts.length).toBeGreaterThan(0)
  expect(plan.alerts.every((alert: { at: number }) => alert.at > plan.created)).toBe(true)
  expect(JSON.stringify(plan.alerts)).not.toMatch(/Open the draft|Quiet mornings|custom-focus/)
  await page.reload()
  await click(page, 'Banner and reminders')
  await click(page, 'Lock Screen widget')
  await expect(menu).toHaveValue('both')
  await expect(page.locator('.widget-preview').getByRole('timer')).toHaveText('03:00')
  await menu.selectOption('off')
  await expect(page.getByText(/Plan changed. Send a fresh copy/)).toBeVisible()
})

test('phone-free timer tracks real time through resume, expand and opt-out', async ({ page }) => {
  await click(page, 'Close dialog')
  const clock = page.locator('.hero').getByRole('timer')
  await expect(clock).toHaveText('03:00')
  await click(page, 'Expand banner')
  await page.clock.setFixedTime(new Date('2026-12-31T10:29:31Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(clock).toHaveText('00:29')
  await click(page, 'Exit focus view')
  await click(page, 'Banner and reminders')
  await page.getByRole('switch', { name: /Phone-free countdown/ }).click()
  await page.reload()
  await expect(page.locator('.hero .badge')).toHaveText('No phone')
  await expect(clock).toHaveCount(0)
  await click(page, 'Banner and reminders')
  await page.getByRole('switch', { name: /Phone-free countdown/ }).click()
  await click(page, 'Close dialog')
  await expect(clock).toHaveText('00:29')
  await page.clock.setFixedTime(new Date('2026-12-31T10:30:00Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(clock).toHaveCount(0)
})

test('a running app announces a new window during offline focus once and avoids gap alerts', async ({
  page,
}) => {
  const plan = JSON.parse(fixture)
  plan.windows = [
    { id: 'one', title: 'Private', enabled: true, start: 688, end: 689, days: [3] },
    { id: 'two', title: 'Private', enabled: true, start: 689, end: 690, days: [3] },
  ]
  await page.goto('/mark.svg')
  await page.evaluate((plan) => {
    localStorage.clear()
    localStorage.setItem('daymark-v1', JSON.stringify(plan))
  }, plan)
  await page.goto('/')
  await page.evaluate(() => {
    const calls: string[] = []
    Object.defineProperty(window, 'testCalls', { value: calls })
    Object.defineProperty(window, 'Notification', { value: { permission: 'granted' } })
    Object.defineProperty(navigator.serviceWorker, 'getRegistration', {
      value: async () => ({
        active: true,
        showNotification: async (title: string, params: { body: string }) =>
          calls.push(title + ' ' + params.body),
      }),
    })
  })
  const notices = () => page.evaluate(() => (window as any).testCalls)
  await click(page, 'Banner and reminders')
  await page.getByRole('switch', { name: /Device notifications/ }).click()
  await expect(page.getByText(/Test sent/)).toBeVisible()
  await click(page, 'Close dialog')
  for (const time of ['10:28:01', '10:29:04', '10:30:01']) {
    await page.clock.setFixedTime(new Date('2026-12-31T' + time + 'Z'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    if (time === '10:28:01') await expect.poll(notices).toHaveLength(2)
  }
  await expect(page.locator('.hero h2')).toHaveText('Free time')
  expect(await notices()).toEqual(
    Array(2).fill('Write chapter four · No phone Open the draft Phone-free until 11:30.'),
  )
})
