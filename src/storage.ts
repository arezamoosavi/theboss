import {
  patternsSchema,
  plannerRecord,
  libraryRecord,
  dataSchema,
  initialData,
  type Data,
} from './model'
import { markWidgetChange } from './lockscreen/preferences'
import {
  corePlan,
  classicPlan,
  decode,
  encode,
  mergeRollback,
  requiresMigration,
  restore,
} from './compat'
export { restore } from './compat'

export const key = 'daymark-v1'
export const patternKey = 'daymark-routines'
export const plannerKey = 'daymark-planner'
export const libraryKey = 'daymark-library'
export const modernKey = 'daymark-v2'
export const previousKey = 'daymark-previous'
export const protectedKey = 'daymark-protected'
export const beforeUpdateKey = 'daymark-before-update'
const releaseKey = 'daymark-release'
const historyKey = 'daymark-history'
type Local = Pick<Storage, 'getItem' | 'setItem'> & Partial<Pick<Storage, 'removeItem'>>
export type Saved = {
  raw: string | null
  legacy: string | null
  modern: string | null
  patterns: string | null
  library: string | null
  planner: string | null
  data: Data
  migrate?: boolean
}

export function openPlan(storage: Local): Saved {
  const legacy = storage.getItem(key)
  const modern = storage.getItem(modernKey)
  const patterns = storage.getItem(patternKey)
  const library = storage.getItem(libraryKey)
  const planner = storage.getItem(plannerKey)
  if ((planner !== null || patterns !== null || library !== null) && modern === null)
    throw Error('Missing planner record')
  if (legacy !== null) {
    const prior = restore(legacy)
    if (modern === null) {
      // The first pin-aware release wrote extra fields directly to v1.
      // Migrate only those clients immediately. Untouched v1 plans can wait
      // until their first save so opening them is still read-only.
      const migrate = requiresMigration(prior)
      return { raw: legacy, legacy, modern, patterns, library, planner, data: prior, migrate }
    }
    const full = decode(modern)
    const merged = mergeRollback(prior, full)
    const extras = patterns === null ? null : patternsSchema.parse(JSON.parse(patterns))
    const items = library === null ? undefined : libraryRecord.parse(JSON.parse(library)).items
    const configuration = planner === null ? null : plannerRecord.parse(JSON.parse(planner))
    const data =
      !extras && !items && !configuration
        ? merged
        : dataSchema.parse({
            ...merged,
            ...(configuration && {
              weeklySetup: configuration.weeklySetup,
              datedWindows: configuration.datedWindows,
            }),
            ...(items && { library: items }),
            prefs: { ...merged.prefs, ...(extras?.week && { week: extras.week }) },
            ...(extras?.monthly && { monthly: extras.monthly }),
            ...(extras?.omissions && { omissions: extras.omissions }),
          })
    return {
      raw: JSON.stringify(data),
      legacy,
      modern,
      patterns,
      library,
      planner,
      data,
      migrate: merged !== full,
    }
  }
  if (
    [modernKey, previousKey, beforeUpdateKey, protectedKey, historyKey].some(
      (k) => storage.getItem(k) !== null,
    )
  )
    throw Error('Missing current plan')
  return { raw: null, legacy, modern, patterns, library, planner, data: initialData() }
}

type Records = Pick<Saved, 'legacy' | 'modern' | 'patterns' | 'library' | 'planner'>
export function unchanged(storage: Local, base: Records) {
  return (
    storage.getItem(key) === base.legacy &&
    storage.getItem(modernKey) === base.modern &&
    storage.getItem(patternKey) === base.patterns &&
    storage.getItem(libraryKey) === base.library &&
    storage.getItem(plannerKey) === base.planner
  )
}
export function sameSchedule(a: Data, b: Data) {
  return (
    [
      'routine',
      'dates',
      'hours',
      'prefs',
      'windows',
      'datedWindows',
      'weeklySetup',
      'monthly',
      'omissions',
    ] as const
  ).every((field) => a[field] === b[field] || JSON.stringify(a[field]) === JSON.stringify(b[field]))
}
export class StalePlan extends Error {}

type Entry = { at: number; raw: string }
export function history(storage: Local): Entry[] {
  try {
    const entries = JSON.parse(storage.getItem(historyKey) ?? '[]')
    if (Array.isArray(entries))
      return entries.filter((e) => Number.isSafeInteger(e?.at) && typeof e.raw === 'string').slice(0, 5)
  } catch {}
  return []
}
function archive(storage: Local, raw: string) {
  // History is optional. Never let it displace the current plan or either
  // guaranteed checkpoint, even on a nearly full phone.
  try {
    const entries = [{ at: Date.now(), raw }, ...history(storage).filter((e) => e.raw !== raw)].slice(
      0,
      5,
    )
    while (entries.length && JSON.stringify(entries).length > 512000) entries.pop()
    storage.setItem(historyKey, JSON.stringify(entries))
  } catch {}
}
export function beginRelease(storage: Local, base: Saved, release: string | null) {
  if (!release || storage.getItem(releaseKey) === release) return
  if (!unchanged(storage, base)) throw new StalePlan()
  if (base.raw !== null) storage.setItem(beforeUpdateKey, base.raw)
  storage.setItem(releaseKey, release)
}

