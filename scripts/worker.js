self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      await cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload', redirect: 'error' })))
      // A rollout can switch versions while the shell is downloading. Only
      // take control once this worker's complete build is available offline.
      const html = await (await cache.match('/index.html')).text()
      if (!html.includes('name="daymark-release" content="' + RELEASE + '"')) {
        await caches.delete(CACHE)
        throw Error('Daymark build changed during installation')
      }
      await self.skipWaiting()
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // The planner is ready before the page asks for any optional recordings.
      await self.clients.claim()
      for (const key of await caches.keys())
        if (key.startsWith('daymark-') && key !== CACHE && key !== AUDIO_CACHE) await caches.delete(key)
      const cache = await caches.open(AUDIO_CACHE)
      for (const request of await cache.keys()) {
        const url = new URL(request.url)
        if (AUDIO[url.pathname] !== url.pathname + url.search) await cache.delete(request)
      }
    })(),
  )
})

const downloads = new Map()
async function recording(path) {
  const key = AUDIO[path]
  const cache = await caches.open(AUDIO_CACHE).catch(() => null)
  const hit = await cache?.match(key).catch(() => undefined)
  if (hit) return hit
  // Share one buffered response between playback and the background download.
  if (!downloads.has(path)) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)
    downloads.set(
      path,
      (async () => {
        const response = await fetch(key, { signal: controller.signal })
        if (response.status !== 200 || response.headers.get('content-type')?.includes('text/html'))
          throw Error('Recording unavailable')
        const audio = new Response(await response.blob())
        await cache?.put(key, audio.clone()).catch(() => {})
        return audio
      })().finally(() => {
        clearTimeout(timeout)
        downloads.delete(path)
      }),
    )
  }
  return (await downloads.get(path)).clone()
}
let preparing
async function prepare() {
  const paths = Object.keys(AUDIO)
  async function next() {
    while (paths.length) await recording(paths.shift()).catch(() => {})
  }
  await Promise.all([next(), next(), next()])
}
self.addEventListener('message', (event) => {
  if (event.data === 'get-release') {
    event.source?.postMessage({ type: 'daymark-release', release: RELEASE })
    return
  }
  if (event.data !== 'prepare-audio') return
  event.waitUntil(
    (async () => {
      preparing ??= prepare().finally(() => {
        preparing = undefined
      })
      await preparing
      await reportReady(event.source)
    })(),
  )
})
async function reportReady(client) {
  const files = Object.values(AUDIO)
  const entries = await caches
    .open(AUDIO_CACHE)
    .then((cache) => cache.keys())
    .catch(() => [])
  const keys = new Set(entries.map((req) => req.url))
  const ready = files.filter((path) => keys.has(new URL(path, self.location.origin).href)).length
  client?.postMessage({ type: 'audio-ready', ready, total: files.length })
}
// A reload must see the current production shell even before the browser
// runs its worker update check. Keep the last complete build for offline use.
async function navigation(request) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 3500)
  try {
    const response = await fetch(request, { cache: 'no-store', signal: controller.signal })
    if (response.status < 500) return response
  } catch {
    // Offline or the connection stalled.
  } finally {
    clearTimeout(timeout)
  }
  return (await caches.match('/index.html', { cacheName: CACHE })) || Response.error()
}
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  const path = url.pathname
  if (path === '/' || path === '/index.html') {
    event.respondWith(navigation(event.request))
  } else if (AUDIO[path]) {
    const response = recording(path).catch(() => new Response(null, { status: 503 }))
    event.respondWith(response)
    // A playback retry can refill an evicted file without an online event.
    if (!preparing && event.clientId)
      event.waitUntil(response.then(() => self.clients.get(event.clientId)).then(reportReady))
  } else if (FILES.includes(path))
    event.respondWith(
      caches.open(CACHE).then(async (cache) => (await cache.match(path)) || fetch(event.request)),
    )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window' })
      .then((tabs) => (tabs.length ? tabs[0].focus() : self.clients.openWindow('/'))),
  )
})
