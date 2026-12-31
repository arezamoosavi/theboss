import {
  current,
  getDay,
  reconcileTimer,
  startTimer,
  updateRoutine,
  type Block,
  type Data,
  type Kind,
  type WindowRule,
} from './model'
import type { EditTarget } from './planning'

export function editSchedule(
  data: Data,
  today: string,
  target: EditTarget,
  blocks: Block[] | null,
): Data {
  if (target.date) {
    const dates = { ...data.dates }
    const hours = { ...data.hours }
    if (blocks) dates[target.date] = blocks
    else {
      delete dates[target.date]
      delete hours[target.date]
    }
    return { ...data, dates, hours, rescue: data.rescue?.day === target.date ? undefined : data.rescue }
  }
  if (target.repeat !== undefined && blocks) return updateRoutine(data, today, target.repeat, blocks)
  return data
}

export function changeWindow(data: Data, w?: WindowRule, old?: WindowRule) {
  const windows = data.windows.slice()
  const position = old ? windows.findIndex((x) => x.id === old.id) : windows.length
  if (position < 0) return data
  windows.splice(position, old ? 1 : 0, ...(w ? [w] : []))
  return { ...data, windows }
}

export function beginTimer(data: Data, kind: Kind, n: number, now: Date, source?: Block) {
  if (source && current(data, now).activeBlock?.id !== source.id) return null
  return reconcileTimer({ ...data, session: startTimer(kind, n, now, source) }, now).session
}

export function restoreSchedule(data: Data, backup: Data, today: string, scope: string): Data {
  if (scope === 'today') {
    return {
      ...data,
      rescue: undefined,
      dates: { ...data.dates, [today]: getDay(backup, today) },
      hours: {
        ...data.hours,
        [today]: backup.hours[today] ?? { wake: backup.prefs.wake, bed: backup.prefs.bed },
      },
    }
  }
  if (/^[0-6]$/.test(scope))
    return updateRoutine(data, today, Number(scope), backup.routine[Number(scope)])
  if (scope !== 'schedule') throw Error('Unknown restore scope')
  // Only restore the plan from today on. Keep dated history and checkmarks.
  const dates = Object.fromEntries(Object.entries(backup.dates).filter(([d]) => d >= today))
  const hours = Object.fromEntries(Object.entries(backup.hours).filter(([d]) => d >= today))
  for (const d of new Set([
    ...Object.keys(data.dates),
    ...Object.keys(data.hours),
    ...Object.keys(data.done),
  ])) {
    if (d >= today) continue
    dates[d] = getDay(data, d)
    hours[d] = data.hours[d] ?? { wake: data.prefs.wake, bed: data.prefs.bed }
  }
  const { routine, prefs, windows } = backup
  return { ...data, dates, hours, routine, prefs, windows, rescue: undefined }
}
