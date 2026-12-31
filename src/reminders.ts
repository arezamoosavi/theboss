import {
  at,
  atOccurrence,
  bedtime,
  clock,
  dateKey,
  everyDay,
  getDay,
  minutes,
  quietUntil,
  shift,
  windowsStarting,
  type Data,
} from './model'

export type AlertMode = 'off' | 'tasks' | 'windows' | 'both'
type Event = { title: string; body: string; end: number; phoneEnd?: number; window?: boolean }

// Use the same seven local dates for both exports. A window that began
// yesterday can absorb today's first window without creating another alert.
function periods(data: Data, now: Date) {
  const today = dateKey(now)
  const windows = [-1, ...everyDay, 7]
    .flatMap((offset) => {
      const day = shift(today, offset)
      return windowsStarting(data, day).map((w) => ({
        title: w.title,
        start: +atOccurrence(day, w.start, now),
        end: +atOccurrence(day, w.end + (w.start > w.end ? 1440 : 0), now),
      }))
    })
    .sort((a, b) => a.start - b.start)
  const merged: typeof windows = []
  for (const w of windows) {
    if (w.end <= w.start) continue
    const last = merged.at(-1)
    if (last && last.end >= w.start) last.end = Math.max(last.end, w.end)
    else merged.push(w)
  }
  return merged
}

export function reminderEvents(
  data: Data,
  now: Date,
  mode: Exclude<AlertMode, 'off'> | 'calendar' | 'all',
) {
  const today = dateKey(now)
  const limit = +at(shift(today, 7), 0)
  const events = new Map<number, Event>()
  const windows = periods(data, now)
  if (mode !== 'windows') {
    for (const i of everyDay) {
      const day = shift(today, i)
      for (const b of getDay(data, day)) {
        if (
          data.done[day]?.includes(b.id) ||
          (mode === 'calendar' && !['focus', 'walk', 'bed'].includes(b.kind))
        )
          continue
        const start = +atOccurrence(day, b.start, now)
        const end = +atOccurrence(day, b.end, now)
        if (start <= +now || end <= start) continue
        const phoneEnd = b.offline
          ? +atOccurrence(day, quietUntil(data, day, b.start, b.end), now)
          : windows.find((w) => w.start <= start && w.end > start)?.end
        events.set(start, { title: b.title, body: b.message, end, phoneEnd })
      }
      if (mode === 'calendar' || mode === 'all') {
        const bed = bedtime(data, day)
        if (bed && +bed > +now && +bed < limit && !events.has(+bed)) {
          events.set(+bed, {
            title: 'Time for bed',
            body: 'Put your phone down. Read a page and turn out the light.',
            end: +bed + 300000,
            phoneEnd: +bed + 300000,
          })
        }
      }
    }
  }
  if (mode !== 'tasks') {
    for (const w of windows) {
      if (w.start <= +now || w.start >= limit) continue
      const task = events.get(w.start)
      if (task) {
        if (mode === 'calendar' || mode === 'all') {
          task.end = Math.max(task.end, w.end)
          task.body += '\nPhone-free until ' + clock(minutes(new Date(task.phoneEnd ?? w.end))) + '.'
        }
      } else {
        events.set(w.start, {
          title: w.title,
          body: 'Put your phone down.',
          end: w.end,
          phoneEnd: w.end,
          window: true,
        })
      }
    }
  }
  return [...events].sort(([a], [b]) => a - b)
}

// Scriptable receives just the fields it needs. In particular, never
// include the private window name, completion records or banner messages.
export function iphoneAlerts(data: Data, now: Date, mode: AlertMode) {
  if (mode === 'off') return []
  return reminderEvents(data, now, mode).map(([at, event]) => ({
    at,
    end: event.end,
    title: event.window ? 'Phone-free time' : event.title,
    ...(event.phoneEnd ? { phoneEnd: event.phoneEnd } : {}),
  }))
}
