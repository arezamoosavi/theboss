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
