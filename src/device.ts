import { useCallback, useEffect, useRef, useState } from 'react'
import {
  at,
  bedtime,
  current,
  dateKey,
  everyDay,
  getDay,
  isActive,
  reconcileTimer,
  shift,
  weekday,
  type Data,
} from './model'
import {
  beginRelease,
  key,
  openPlan,
  modernKey,
  patternKey,
  libraryKey,
  unchanged,
  sameSchedule,
  StalePlan,
  withPlanLock,
  writePlan,
  type Saved,
} from './storage'
import { captureCompletions } from './insights'
export { restore } from './storage'

function hydrate(data: Data) {
  return reconcileTimer(captureCompletions(data), new Date())
}

export function buildId() {
  return document.querySelector<HTMLMetaElement>('meta[name="daymark-release"]')?.content ?? null
}

export function useDevice(initial: Saved) {
  const [release] = useState(buildId)
  const [data, render] = useState(() => hydrate(initial.data))
  const [error, setError] = useState('')
  const [externalEdit, notifyEdit] = useState(0)
  const saved = useRef(initial)
  const latest = useRef(data)
  const pending = useRef(0)
  const generation = useRef(0)
  const paused = useRef(false)

  // Saving a dialog closes it before the queued storage write has finished.
  const canReload = useCallback(() => !paused.current && !pending.current, [])

  function publish(next: Data) {
    latest.current = next
    render(next)
  }
  function pause(reason: string) {
    paused.current = true
    setError(reason + ' Saving paused. Back up this tab in Settings before reloading.')
  }
  // Update the visible mix/session immediately for the audio gesture. Writes
  // from this tab run in order, even when two actions share a single tap.
  async function setData(action: Data | ((d: Data) => Data)) {
    const next = reconcileTimer(
      typeof action === 'function' ? action(latest.current) : action,
      new Date(),
    )
    publish(next)
    if (paused.current) return false
    pending.current++
    const batch = generation.current
    try {
      return await withPlanLock(() => {
        if (paused.current) return false
        if (batch !== generation.current) return true
        saved.current = writePlan(localStorage, saved.current, next, false, release)
        return true
      })
    } catch (e) {
      pause(
        e instanceof StalePlan
          ? 'The saved plan changed in another tab.'
          : 'Unable to save on this device.',
      )
      return false
    } finally {
      pending.current--
    }
  }
  useEffect(() => {
    // Queue the checkpoint before any device writes, including session expiry.
    void withPlanLock(() => beginRelease(localStorage, initial, release)).catch(() => {
      pause('Couldn’t create a copy before this update.')
    })
    if (initial.raw === null || initial.migrate || data.session?.end !== initial.data.session?.end)
      void setData(data)
    // Navigation can cancel pending Web Lock callbacks. Flush the last local
    // revision synchronously, with the same stale-tab and build checks.
    function flush() {
      if (!pending.current || paused.current || saved.current.data === latest.current) return
      try {
        saved.current = writePlan(localStorage, saved.current, latest.current, false, release)
        generation.current++
      } catch {
        pause('Couldn’t save changes before leaving.')
      }
    }
    function sync(event: StorageEvent | PageTransitionEvent) {
      if (
        'key' in event &&
        event.key !== key &&
        event.key !== modernKey &&
        event.key !== patternKey &&
        event.key !== libraryKey &&
        event.key !== null
      )
        return
      if (pending.current || paused.current) return
      try {
        if (unchanged(localStorage, saved.current)) return
        const plan = openPlan(localStorage)
        if (plan.raw === null) throw Error()
        const next = hydrate(plan.data)
        if (saved.current.library !== plan.library || !sameSchedule(saved.current.data, next))
          notifyEdit((count) => count + 1)
        saved.current = plan
        publish(next)
      } catch {
        pause('The saved plan was removed or needs a different version of Daymark.')
      }
    }
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', sync)
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('pagehide', flush)
    }
  }, [initial, release])
  useEffect(() => {
    let last = Date.now()
    const sample = () => {
      const now = Date.now()
      const elapsed = Math.max(0, Math.min(30000, now - last))
      last = now
      if (!elapsed || paused.current || pending.current) return
      const day = dateKey(new Date(now))
      const midnight = +at(day, 0)
      const previous = Math.max(0, elapsed - (now - midnight))
      setData((d) => {
        const visible = { ...d.visible, [day]: (d.visible[day] ?? 0) + elapsed - previous }
        if (previous) {
          const yesterday = shift(day, -1)
          visible[yesterday] = (visible[yesterday] ?? 0) + previous
        }
        return { ...d, visible }
      })
    }
    const timer = setInterval(() => {
      if (!document.hidden) sample()
    }, 15000)
    const visibility = () => {
      if (document.hidden) sample()
      else last = Date.now()
    }
    document.addEventListener('visibilitychange', visibility)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [])
  async function replace(d: Data, selective = false) {
    pending.current++
    try {
      const next = hydrate(selective ? d : { ...d, notices: false })
      await withPlanLock(() => {
        saved.current = writePlan(localStorage, saved.current, next, true, release)
        publish(next)
        paused.current = false
        setError('')
      })
      return true
    } catch (e) {
      if (e instanceof StalePlan) pause('The saved plan changed in another tab.')
      return false
    } finally {
      pending.current--
    }
  }
  return { data, setData, error, replace, externalEdit, canReload }
}
export function useClock() {
  const [, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 5000)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('pageshow', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('pageshow', tick)
    }
  }, [])
  return new Date()
}
export function download(name: string, contents: string, type: string) {
  const href = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')
  link.download = name
  link.href = href
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}

