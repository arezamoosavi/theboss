import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const select = (page: Page, name: string, value: string) =>
  page.getByRole('combobox', { name, exact: true }).selectOption(value)

declare global {
  interface Window {
    meter?: AnalyserNode
    channels: AnalyserNode[]
    pulse?: OscillatorNode
    signal?: AudioContext
  }
}
async function signal(page: Page) {
  return page.evaluate(() => {
    if (!window.meter || window.signal?.state !== 'running') return 0
    const samples = new Float32Array(window.meter.fftSize)
    window.meter.getFloatTimeDomainData(samples)
    return Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
  })
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (this: AudioNode, ...args: any[]) {
      if (this instanceof OscillatorNode && args[0] instanceof GainNode) window.pulse = this
      if (args[0] === this.context.destination) {
        window.signal = this.context as AudioContext
        window.meter = this.context.createAnalyser()
        Reflect.apply(connect, this, [window.meter])
        const splitter = this.context.createChannelSplitter(2)
        Reflect.apply(connect, this, [splitter])
        window.channels = [0, 1].map((output) => {
          const analyser = this.context.createAnalyser()
          analyser.fftSize = 8192
          splitter.connect(analyser, output)
          return analyser
        })
      }
      return Reflect.apply(connect, this, args)
    } as typeof connect
  })
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'))
  await page.goto('/')
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  // Wait for the resolved count before cutting the network in offline tests.
  await expect
    .poll(
      () => page.evaluate(async () => (await (await caches.open('daymark-audio-v2')).keys()).length),
      { timeout: 10000 },
    )
    .toBe(16)
  await button(page, 'Focus sounds').click()
})
test('three Focus choices keep the mix, deadline and preferred track', async ({
  page,
  context,
  browserName,
}) => {
  if (browserName === 'chromium') await context.setOffline(true)
  const tracks = page.getByRole('group', { name: 'Focus tracks' })
  const track = (name: string) => tracks.getByRole('button', { name: new RegExp(name) })
  await expect(tracks.getByRole('button')).toHaveCount(3)
  await expect(track('Stillwater')).toHaveAttribute('aria-pressed', 'true')
  await track('Daybreak').click()
  await expect(page.locator('.record strong')).toHaveText('Daybreak')
  expect(await page.evaluate(() => !!window.signal)).toBe(false)
  await select(page, 'Timer', '25')
  await button(page, 'All music & sound settings').click()
  await select(page, 'Ambience', 'off')
  await button(page, 'Play mix').click()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  await page.clock.setFixedTime(new Date('2026-12-31T10:06:00Z'))
  await track('Ember').click()
  await expect(page.locator('.record strong')).toHaveText('Ember')
  await expect(page.getByText('Playing until 11:25')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Ambience' })).toHaveValue('off')
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  await button(page, 'Pause mix').click()
  await track('Stillwater').click()
  await expect(button(page, 'Resume mix')).toBeVisible()
  await select(page, 'Music', 'daybreak')
  await expect(track('Daybreak')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Rest').click()
  await page.reload()
  await button(page, 'Focus sounds').click()
  await button(page, 'Focus').click()
  await expect(track('Daybreak')).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, 'Play mix')).toBeVisible()
})
test('real audio reaches the output, pauses, switches presets and stops', async ({ page }) => {
  expect(await page.evaluate(() => !!window.signal)).toBeFalsy()
  await button(page, 'Play mix').click()
  await expect(page.getByText('Playing until 12:00')).toBeVisible()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  await button(page, 'Pause mix').click()
  await expect.poll(() => signal(page)).toBe(0)
  await button(page, 'Rest').click()
  await button(page, 'Resume mix').click()
  await expect(page.getByText('Playing until 12:00')).toBeVisible()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  await button(page, 'Active').click()
  await button(page, 'All music & sound settings').click()
  await select(page, 'Ambience', 'cabin')
  await select(page, 'Pulse', 'am-16')
  await expect.poll(() => page.evaluate(() => window.pulse?.frequency.value)).toBeCloseTo(16, 1)
  await expect(page.getByText('Playing until 12:00')).toBeVisible()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  await button(page, 'Stop mix').click()
  await expect.poll(() => page.evaluate(() => window.signal?.state)).toBe('closed')
  await page.reload()
  await button(page, 'Focus sounds').click()
  await button(page, 'All music & sound settings').click()
  await expect(page.getByRole('combobox', { name: 'Pulse' })).toHaveValue('am-16')
  await expect(page.getByRole('combobox', { name: 'Ambience' })).toHaveValue('cabin')
  await expect(button(page, 'Play mix')).toBeVisible()
})
test('media controls respect the selected mix and fixed deadline', async ({ page }) => {
  // Capture supported-platform media actions without operating the host's controls.
  await page.evaluate(() => {
    const handlers = new Map<string, MediaSessionActionHandler>()
    Object.defineProperty(navigator, 'mediaSession', {
      configurable: true,
      value: {
        setActionHandler(action: string, handler: MediaSessionActionHandler | null) {
          if (handler) handlers.set(action, handler)
          else handlers.delete(action)
        },
      },
    })
    for (const action of ['pause', 'play', 'stop'] as const) {
      document.addEventListener('simulate-' + action, () => handlers.get(action)?.({ action }))
    }
  })
  await select(page, 'Timer', '15')
  await button(page, 'Play mix').click()
  await expect(page.getByText('Playing until 11:15')).toBeVisible()
  await page.evaluate(() => document.dispatchEvent(new Event('simulate-pause')))
  await expect(button(page, 'Resume mix')).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-31T10:06:00Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('simulate-play')))
  await expect(page.getByText('Playing until 11:15')).toBeVisible()
  await page.evaluate(() => document.dispatchEvent(new Event('simulate-stop')))
  await expect(button(page, 'Play mix')).toBeVisible()
  await expect.poll(() => page.evaluate(() => navigator.mediaSession.metadata)).toBeNull()
  await expect.poll(() => page.evaluate(() => window.signal?.state)).toBe('closed')
})
test('focus timer starts on tap and ends the sound when the sprint expires', async ({ page }) => {
  await button(page, 'Close dialog').click()
  await page.locator('.tile.focus').click()
  await page.getByRole('switch', { name: /Play focus sounds/ }).click()
  await button(page, 'Start 25 min session').click()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  await button(page, 'Expand banner').click()
  await button(page, 'Pause sound').click()
  await expect.poll(() => signal(page)).toBe(0)
  await button(page, 'Resume sound').click()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  await button(page, 'Exit focus view').click()
  await button(page, 'Focus sounds').click()
  await expect(page.getByText('Playing until 11:25')).toBeVisible()
  await button(page, 'Close dialog').click()
  await page.clock.setFixedTime(new Date('2026-12-31T10:26:00Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(() => page.evaluate(() => window.signal?.state)).toBe('closed')
  await expect(page.locator('.hero h2')).toHaveText('Focus sprint')
})
test('all recordings are cached, decodable and non-silent, noise works alone', async ({
  page,
  context,
  browserName,
}) => {
  test.setTimeout(45000)
  if (browserName === 'chromium') await context.setOffline(true)
  const recordings = await page.evaluate(async () => {
    const keys = await caches.keys()
    const urls = await (await caches.open(keys.find((k) => k.startsWith('daymark-audio-'))!)).keys()
    const ctx = new OfflineAudioContext(2, 2048, 22050)
    const levels = []
    for (const url of urls) {
      const buf = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
      const channel = buf.getChannelData(0)
      let peak = 0
      for (let i = 0; i < channel.length; i += 7) peak = Math.max(peak, Math.abs(channel[i]))
      if (buf.duration < 30 || peak < 0.003 || peak >= 1) throw Error('Check ' + url.url)
      levels.push(peak)
    }
    return levels
  })
  expect(recordings).toHaveLength(16)
  await button(page, 'All music & sound settings').click()
  await select(page, 'Music', 'off')
  await button(page, 'Play mix').click()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0001)
  await select(page, 'Ambience', 'pink')
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0001)
  await select(page, 'Pulse', 'ears-10')
  await select(page, 'Ambience', 'off')
  await expect(page.getByText(/Stereo headphones needed/)).toBeVisible()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0001)
  // Measure the actual output channels after the old ambience fades away.
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.channels.map((analyser) => {
          const data = new Float32Array(analyser.fftSize)
          analyser.getFloatTimeDomainData(data)
          const crossings = []
          for (let i = 1; i < data.length; i++) if (data[i - 1] < 0 && data[i] >= 0) crossings.push(i)
          const cycles = crossings.length - 1
          return Math.round((cycles * analyser.context.sampleRate) / (crossings[cycles] - crossings[0]))
        }),
      ),
    )
    .toEqual([195, 205])
  await button(page, 'Stop mix').click()
})
test('8D orbits in stereo, keeps a saved mix and works offline', async ({
  page,
  context,
  browserName,
}) => {
  test.setTimeout(30000)
  if (browserName === 'chromium') await context.setOffline(true)
  await button(page, '8D').click()
  await button(page, 'All music & sound settings').click()
  await expect(page.getByRole('combobox', { name: 'Music' })).toHaveValue('night-train')
  await expect(page.getByRole('combobox', { name: 'Ambience' })).toHaveValue('swell')
  await expect(page.getByRole('combobox', { name: '8D motion' })).toHaveValue('orbit')
  await button(page, 'Play mix').click()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  await select(page, 'Music', 'glass-tide')
  await select(page, '8D motion', 'drift')
  await expect(page.getByText('Playing until 12:00')).toBeVisible()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  await page.reload()
  await button(page, 'Focus sounds').click()
  await expect(button(page, '8D')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText('Custom 8D · Headphones')).toBeVisible()
  await button(page, 'All music & sound settings').click()
  await expect(page.getByRole('combobox', { name: 'Music' })).toHaveValue('glass-tide')
  await expect(page.getByRole('combobox', { name: '8D motion' })).toHaveValue('drift')
  // Use broadband noise to isolate the moving spatial filter from the recording's own stereo mix.
  await select(page, 'Music', 'off')
  await select(page, 'Ambience', 'white')
  await select(page, '8D motion', 'spin')
  await button(page, 'Play mix').click()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
  const balance = () =>
    page.evaluate(() => {
      const [left, right] = window.channels.map((analyser) => {
        const data = new Float32Array(analyser.fftSize)
        analyser.getFloatTimeDomainData(data)
        return data.reduce((sum, v) => sum + v * v, 0)
      })
      return 10 * Math.log10(right / left)
    })
  await expect.poll(balance, { timeout: 10000 }).toBeGreaterThan(4)
  await expect.poll(balance, { timeout: 10000 }).toBeLessThan(-4)
  await select(page, '8D motion', 'off')
  await expect.poll(async () => Math.abs(await balance())).toBeLessThan(0.6)
  await button(page, 'Stop mix').click()
})
test('mixer fits small phones, including larger text', async ({ page, browserName }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.evaluate(() => document.documentElement.classList.add('large'))
  const d = page.getByRole('dialog')
  await expect(d).toBeVisible()
  for (const mode of ['Focus', '8D']) {
    await button(page, mode).click()
    expect(await d.evaluate((x) => x.scrollWidth - x.clientWidth)).toBe(0)
    if (browserName === 'chromium') {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      const result = await new AxeBuilder({ page }).include('dialog').analyze()
      expect(result.violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual([])
    }
  }
})

test('a sprint borrows the activity deadline and keeps the normal timer', async ({ page }) => {
  await select(page, 'Timer', '45')
  await button(page, 'Close dialog').click()
  await button(page, 'Add sound to focus sprints, Stillwater').click()
  await button(page, 'Start 25 min').click()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0001)
  await button(page, 'Focus sounds').click()
  await expect(page.getByText('Playing until 11:25')).toBeVisible()
  await button(page, 'Close dialog').click()
  await button(page, 'End session').click()
  await expect.poll(() => page.evaluate(() => window.signal?.state)).toBe('closed')
  await button(page, 'Focus sounds').click()
  await expect(page.getByRole('combobox', { name: 'Timer' })).toHaveValue('45')
})
test('missing music leaves audible noise and can be retried from Today', async ({ page }) => {
  await page.evaluate(() => {
    const request = window.fetch
    let fail = true
    window.fetch = (url, options) => {
      if (fail && String(url).includes('stillwater.mp3')) {
        fail = false
        return Promise.reject(new TypeError('Offline'))
      }
      return request(url, options)
    }
  })
  await button(page, 'Play mix').click()
  await expect(page.getByRole('dialog')).toContainText('Music unavailable')
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0001)
  await button(page, 'Close dialog').click()
  await button(page, 'Retry audio').click()
  await button(page, 'Focus sounds').click()
  await expect(page.getByText('Playing until 12:00')).toBeVisible()
  await expect(page.getByText('Music unavailable.')).toHaveCount(0)
  await button(page, 'All music & sound settings').click()
  await select(page, 'Ambience', 'off')
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0002)
})

test('resume survives rapid switches and context suspension', async ({ page }) => {
  test.setTimeout(30000)
  await button(page, 'Play mix').click()
  await expect(page.getByText('Playing until 12:00')).toBeVisible()
  for (const mode of ['Rest', 'Active', 'Focus']) {
    await button(page, 'Pause mix').click()
    await button(page, mode).click()
    await button(page, 'Resume mix').click()
    await expect(page.getByText('Playing until 12:00')).toBeVisible()
    await expect.poll(() => signal(page)).toBeGreaterThan(0.0001)
  }
  await page.evaluate(() => window.signal!.suspend())
  await expect(button(page, 'Resume mix')).toBeVisible()
  await button(page, 'Resume mix').click()
  await expect.poll(() => signal(page)).toBeGreaterThan(0.0001)
})
