import { dataSchema, initialData, type Data } from './model'

// A deployment identifier must never be part of the device's storage address.
// Keep this key even when the document schema eventually needs a migration.
export const key = 'daymark-v1'
export const previousKey = 'daymark-previous'
export const protectedKey = 'daymark-protected'
export const beforeUpdateKey = 'daymark-before-update'
const releaseKey = 'daymark-release'
type Local = Pick<Storage, 'getItem' | 'setItem'>

export function restore(raw: string): Data {
  // v1 predates hours, sound, motion and focusMusic. The schemas only fill
  // absent optional fields. Future versions need an explicit migration here.
  return dataSchema.parse(JSON.parse(raw))
}

export type Saved = { raw: string | null; data: Data }
export function openPlan(storage: Local): Saved {
  const raw = storage.getItem(key)
  if (raw !== null) return { raw, data: restore(raw) }
  if ([previousKey, beforeUpdateKey, protectedKey].some((k) => storage.getItem(k) !== null))
    throw Error('Missing current plan')
  return { raw: null, data: initialData() }
}

export function sameSchedule(a: Data, b: Data) {
  return (['routine', 'dates', 'hours', 'prefs', 'windows'] as const).every(
    (field) => a[field] === b[field] || JSON.stringify(a[field]) === JSON.stringify(b[field]),
  )
}

export class StalePlan extends Error {}

// Keep one independent, byte-for-byte checkpoint from first launch of this
// build. Later edits and ordinary reloads only affect the edit history.
export function beginRelease(storage: Local, base: Saved, release: string | null) {
  if (!release || storage.getItem(releaseKey) === release) return
  if (storage.getItem(key) !== base.raw) throw new StalePlan()
  if (base.raw !== null) storage.setItem(beforeUpdateKey, base.raw)
  storage.setItem(releaseKey, release)
}

// The caller holds the origin's write lock. Recheck even in browsers without
// Web Locks and for tabs suspended before they received a storage event.
export function writePlan(
  storage: Local,
  base: Saved,
  next: Data,
  replacing = false,
  release: string | null = null,
): Saved {
  if (release && storage.getItem(releaseKey) !== release) throw new StalePlan()
  if (storage.getItem(key) !== base.raw) throw new StalePlan()
  const raw = JSON.stringify(next)
  if (raw === base.raw) return base
  // Validate exactly what the next release will read, before touching either copy.
  restore(raw)
  if (base.raw !== null && (replacing || !sameSchedule(base.data, next))) {
    storage.setItem(previousKey, base.raw)
  }
  if (storage.getItem(key) !== base.raw) throw new StalePlan()
  storage.setItem(key, raw)
  return { raw, data: next }
}

export function withPlanLock<T>(task: () => T): Promise<T> {
  if (navigator.locks) return navigator.locks.request(key, task)
  return Promise.resolve().then(task)
}

// An incompatible record stays untouched until the user confirms a replacement.
// Keep its exact bytes separately, even if a previous plan already exists.
export function recoverPlan(storage: Local, original: string | null, backup: Data) {
  const raw = JSON.stringify({ ...backup, notices: false })
  restore(raw)
  if (storage.getItem(key) !== original) throw new StalePlan()
  if (original !== null) {
    const protectedRaw = storage.getItem(protectedKey)
    if (protectedRaw !== null && protectedRaw !== original) throw new Error('Already protected')
    storage.setItem(protectedKey, original)
  }
  if (storage.getItem(key) !== original) throw new StalePlan()
  storage.setItem(key, raw)
}
