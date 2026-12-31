import {
  at,
  everyDay,
  getDay,
  occurs,
  overlaps,
  place,
  shift,
  shortDate,
  uid,
  updateRoutine,
  weekday,
  weekdays,
  type Block,
  type Data,
  type Monthly,
} from './model'
import { editSchedule } from './commands'
import { captureCompletions } from './insights'
import type { EditTarget } from './planning'

export type Pattern = 'once' | 'weekly' | 'monthly'
export type Placement = {
  block: Block
  pattern: Pattern
  date: string
  days: number[]
  includeDates: boolean
}
export function nextMonthly(rule: Monthly, today: string) {
  let day = rule.first > today ? rule.first : today
  while (!rule.until || day < rule.until) {
    if (occurs(rule, day)) return day
    const next = shift(day, 1)
    if (next <= day) return
    day = next
  }
}

export function previewPlacement(data: Data, today: string, choice: Placement) {
  const { block, pattern, date, days, includeDates } = choice
  const conflicts: string[] = []
  const replaced = new Set<string>()
  const existing = data.monthly?.find((rule) => rule.block.id === block.id)
  const customized = Object.keys(data.dates).filter((d) => d >= today && days.includes(weekday(d)))
  const check = (blocks: Block[], label: string, day?: string) => {
    for (const b of blocks) {
      if (b.id === block.id || !overlaps(block, b)) continue
      if (
        b.pinned ||
        (day && data.done[day]?.includes(b.id)) ||
        data.monthly?.some((r) => r.block.id === b.id)
      )
        conflicts.push(label + ' · ' + b.title)
      else replaced.add(b.title)
    }
  }
  if (pattern === 'weekly') {
    for (const index of days) check(data.routine[index], weekdays[index])
    if (includeDates) for (const day of customized) check(getDay(data, day), shortDate(day), day)
    for (const [day, ids] of Object.entries(data.done)) {
      if (day < today || data.dates[day] || !days.includes(weekday(day))) continue
      if (getDay(data, day).some((b) => ids.includes(b.id) && overlaps(b, block)))
        conflicts.push(shortDate(day) + ' · completed activity')
    }
    for (const rule of data.monthly ?? []) {
      if ((!rule.until || rule.until > today) && overlaps(block, rule.block))
        conflicts.push('Monthly · ' + rule.block.title)
    }
  } else if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(+at(date))) {
    check(getDay(data, date), shortDate(date), date)
    if (pattern === 'monthly') {
      for (const rule of data.monthly ?? []) {
        if (rule === existing || !overlaps(block, rule.block) || (rule.until && rule.until <= date))
          continue
        const a = Number(rule.first.slice(-2)),
          b = Number(date.slice(-2))
        if (a === b || Math.min(a, b) >= 28) conflicts.push('Monthly · ' + rule.block.title)
      }
    }
  } else conflicts.push('Choose a calendar date')
  return { conflicts, replaced: [...replaced], customized }
}

export function addActivity(data: Data, today: string, choice: Placement): Data {
  const { pattern, date, days, includeDates } = choice
  const block = { ...choice.block, edited: true, title: choice.block.title.trim() }
  const { conflicts, customized } = previewPlacement(data, today, choice)
  if (
    conflicts.length ||
    !block.title ||
    block.start >= block.end ||
    (pattern === 'weekly' && !days.length) ||
    (pattern === 'monthly' && date < today)
  )
    return data
  if (pattern === 'once') {
    return {
      ...data,
      dates: { ...data.dates, [date]: place(getDay(data, date), block) },
      rescue: data.rescue?.day === date ? undefined : data.rescue,
    }
  }
  if (pattern === 'weekly') {
    let next = data
    for (const index of days) next = updateRoutine(next, today, index, place(next.routine[index], block))
    if (includeDates) {
      const dates = { ...next.dates }
      for (const day of customized) dates[day] = place(getDay(data, day), block)
      next = {
        ...next,
        dates,
        rescue: next.rescue && customized.includes(next.rescue.day) ? undefined : next.rescue,
      }
    }
    return next
  }
  const rule: Monthly = { first: date, block, splitId: uid() }
  return { ...data, monthly: [...(data.monthly ?? []), rule] }
}

export type DeleteRange = 'single' | 'week' | 'future'
export function anchorDay(target: EditTarget, today: string) {
  return target.date ?? shift(today, ((target.repeat ?? weekday(today)) - weekday(today) + 7) % 7)
}
function matches(a: Block, b: Block) {
  if (a.id === b.id) return a.kind === b.kind && a.title === b.title
  if (a.edited || b.edited || a.kind !== b.kind || a.title !== b.title || a.message !== b.message)
    return false
  if (a.kind === 'gym') return true
  if (a.slot !== undefined && b.slot !== undefined) return a.slot === b.slot
  return a.start === b.start && a.end === b.end
}

function rememberOmission(
  data: Data,
  omissions: NonNullable<Data['omissions']>,
  key: string,
  b: Block,
  day?: string,
) {
  // A regenerated default has a new ID but the same slot. A kept weekly
  // edit has a stable ID, including activities added from the library.
  const hidden = omissions[key] ?? []
  const { id, slot, kind, title } = b
  if (
    slot !== undefined &&
    !hidden.some((h) => 'slot' in h && h.slot === slot && h.kind === kind && h.title === title)
  )
    omissions[key] = [...hidden, { slot, kind, title }]
  if (
    (id.startsWith('planned-') ||
      (day &&
        (slot === undefined || b.edited) &&
        data.routine[weekday(day)].some((r) => r.id === id && matches(r, b)))) &&
    !hidden.some((h) => 'id' in h && h.id === id && h.kind === kind && h.title === title)
  )
    omissions[key] = [...(omissions[key] ?? []), { id, kind, title }]
}

