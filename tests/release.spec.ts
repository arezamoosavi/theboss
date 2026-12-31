import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { preview } from 'vite'

const fixture = readFileSync('tests/fixtures/daymark-v1.json', 'utf8')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const saved = (page: Page) => page.evaluate(() => localStorage.getItem('daymark-v1'))
const fullPlan = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('daymark-v2') ?? 'null')?.plan ??
      JSON.parse(localStorage.getItem('daymark-v1')!),
  )
const setTime = (page: Page) => page.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'))
async function seed(page: Page, raw: string) {
  await setTime(page)
  await page.goto('/mark.svg')
  await page.evaluate((value) => localStorage.setItem('daymark-v1', value), raw)
  await page.goto('/')
}

const build = readFileSync('dist/index.html', 'utf8').match(
  /name="daymark-release" content="([^"]+)"/,
)![1]
const priorBuild = '0000000000000000'
function releaseServer(browserName: string, old: boolean, previous?: string) {
  const port = browserName === 'webkit' ? 43875 : 43874
  return preview({
    build: { outDir: old && previous ? previous : 'dist' },
    preview: { host: '127.0.0.1', port, strictPort: true },
    plugins: [
      {
        name: 'prior-worker',
        configurePreviewServer(server) {
          if (!old || previous) return
          const html = readFileSync('dist/index.html', 'utf8').replace(build, priorBuild)
          const worker = readFileSync('dist/sw.js', 'utf8').replaceAll(build, priorBuild)
          server.middlewares.use((req, res, next) => {
            if (!['/', '/index.html', '/sw.js'].includes(req.url!)) return next()
            const script = req.url === '/sw.js'
            res.setHeader('Content-Type', script ? 'text/javascript' : 'text/html')
            res.setHeader('Cache-Control', 'no-store')
            res.end(script ? worker : html)
          })
        },
      },
    ],
  })
}

// Optionally test an actual earlier dist. Without it, start with a distinct worker
// cache generation and use the frozen legacy fixture in the test below.
test('a production worker upgrade preserves edited weekly and single-date tasks', async ({
  page,
  browserName,
}) => {
  test.setTimeout(45000)
  const previous = process.env.DAYMARK_PREVIOUS_BUILD
  const serve = (old: boolean) => releaseServer(browserName, old, previous)
  let server = await serve(true)
  const url = server.resolvedUrls!.local[0]
  try {
    await setTime(page)
    await page.goto(url)
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
    const oldKeys = await page.evaluate(() => caches.keys())
    const oldCore = oldKeys.find((k) => k.startsWith('daymark-core-'))
    expect(oldCore).toBeTruthy()
    await button(page, 'Routines').click()
    await page.locator('.block-main').first().click()
    await page.getByLabel('Title', { exact: true }).fill('Outside before email')
    await page.getByLabel('Banner message').fill('Walk along the water')
    await page.getByLabel('Starts', { exact: true }).fill('07:07')
    await page.getByRole('switch', { name: /No phone/ }).click()
    await button(page, 'Save changes').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await button(page, 'Week').click()
    await page.locator('.block-main').nth(1).click()
    await page.getByLabel('Title', { exact: true }).fill('Breakfast with a friend')
    await button(page, 'Save changes').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await button(page, 'Complete Breakfast with a friend').click()
    await expect.poll(async () => JSON.parse((await saved(page))!).done['2026-12-31']?.length).toBe(1)
    const before = await fullPlan(page)
    expect(before.routine[3][0]).toMatchObject({
      title: 'Outside before email',
      start: 427,
      offline: false,
      message: 'Walk along the water',
    })
    expect(before.dates['2026-12-31'][1].title).toBe('Breakfast with a friend')
    await server.close()
    server = await serve(false)
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.ready).update()
    })
    // Do not close this tab to unblock a waiting worker. Older clients need
    // one refresh once the new worker has taken control.
    if (!previous)
      await expect(page.locator('meta[name=daymark-release]')).toHaveAttribute('content', build)
    await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain(oldCore)
    const response = await page.reload()
    expect(response?.fromServiceWorker()).toBe(true)
    await expect(page.locator('meta[name=daymark-release]')).toHaveAttribute('content', build)
    await button(page, 'Week').click()
    await expect(button(page, 'Undo completion of Breakfast with a friend')).toBeVisible()
    await button(page, 'Routines').click()
    await expect(page.locator('.block-main').first()).toContainText('Outside before email')
    const after = await fullPlan(page)
    const snapshot = await page.evaluate(() => localStorage.getItem('daymark-before-update'))
    expect(JSON.parse(snapshot!)).toEqual(before)
    for (const field of ['prefs', 'routine', 'dates', 'hours', 'windows', 'done', 'sound'])
      expect(after[field]).toEqual(before[field])
  } finally {
    await server.close()
  }
})

test('an online refresh gets the new HTML on the first request with the previous worker active', async ({
  page,
  browserName,
}) => {
  let server = await releaseServer(browserName, true)
  try {
    await page.goto(server.resolvedUrls!.local[0])
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
    await expect(page.locator('meta[name=daymark-release]')).toHaveAttribute('content', priorBuild)
    await server.close()
    server = await releaseServer(browserName, false)
    const response = await page.reload()
    expect(response?.fromServiceWorker()).toBe(true)
    expect(await response?.text()).toContain('name="daymark-release" content="' + build + '"')
    await expect(page.locator('meta[name=daymark-release]')).toHaveAttribute('content', build)
  } finally {
    await server.close()
  }
})

