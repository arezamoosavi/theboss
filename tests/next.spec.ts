import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Data } from '../src/model'

const click = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click()
const saved = (p: Page): Promise<Data> =>
  p.evaluate(
    () =>
      JSON.parse(localStorage.getItem('daymark-v2') ?? 'null')?.plan ??
      JSON.parse(localStorage.getItem('daymark-v1')!),
  )
const clock = (p: Page, time: string) => p.clock.setFixedTime(new Date('2026-12-31T' + time + '+01:00'))
const day = '2026-12-31'

test('three minutes left retains the task and cue in both views, with a matching audio deadline', async ({
  page,
}) => {
  await clock(page, '11:27:19')
  await page.goto('/mark.svg')
  await page.evaluate(
    (raw) => localStorage.setItem('daymark-v1', raw),
    readFileSync('tests/fixtures/daymark-v1.json', 'utf8'),
  )
  await page.goto('/')
  await click(page, 'Add sound to focus sprints, Stillwater')
  await click(page, 'Start 3 min')
  await expect(page.locator('.hero h2')).toHaveText('Write chapter four')
  await expect(page.locator('.hero')).toContainText('Open the draft')
  await click(page, 'Focus sounds')
  await expect(page.getByText('Playing until 11:30')).toBeVisible()
  await click(page, 'Close dialog')
  expect((await saved(page)).session?.end).toBe(+new Date('2026-12-31T10:30:00Z'))
  await page.reload()
  await click(page, 'Expand banner')
  await expect(page.locator('.immersive')).toContainText('Write chapter four')
  await expect(page.locator('.immersive')).toContainText('Open the draft')
  await click(page, 'Exit focus view')
  await clock(page, '11:30:00')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(async () => (await saved(page)).sprints?.[day]).toBe(1)
  await page.reload()
  await click(page, 'Insights')
  await expect(
    page.locator('.totals li').filter({ hasText: 'Finished focus timers' }).locator('b'),
  ).toHaveText('1')
})

test('a pinned walk and a checked meal survive a new week, even when other edits are replaced', async ({
  page,
}) => {
  await clock(page, '11:00:00')
  await page.goto('/')
  await click(page, 'Routines')
  await page.locator('.block-main').first().click()
  await page.getByLabel('Title', { exact: true }).fill('Canal before email')
  await page.getByLabel('Banner message').fill('Look up at the trees.')
  await page.getByLabel('Starts', { exact: true }).fill('07:07')
  await page.getByRole('switch', { name: /No phone/ }).click()
  await page.getByRole('switch', { name: /Pin this time/ }).click()
  await click(page, 'Save changes')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const pin = (await saved(page)).routine[3][0]
  expect(pin).toMatchObject({ title: 'Canal before email', pinned: true, offline: false, start: 427 })
  await page.locator('.block-main').nth(1).click()
  await page.getByLabel('Starts', { exact: true }).fill('07:30')
  await expect(page.getByRole('alert')).toContainText('is pinned')
  await expect(page.getByRole('button', { name: 'Save changes' })).toBeDisabled()
  await click(page, 'Close dialog')
  await click(page, 'Week')
  await click(page, 'Complete Breakfast')
  await page.locator('.block-main').nth(2).click()
  await page.getByLabel('Title', { exact: true }).fill('One quiet moment')
  await click(page, 'Save changes')
  await click(page, 'Plan my week')
  await page.getByLabel('Wake up', { exact: true }).fill('08:00')
  await click(page, 'Continue')
  await click(page, 'Preview week')
  const preview = page.getByRole('region', { name: 'Day preview' })
  await expect(preview).toContainText('One quiet moment')
  await page.getByRole('switch', { name: /Keep my edits/ }).click()
  await expect(preview).not.toContainText('One quiet moment')
  await expect(preview).toContainText('Canal before email')
  await click(page, 'Use this plan')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  const d = await saved(page)
  expect(d.routine[3].find((b) => b.id === pin.id)).toEqual(pin)
  expect(d.dates[day].find((b) => b.id === pin.id)).toEqual(pin)
  await click(page, 'Week')
  await expect(page.getByRole('button', { name: 'Undo completion of Breakfast' })).toBeVisible()
})

test('a one-tap rescue starts outside, moves the next task and can be undone after reloading', async ({
  page,
}) => {
  await clock(page, '14:30:00')
  await page.goto('/')
  await expect(page.locator('.hero.summit h2')).toHaveText('Afternoon walk')
  await page.waitForFunction(() => localStorage.getItem('daymark-v1') !== null)
  const original = await saved(page)
  await click(page, 'Rescue my day')
  await expect(page.locator('.hero')).toContainText('Walk for 10 minutes')
  await expect(page.locator('.block-main').first()).toContainText('14:40')
  await expect(page.locator('.block-main').first()).toContainText('One focused task')
  await expect(page.locator('.block-main').first()).toContainText('25 min')
  await page.reload()
  await expect(page.locator('.hero h2')).toHaveText('Step outside')
  await click(page, 'Undo rescue')
  await expect(page.locator('.hero h2')).toHaveText('Afternoon walk')
  await expect.poll(async () => (await saved(page)).rescue).toBeUndefined()
  const restored = await saved(page)
  expect(restored.dates).toEqual(original.dates)
  expect(restored.routine).toEqual(original.routine)
  await clock(page, '22:05:00')
  await page.reload()
  await click(page, 'Rescue my day')
  await expect(page.locator('.reset-strip')).toContainText('protected')
  expect((await saved(page)).dates).toEqual(original.dates)
})

