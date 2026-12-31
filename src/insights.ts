import { everyDay, getDay, isActive, shift, type Data } from './model'

// A checkmark is evidence of completion, never of duration. A timer ending
// is a separate signal, since several sprints can belong to one work block.
export function weekSummary(data: Data, today: string) {
  const days = everyDay.map((i) => shift(today, i - 6))
  const checked = days.flatMap((day) =>
    getDay(data, day)
      .filter((b) => data.done[day]?.includes(b.id))
      .map((b) => ({
        day,
        kind: b.kind,
        offline:
          b.offline ||
          data.windows.some(
            (w) =>
              isActive(w, day, b.start) && (w.end > w.start || b.start < w.end ? b.end <= w.end : true),
          ),
      })),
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
