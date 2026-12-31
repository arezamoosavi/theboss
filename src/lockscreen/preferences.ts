import { useSyncExternalStore } from 'react'
import { dateKey, shift, type Data } from '../model'

// Lock Screen consent belongs to the installation. Never import it from a backup.
const playerKey = 'daymark-player-label'
const exportedKey = 'daymark-widget-export'
const update = 'daymark-widget-change'
function subscribe(changed: () => void) {
  window.addEventListener(update, changed)
  window.addEventListener('storage', changed)
  return () => {
    window.removeEventListener(update, changed)
    window.removeEventListener('storage', changed)
  }
}
function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function store(key: string, value: string) {
  localStorage.setItem(key, value)
  window.dispatchEvent(new Event(update))
}
export function usePlayerLabel() {
  const enabled = useSyncExternalStore(subscribe, () => read(playerKey) === 'on')
  return { enabled, set: (on: boolean) => store(playerKey, on ? 'on' : 'off') }
}

// Record a file creation, never assume that the user imported it. This
// marker contains no titles or checkmarks. Ignore natural timer expiry.
export function markWidgetChange(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  before: Data,
  after: Data,
  scheduleChanged: boolean,
) {
  try {
    const raw = storage.getItem(exportedKey)
    if (!raw) return
    const saved = JSON.parse(raw)
    if (saved.changed) return
    const timer = (d: Data) => (d.session && d.session.end > Date.now() ? d.session : null)
    if (
      !scheduleChanged &&
      JSON.stringify(before.done) === JSON.stringify(after.done) &&
      JSON.stringify(timer(before)) === JSON.stringify(timer(after))
    )
      return
    storage.setItem(exportedKey, JSON.stringify({ ...saved, changed: true }))
    window.dispatchEvent(new Event(update))
  } catch {
    /* Optional display state must never interrupt a plan save. */
  }
}
export function recordExport(at: number) {
  try {
    store(exportedKey, JSON.stringify({ at, changed: false }))
  } catch {}
}
export function forgetExport() {
  localStorage.removeItem(exportedKey)
  window.dispatchEvent(new Event(update))
}
export function useWidgetExport() {
  const value = useSyncExternalStore(subscribe, () => read(exportedKey))
  try {
    const entry = JSON.parse(value ?? 'null')
    if (!Number.isSafeInteger(entry?.at)) return null
    const date = new Date(entry.at)
    const expired = dateKey(new Date()) >= shift(dateKey(date), 7)
    return { date, changed: !!entry.changed, expired }
  } catch {
    return null
  }
}