test('outdoor time can stand alone and overlapping app usage is caught before saving', async ({
  page,
}) => {
  await clock(page, '14:30:00')
  await page.goto('/')
  await click(page, 'Week')
  await click(page, 'Complete Morning walk')
  await click(page, 'Insights')
  await expect(page.locator('.walked')).toHaveCount(1)
  await click(page, 'Log time')
  await page.getByLabel('Time outside in minutes').fill('42')
  await click(page, 'Save entry')
  await expect(page.locator('.big-count')).toHaveText('42 min')
  await expect.poll(async () => (await saved(page)).outside?.[day]).toBe(42)
  expect((await saved(page)).usage[day]).toBeUndefined()
  await click(page, 'Log time')
  await page.getByLabel('Total screen time in minutes').fill('60')
  for (const name of ['Maps', 'Books']) {
    await click(page, 'Add an app')
    await page.getByLabel('App name').last().fill(name)
    await page.getByLabel('Minutes', { exact: true }).last().fill('50')
  }
  await expect(page.getByRole('alert')).toContainText('overlapping')
  await expect(page.getByRole('button', { name: 'Save entry' })).toBeDisabled()
  await page.getByLabel('Minutes', { exact: true }).last().fill('10')
  await click(page, 'Save entry')
  await expect(page.getByText(/Books · 10 min/)).toBeVisible()
  await page.reload()
  await click(page, 'Insights')
  await expect(page.locator('.big-count')).toHaveText('42 min')
})

test('Light work keeps the mountains in both views and still offers the afternoon mix', async ({
  page,
}) => {
  await clock(page, '16:18:00')
  await page.goto('/')
  const hero = page.getByRole('region', { name: 'Current activity' })
  await expect(hero.getByRole('heading')).toHaveText('Light work')
  await expect(hero).toContainText('42 min left')
  await expect(hero).toHaveCSS('background-image', /\/summit\.webp/)
  await click(page, 'Expand banner')
  await expect(page.locator('.immersive')).toHaveCSS('background-image', /\/summit\.webp/)
  await click(page, 'Exit focus view')
  await click(page, 'Focus sounds')
  await expect(page.getByRole('button', { name: /Afternoon shore/ })).toBeVisible()
})

test('expanded artwork frames the hiker and restores the original time bar', async ({ page }) => {
  await clock(page, '16:21:00')
  await page.goto('/')
  await click(page, 'Expand banner')
  const view = page.locator('.immersive')
  await expect(view.locator('.focus-timing')).toContainText('15:00 – 17:00')
  await expect(view.locator('.focus-timing')).toContainText('39 min left')
  for (const [width, height] of [
    [1466, 800],
    [1024, 768],
    [393, 852],
    [320, 568],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    const frame = await view.evaluate((el) => {
      const { backgroundPositionX, backgroundSize } = getComputedStyle(el)
      // The hiker occupies 80–84% of the original 3:1 illustration.
      const size =
        backgroundSize === 'cover'
          ? Math.max(innerWidth, innerHeight * 3)
          : parseFloat(backgroundSize.split(' ')[1]) * 3
      const offset = ((innerWidth - size) * parseFloat(backgroundPositionX)) / 100
      const track = el.querySelector('.focus-track')!
      return {
        left: (offset + size * 0.8) / innerWidth,
        right: (offset + size * 0.84) / innerWidth,
        elapsed:
          track.firstElementChild!.getBoundingClientRect().width / track.getBoundingClientRect().width,
        fits: el.scrollWidth <= innerWidth && el.scrollHeight <= innerHeight,
      }
    })
    expect(frame.left).toBeGreaterThan(0.6)
    expect(frame.right).toBeLessThan(0.97)
    expect(frame.elapsed).toBeCloseTo(0.675, 3)
    expect(frame.fits).toBe(true)
  }
  await click(page, 'Exit focus view')
  await expect(page.locator('.live-timing')).toContainText('39 min left')
})

test('day and night artwork respect reduced motion and a temporary mix preserves the saved sprint sound', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const time of ['07:10', '11:00', '14:30', '18:15', '22:30']) {
    await clock(page, time + ':00')
    await page.goto('/')
    const hero = page.locator('.hero')
    await expect(hero).toHaveCSS(
      'background-image',
      time === '22:30' ? /\/night\.svg/ : /\/summit\.webp/,
    )
    expect(await hero.evaluate((e) => getComputedStyle(e, '::after').animationName)).toBe('none')
    expect(
      await hero.evaluate(async (e) => {
        const image = new Image()
        image.src = getComputedStyle(e).backgroundImage.split('"')[1]
        await image.decode()
        return image.naturalWidth
      }),
    ).toBeGreaterThan(300)
  }
  await click(page, 'Focus sounds')
  await page.locator('.focus-tracks .ember').click()
  await expect.poll(async () => (await saved(page)).sound.focusMusic).toBe('ember')
  const mix = (await saved(page)).sound
  await page.getByRole('button', { name: /Night rain/ }).click()
  await expect(page.getByText('Playing until 23:00')).toBeVisible()
  await expect(page.locator('.record strong')).toHaveText('Dusk')
  await click(page, 'Pause mix')
  await click(page, 'Resume mix')
  await click(page, 'Return to my mix')
  await expect(page.locator('.record strong')).toHaveText('Ember')
  expect((await saved(page)).sound).toEqual(mix)
})