// Both versions share one Web Lock. Keep the old client readable, reverting
// its mirror if writing the full record fails (for example a quota error).
function persist(storage: Local, base: Records, data: Data): Saved {
  const checked = dataSchema.parse(JSON.parse(JSON.stringify(data)))
  const modern = encode(corePlan(checked))
  const legacy = JSON.stringify(dataSchema.parse(classicPlan(checked)))
  const {
    monthly,
    omissions,
    prefs: { week },
  } = checked
  const patterns =
    monthly || omissions || week || base.patterns
      ? JSON.stringify({ schema: 1, monthly, omissions, week })
      : null
  // Keep the library outside every earlier client's strict record format.
  const library =
    checked.library || base.library !== null
      ? JSON.stringify({ schema: 1, items: checked.library })
      : null
  const planner =
    checked.weeklySetup || checked.datedWindows || base.planner
      ? JSON.stringify({
          schema: 1,
          weeklySetup: checked.weeklySetup,
          datedWindows: checked.datedWindows,
        })
      : null
  if (!unchanged(storage, base)) throw new StalePlan()
  storage.setItem(key, legacy)
  try {
    storage.setItem(modernKey, modern)
    if (patterns !== null && patterns !== base.patterns) storage.setItem(patternKey, patterns)
    if (planner !== null && planner !== base.planner) storage.setItem(plannerKey, planner)
    if (library !== null && library !== base.library) storage.setItem(libraryKey, library)
  } catch (error) {
    if (storage.getItem(plannerKey) !== base.planner) {
      if (base.planner === null) storage.removeItem?.(plannerKey)
      else storage.setItem(plannerKey, base.planner)
    }
    if (storage.getItem(patternKey) !== base.patterns) {
      if (base.patterns === null) storage.removeItem?.(patternKey)
      else storage.setItem(patternKey, base.patterns)
    }
    if (storage.getItem(modernKey) !== base.modern) {
      if (base.modern === null) storage.removeItem?.(modernKey)
      else storage.setItem(modernKey, base.modern)
    }
    if (base.legacy === null) storage.removeItem?.(key)
    else storage.setItem(key, base.legacy)
    throw error
  }
  return { raw: JSON.stringify(checked), modern, legacy, patterns, library, planner, data }
}

export function writePlan(
  storage: Local,
  base: Saved,
  next: Data,
  replacing = false,
  release: string | null = null,
): Saved {
  if (release && storage.getItem(releaseKey) !== release) throw new StalePlan()
  if (!unchanged(storage, base)) throw new StalePlan()
  if (!base.migrate && JSON.stringify(next) === base.raw) return base
  const checkpoint = base.raw !== null && (replacing || !sameSchedule(base.data, next))
  if (base.migrate && base.modern) {
    // Rollbacks can regenerate whole weeks. Save the original modern version
    // before consolidating the returning client's edits.
    const prior = decode(base.modern)
    if (!sameSchedule(prior, base.data)) archive(storage, JSON.stringify(prior))
  }
  if (checkpoint) {
    restore(JSON.stringify(next))
    storage.setItem(previousKey, base.raw!)
  }
  const saved = persist(storage, base, next)
  markWidgetChange(storage, base.data, next, checkpoint || !!base.migrate)
  if (base.raw !== null && (checkpoint || base.library !== saved.library)) archive(storage, base.raw)
  return saved
}

export function withPlanLock<T>(task: () => T): Promise<T> {
  if (navigator.locks) return navigator.locks.request(key, task)
  return Promise.resolve().then(task)
}

// Protect both originals, including an unknown future format. A second
// recovery may never overwrite an unrelated protected record.
export function recoverPlan(
  storage: Local,
  original: string | null,
  backup: Data,
  modern: string | null = null,
  patterns: string | null = null,
  library: string | null = null,
  planner: string | null = null,
) {
  const base = { legacy: original, modern, patterns, library, planner }
  if (!unchanged(storage, base)) throw new StalePlan()
  const preserved =
    modern === null && patterns === null && library === null && base.planner === null
      ? original
      : JSON.stringify({
          legacy: original,
          modern,
          patterns,
          library,
          ...(planner !== null && { planner }),
        })
  if (preserved !== null) {
    const protectedRaw = storage.getItem(protectedKey)
    if (protectedRaw !== null && protectedRaw !== preserved) throw new Error('Already protected')
    storage.setItem(protectedKey, preserved)
  }
  persist(storage, base, { ...backup, notices: false })
  markWidgetChange(storage, backup, backup, true)
}
