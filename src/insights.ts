import { everyDay, getDay, quietUntil, shift, weekday, type Data, type Block } from './model'

function snapshot(data: Data, day: string, block: Block) {
  return { kind: block.kind, offline: block.offline || quietUntil(data, day, block.start) >= block.end }
}

// A legacy checkmark can only be reconstructed from the last known plan.
// Freeze it before editing that plan or changing any phone-free rules.
export function captureCompletions(data: Data): Data {
  const completed = { ...data.completed }
  let changed = false
  for (const [day, ids] of Object.entries(data.done)) {
    const records = { ...completed[day] }
    for (const id of ids) {
      if (Object.hasOwn(records, id)) continue
      const block = getDay(data, day).find((b) => b.id === id)
      if (!block) continue
      records[id] = snapshot(data, day, block)
      changed = true
    }
    completed[day] = records
  }
  return changed ? { ...data, completed } : data
}

export function toggleDone(data: Data, day: string, id: string, effectiveBlock?: Block): Data {
  const ids = data.done[day] ?? []
  const blocks = getDay(data, day)
  const records = { ...data.completed?.[day] }
  const done = ids.includes(id)
  if (done) delete records[id]
  else {
    const b = effectiveBlock ?? blocks.find((b) => b.id === id)
    if (!b) return data
    records[id] = snapshot(data, day, b)
  }
  return {
    ...data,
    // A checkmark for one side of a split block belongs to that
    // occurrence. Keep the two halves and the monthly item together.
    dates:
      !effectiveBlock && blocks !== (data.dates[day] ?? data.routine[weekday(day)])
        ? { ...data.dates, [day]: blocks }
        : data.dates,
    done: { ...data.done, [day]: done ? ids.filter((i) => i !== id) : [...ids, id] },
    completed: { ...data.completed, [day]: records },
  }
}

// A checkmark records a planned activity, never measured time or phone use.
export function weekSummary(data: Data, today: string) {
  const days = everyDay.map((i) => shift(today, i - 6))
  const checked = days.flatMap((day) =>
    (data.done[day] ?? []).flatMap((id) => {
      const record = data.completed?.[day]?.[id]
      if (record) return [{ day, ...record }]
      const b = getDay(data, day).find((b) => b.id === id)
      return b ? [{ day, ...snapshot(data, day, b) }] : []
    }),
  )
  const walks = checked.filter((b) => b.kind === 'walk')
  const outside = days.flatMap((day) => (data.outside?.[day] == null ? [] : [data.outside[day]]))
  const screen = days.filter((day) => data.usage[day] != null)
  const last = screen.at(-1),
    previous = screen.at(-2)
  return {
    days,
    walks: walks.length,
    walkDays: new Set(walks.map((b) => b.day)),
    reading: checked.filter((b) => b.kind === 'read').length,
    focus: checked.filter((b) => b.kind === 'focus').length,
    offline: checked.filter((b) => b.offline).length,
    timers: days.reduce((sum, d) => sum + (data.sprints?.[d] ?? 0), 0),
    outside: outside.length ? outside.reduce((sum, n) => sum + n, 0) : undefined,
    entries: outside.length,
    trend:
      last && previous
        ? { last, previous, change: data.usage[last].total - data.usage[previous].total }
        : null,
  }
}

export const appNameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()

export function recentAppNames(data: Data) {
  const names = new Map<string, string>()
  for (const day of Object.keys(data.usage).sort().reverse()) {
    for (const app of data.usage[day].apps) {
      const key = appNameKey(app.name)
      if (!names.has(key)) names.set(key, app.name)
    }
  }
  return [...names.values()]
}

export function appHistory(data: Data, days: string[]) {
  const apps = new Map<string, { name: string; readings: { day: string; minutes: number }[] }>()
  for (const day of days) {
    for (const entry of data.usage[day]?.apps ?? []) {
      const key = appNameKey(entry.name)
      const app = apps.get(key) ?? { name: entry.name, readings: [] }
      const reading = app.readings.at(-1)
      if (reading?.day === day) reading.minutes = Math.max(reading.minutes, entry.minutes)
      else app.readings.push({ day, minutes: entry.minutes })
      apps.set(key, app)
    }
  }
  return [...apps.values()].sort((a, b) => a.name.localeCompare(b.name))
}