test('reconnecting updates an open app only after an in-progress edit is saved', async ({
  page,
  browserName,
}) => {
  let server = await releaseServer(browserName, true)
  try {
    await setTime(page)
    await page.goto(server.resolvedUrls!.local[0])
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
    await button(page, 'Routines').click()
    await page.locator('.block-main').first().click()
    const title = page.getByLabel('Title', { exact: true })
    await title.fill('Draft during release')
    await server.close()
    server = await releaseServer(browserName, false)
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect
      .poll(() => page.evaluate(() => caches.keys()))
      .not.toContain('daymark-core-' + priorBuild)
    await expect(title).toHaveValue('Draft during release')
    await expect(page.locator('meta[name=daymark-release]')).toHaveAttribute('content', priorBuild)
    await button(page, 'Save changes').click()
    await expect(page.locator('meta[name=daymark-release]')).toHaveAttribute('content', build)
    await button(page, 'Routines').click()
    await expect(page.locator('.block-main').first()).toContainText('Draft during release')
    await button(page, 'Settings').click()
    await expect(page.getByText('Build ' + build)).toBeVisible()
  } finally {
    await server.close()
  }
})

test('old device data opens without an initial write and survives the first save', async ({ page }) => {
  await seed(page, fixture)
  await expect(page.locator('.hero h2')).toHaveText('Write chapter four')
  expect(await saved(page)).toEqual(fixture)
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('daymark-before-update')))
    .toEqual(fixture)
  await button(page, 'Settings').click()
  await page.getByRole('switch', { name: 'Larger text' }).click()
  await expect.poll(async () => JSON.parse((await saved(page))!).large).toBe(true)
  await page.reload()
  await expect(page.locator('.hero h2')).toHaveText('Write chapter four')
  expect(JSON.parse((await saved(page))!)).toMatchObject({ ...JSON.parse(fixture), large: true })
})

test('an unsupported plan opens recovery and can be downloaded intact', async ({ page }) => {
  const future = JSON.stringify({ ...JSON.parse(fixture), version: 99 })
  await seed(page, future)
  await expect(page.getByRole('alert')).toContainText('Automatic saving is off')
  await expect(page.locator('.hero')).toHaveCount(0)
  const download = page.waitForEvent('download')
  await button(page, 'Back up').click()
  expect(readFileSync(await (await download).path(), 'utf8')).toBe(future)
  expect(await saved(page)).toBe(future)
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'plan.json', mimeType: 'application/json', buffer: Buffer.from(fixture) })
  await button(page, 'Replace with backup').click()
  await expect(page.locator('.hero h2')).toHaveText('Write chapter four')
  expect(await page.evaluate(() => localStorage.getItem('daymark-protected'))).toBe(future)
})

test('a suspended tab cannot overwrite a newer record after missing a storage event', async ({
  page,
}) => {
  await seed(page, fixture)
  await button(page, 'Routines').click()
  await page.locator('.block-main').first().click()
  await page.getByLabel('Title', { exact: true }).fill('Stale edit')
  // Simulate the event not being delivered until after the save attempt.
  const newer = await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('daymark-v1')!)
    d.routine[3][0].title = 'Newer edit'
    localStorage.setItem('daymark-v1', JSON.stringify(d))
    return JSON.stringify(d)
  })
  await button(page, 'Save changes').click()
  await expect(page.getByRole('alert')).toContainText('Saving paused')
  expect(await saved(page)).toBe(newer)
  await page.reload()
  await button(page, 'Routines').click()
  await expect(page.locator('.block-main').first()).toContainText('Newer edit')
})

test('the previous copy survives a reload and restores only with confirmation', async ({ page }) => {
  await seed(page, fixture)
  await button(page, 'Routines').click()
  await page.locator('.block-main').first().click()
  await page.getByLabel('Title', { exact: true }).fill('New walk')
  await button(page, 'Save changes').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await button(page, 'Settings').click()
  await page.getByText('Previous plan', { exact: true }).click()
  await button(page, 'Use previous copy').click()
  await expect(button(page, 'Replace with backup')).toBeVisible()
  expect(JSON.parse((await saved(page))!).routine[3][0].title).toBe('New walk')
  await button(page, 'Replace with backup').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await button(page, 'Routines').click()
  await expect(page.locator('.block-main').first()).toContainText('Walk to the canal')
})

test('reloading before a queued save runs keeps the edit on this device', async ({ page }) => {
  await seed(page, fixture)
  await button(page, 'Routines').click()
  await page.locator('.block-main').first().click()
  await page.getByLabel('Title', { exact: true }).fill('Walk before breakfast')
  // Hold a lock until navigation to make this race deterministic.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        void navigator.locks.request('daymark-v1', () => new Promise<void>(() => resolve()))
      }),
  )
  await button(page, 'Save changes').click()
  await page.reload()
  await button(page, 'Routines').click()
  await expect(page.locator('.block-main').first()).toContainText('Walk before breakfast')
  expect(await page.evaluate(() => localStorage.getItem('daymark-before-update'))).toEqual(fixture)
})

test('a later update remains recoverable after more edits', async ({ page }) => {
  await seed(page, fixture)
  await button(page, 'Routines').click()
  for (const title of ['Walk with coffee', 'Walk in the park']) {
    await page.locator('.block-main').first().click()
    await page.getByLabel('Title', { exact: true }).fill(title)
    await button(page, 'Save changes').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  }
  await page.reload()
  await button(page, 'Settings').click()
  await page.getByText('Before last update', { exact: true }).click()
  await button(page, 'Use pre-update copy').click()
  await expect(button(page, 'Replace with backup')).toBeInViewport()
  expect(JSON.parse((await saved(page))!).routine[3][0].title).toBe('Walk in the park')
  await button(page, 'Replace with backup').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await button(page, 'Routines').click()
  await expect(page.locator('.block-main').first()).toContainText('Walk to the canal')
})