const escape = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\n|\r/g, '\\n')
    .replace(/[;,]/g, '\\$&')
function fold(line: string) {
  const encoder = new TextEncoder()
  let out = '',
    length = 0
  for (const char of line) {
    const size = encoder.encode(char).length
    if (length + size > 75) {
      out += '\r\n '
      length = 1
    }
    out += char
    length += size
  }
  return out
}
const stamp = (time: Date) => time.toISOString().replaceAll(/[-:]/g, '').slice(0, 15) + 'Z'
export function calendar(data: Data, now: Date, all = false) {
  const result = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Daymark//Planner//EN',
    'CALSCALE:GREGORIAN',
  ]
  const events = new Map<number, { title: string; body: string; end: number; offline: boolean }>()
  function event(start: Date, end: Date, title: string, body: string, offline: boolean) {
    if (+start <= +now || +end <= +start) return
    const old = events.get(+start)
    if (old) {
      old.offline ||= offline
      return
    }
    events.set(+start, { title, body, end: +end, offline })
  }
  for (const i of everyDay) {
    const day = shift(dateKey(now), i)
    for (const b of getDay(data, day)) {
      if (data.done[day]?.includes(b.id) || (!all && !['focus', 'walk', 'bed'].includes(b.kind)))
        continue
      event(
        at(day, b.start),
        at(day, b.end),
        b.title,
        b.message,
        b.offline || data.windows.some((w) => isActive(w, day, b.start)),
      )
    }
    const bed = bedtime(data, day)
    if (bed)
      event(
        bed,
        new Date(+bed + 300000),
        'Time for bed',
        'Put your phone down. Read a page and turn out the light.',
        true,
      )
    for (const w of data.windows) {
      if (!w.enabled || !w.days.includes(weekday(day))) continue
      event(
        at(day, w.start),
        at(day, w.end + (w.start > w.end ? 1440 : 0)),
        w.title,
        'Put your phone down.',
        true,
      )
    }
  }
  for (const [ms, e] of [...events].sort(([a], [b]) => a - b)) {
    const label = escape(e.title + (e.offline ? ' · No phone' : ''))
    result.push(
      'BEGIN:VEVENT',
      'UID:' + ms + '@daymark.local',
      'DTSTAMP:' + stamp(now),
      'DTSTART:' + stamp(new Date(ms)),
      'DTEND:' + stamp(new Date(e.end)),
      'SUMMARY:' + label,
      'DESCRIPTION:' + escape(e.body),
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:PT0S',
      'DESCRIPTION:' + label,
      'END:VALARM',
      'END:VEVENT',
    )
  }
  result.push('END:VCALENDAR', '')
  return result.map(fold).join('\r\n')
}

export async function showNotice(status: ReturnType<typeof current>) {
  if (
    !('serviceWorker' in navigator) ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  )
    throw new Error('Unavailable')
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration?.active) throw new Error('Install needed')
  await registration.showNotification(status.title + (status.offline ? ' · No phone' : ''), {
    body: status.message,
    tag: 'daymark-now',
    icon: '/icon-192.png',
    requireInteraction: true,
  })
}
export async function closeNotice() {
  const registration = await navigator.serviceWorker?.getRegistration()
  const notices = await registration?.getNotifications?.({ tag: 'daymark-now' })
  notices?.forEach((n) => n.close())
}
export function useReminders(
  data: Data,
  status: ReturnType<typeof current>,
  warn: (text: string) => void,
) {
  const identity = JSON.stringify([+status.start, status.title, status.message, status.offline])
  const last = useRef(identity)
  useEffect(() => {
    if (last.current === identity) return
    last.current = identity
    if (data.notices && data.banner)
      showNotice(status).catch(() =>
        warn('Notification unavailable. Check your iPhone settings or export reminders.'),
      )
  }, [identity, data.notices, data.banner, status, warn])
}

export function useOffline() {
  const [status, setStatus] = useState('')
  const [updateReady, setUpdateReady] = useState(false)
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const worker = navigator.serviceWorker
    const prepare = () => {
      if (!worker.controller) return
      setStatus('Planner ready offline. Checking recordings…')
      worker.controller.postMessage('prepare-audio')
    }
    const changed = () => {
      worker.controller?.postMessage('get-release')
      prepare()
    }
    const check = () => {
      if (document.hidden || !navigator.onLine) return
      void worker
        .getRegistration()
        .then((registration) => registration?.update())
        .catch(() => {})
    }
    const reconnect = () => {
      check()
      prepare()
    }
    const message = ({ data, source }: MessageEvent) => {
      if (data?.type === 'daymark-release' && source === worker.controller)
        setUpdateReady(data.release !== buildId())
      if (data?.type === 'audio-ready')
        setStatus(
          data.ready === data.total
            ? 'Planner and all recordings ready offline.'
            : 'Planner ready offline. ' +
                data.ready +
                ' of ' +
                data.total +
                ' recordings saved. Reconnect to retry.',
        )
    }
    worker.addEventListener('message', message)
    worker.addEventListener('controllerchange', changed)
    window.addEventListener('online', reconnect)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    const interval = window.setInterval(check, 5 * 60 * 1000)
    prepare()
    worker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
      if (!worker.controller) setStatus('Offline setup unavailable.')
    })
    return () => {
      clearInterval(interval)
      worker.removeEventListener('message', message)
      worker.removeEventListener('controllerchange', changed)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return { status, updateReady }
}
