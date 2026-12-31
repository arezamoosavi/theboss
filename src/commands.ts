import {
  current,
  getDay,
  isDecision,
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
    const date = target.date
    const omissions = { ...data.omissions }
    if (!blocks) delete omissions[date]
    const before = getDay(data, date)
    const monthly = data.monthly?.map((rule) => {
      if (!blocks && rule.except?.includes(date))
        return { ...rule, except: rule.except.filter((d) => d !== date) }
      if (
        blocks &&
        before.some((b) => b.id === rule.block.id) &&
        !blocks.some((b) => b.id === rule.block.id)
      )
        return { ...rule, except: [...(rule.except ?? []), date] }
      return rule
    })
    return {
      ...data,
      dates,
      hours,
      monthly,
      omissions: data.omissions ? omissions : undefined,
      rescue: data.rescue?.day === target.date ? undefined : data.rescue,
    }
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
  if (source) {
    const live = current(data, now)
    if (live.session || (live.activeBlock?.id !== source.id && !isDecision(source))) return null
  }
  return reconcileTimer({ ...data, session: startTimer(kind, n, now, source) }, now).session
}

export function restoreSchedule(data: Data, backup: Data, today: string, scope: string): Data {
  if (scope === 'library') return { ...data, library: backup.library ?? [] }
  if (scope === 'today') {
    const datedWindows = { ...data.datedWindows }
    const restoredWindows = backup.datedWindows?.[today]
    if (restoredWindows) datedWindows[today] = restoredWindows
    else delete datedWindows[today]
    return {
      ...data,
      rescue: undefined,
      dates: { ...data.dates, [today]: getDay(backup, today) },
      datedWindows: Object.keys(datedWindows).length ? datedWindows : undefined,
      monthly: data.monthly?.map((r) => ({ ...r, except: [...new Set([...(r.except ?? []), today])] })),
      omissions: { ...data.omissions, [today]: backup.omissions?.[today] ?? [] },
      hours: {
        ...data.hours,
        [today]: backup.hours[today] ?? { wake: backup.prefs.wake, bed: backup.prefs.bed },
      },
    }
  }
  if (/^[0-6]$/.test(scope)) {
    const key = 'w' + scope
    return {
      ...updateRoutine(data, today, Number(scope), backup.routine[Number(scope)]),
      omissions: { ...data.omissions, [key]: backup.omissions?.[key] ?? [] },
    }
  }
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
  const { routine, prefs, windows, datedWindows, weeklySetup, monthly, omissions } = backup
  return {
    ...data,
    dates,
    hours,
    routine,
    prefs,
    windows,
    datedWindows,
    weeklySetup,
    monthly,
    omissions,
    rescue: undefined,
  }
}