// An ID can be shared across weekdays and calendar dates. Selection always
// refers to a particular row within its original day.
export type TaskDay = string | number
export type TaskSelection = Map<TaskDay, Set<string>>

export function tasksFor(data: Data, day: TaskDay) {
  return typeof day === 'number' ? data.routine[day] : getDay(data, day)
}

export function removeSelected(data: Data, today: string, selection: TaskSelection): Data {
  const omissions = { ...data.omissions }
  let next = data
  for (const [day, ids] of selection) {
    if (!ids.size) continue
    const rows = tasksFor(next, day)
    const keep = rows.filter((b) => !ids.has(b.id))
    if (keep.length === rows.length) continue
    const date = typeof day === 'string' ? day : undefined
    for (const b of rows) {
      if (ids.has(b.id)) rememberOmission(data, omissions, date ?? 'w' + day, b, date)
    }
    // Materialize the visible day in one pass so removing a monthly overlay
    // and either half of a split block cannot bring back a hidden task.
    next = editSchedule(next, today, typeof day === 'number' ? { repeat: day } : { date: day }, keep)
  }
  return next === data ? data : { ...next, omissions }
}

export function clearSchedules(data: Data, includeWindows: boolean): Data {
  return {
    ...captureCompletions(data),
    routine: everyDay.map(() => []),
    dates: {},
    hours: {},
    monthly: undefined,
    omissions: undefined,
    rescue: undefined,
    windows: includeWindows ? [] : data.windows,
    datedWindows: includeWindows ? undefined : data.datedWindows,
    session: data.session?.source ? null : data.session,
  }
}

// Build the exact preview and the change together. Confirmation writes
// this as a single plan edit so one checkpoint restores the whole set.
export function deleteActivity(data: Data, today: string, target: EditTarget, range: DeleteRange) {
  const source = target.block!
  const start = target.date ?? today
  const last = shift(start, 6 - weekday(start))
  const from = start
  const series = data.monthly?.find((r) => r.block.id === source.id)
  const labels: string[] = []
  const skipped: string[] = []
  const omissions = { ...data.omissions }
  let next = data
  function remove(rows: Block[], key: string, label: string, day?: string) {
    const changed = rows.filter((b) => {
      const match = range === 'single' ? source.id === b.id : matches(source, b)
      if (!match) return true
      if (range !== 'single' && (b.pinned || (day && data.done[day]?.includes(b.id)))) {
        skipped.push(label)
        return true
      }
      rememberOmission(data, omissions, key, b, range === 'future' ? undefined : day)
      labels.push(label)
      return false
    })
    return rows.length === changed.length ? rows : changed
  }
  if (range === 'single' && target.repeat !== undefined) {
    const i = target.repeat
    next = updateRoutine(next, today, i, remove(data.routine[i], 'w' + i, weekdays[i]))
  } else if (range === 'future') {
    if (series) {
      labels.push('Monthly from ' + shortDate(from))
      next = {
        ...next,
        monthly: next.monthly?.flatMap((r) =>
          r !== series ? [r] : from <= r.first ? [] : [{ ...r, until: from }],
        ),
      }
    } else {
      for (const i of everyDay) {
        const blocks = remove(data.routine[i], 'w' + i, weekdays[i])
        if (blocks === data.routine[i]) continue
        next = updateRoutine(next, from, i, blocks)
        // Keep upcoming dates that precede a future effective date.
        for (let d = shift(today, i - weekday(today)); d < from; d = shift(d, 7))
          next.dates[d] ??= getDay(data, d)
      }
    }
    const dates = { ...next.dates }
    for (const [day, blocks] of Object.entries(data.dates)) {
      if (day >= from) dates[day] = remove(blocks, day, shortDate(day), day)
    }
    for (const [day, done] of Object.entries(data.done)) {
      if (day < from || data.dates[day]) continue
      if (getDay(data, day).some((b) => matches(source, b) && done.includes(b.id))) {
        dates[day] = remove(getDay(data, day), day, shortDate(day), day)
      }
    }
    next = { ...next, dates }
  } else {
    const dates = { ...data.dates }
    let monthly = data.monthly
    for (let d = start; d <= (range === 'week' ? last : start); d = shift(d, 1)) {
      const rows = getDay(data, d)
      const changed = remove(rows, d, shortDate(d), d)
      if (changed === rows) continue
      if (series) {
        monthly = monthly?.map((r) => (r === series ? { ...r, except: [...(r.except ?? []), d] } : r))
        if (data.dates[d]) dates[d] = data.dates[d].filter((b) => b.id !== source.id)
      } else dates[d] = changed
    }
    next = { ...next, dates, monthly }
  }
  const rescue = next.rescue
  if (labels.length)
    next = {
      ...next,
      omissions,
      rescue: rescue && next.dates[rescue.day] === data.dates[rescue.day] ? rescue : undefined,
    }
  return { data: labels.length ? next : data, labels, skipped, last, start, from }
}
