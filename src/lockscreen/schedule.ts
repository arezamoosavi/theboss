import {
  at,
  atOccurrence,
  clock,
  current,
  dateKey,
  everyDay,
  getDay,
  hoursFor,
  minutes,
  shift,
  weekday,
  windowsStarting,
  type Data,
} from '../model'
import { iphoneAlerts, type AlertMode } from '../reminders'

export type CompanionOptions = { alerts: AlertMode; countdown: boolean }

type Live = ReturnType<typeof current>

export function widgetLabel(status: Live, cues = false, now?: Date) {
  const deadline = status.phoneEnd ?? status.end
  const days =
    status.offline && now ? Math.round((+at(dateKey(deadline), 0) - +at(dateKey(now), 0)) / 86400000) : 0
  return {
    title: status.title,
    phone: status.offline,
    until: clock(minutes(status.end)),
    ...(status.phoneEnd ? { phoneUntil: clock(minutes(status.phoneEnd)) } : {}),
    ...(days ? { phoneDays: days } : {}),
    ...(cues && status.message ? { cue: status.message } : {}),
  }
}

function windowEdges(data: Data, day: string) {
  return [
    ...windowsStarting(data, day).flatMap((w) => (w.end > w.start ? [w.start, w.end] : [w.start])),
    ...windowsStarting(data, shift(day, -1))
      .filter((w) => w.end < w.start)
      .map((w) => w.end),
  ]
}

// Resolve the effective banner here. The iPhone needs only display rows,
// never the app backup, activity IDs, window names, history or usage logs.
function dayRows(data: Data, day: string, cues: boolean) {
  const { wake, bed } = hoursFor(data, day)
  const edges = new Set([
    0,
    wake,
    bed,
    ...windowEdges(data, day),
    ...getDay(data, day).flatMap((b) => [b.start, b.end]),
  ])
  // Include the first real minute after a spring-forward gap even when
  // the change was scheduled during that missing local hour.
  if (at(day, 0).getTimezoneOffset() !== at(day, 1440).getTimezoneOffset()) {
    for (const minute of [...edges]) {
      if (minute < 1440 && minutes(at(day, minute)) !== minute)
        edges.add(minutes(atOccurrence(day, minute, at(day, 0))))
    }
  }
  const rows: (ReturnType<typeof widgetLabel> & { at: number })[] = []
  for (const minute of [...edges].sort((a, b) => a - b)) {
    if (minute >= 1440) continue
    const time = at(day, minute)
    if (minutes(time) !== minute) continue
    const label = widgetLabel(current(data, time), cues, time)
    const prev = rows.at(-1)
    if (
      prev &&
      prev.title === label.title &&
      prev.phone === label.phone &&
      prev.until === label.until &&
      prev.phoneUntil === label.phoneUntil &&
      prev.phoneDays === label.phoneDays &&
      prev.cue === label.cue
    )
      continue
    rows.push({ at: minute, ...label })
  }
  return rows
}

function timerRows(data: Data, now: Date, cues: boolean) {
  const { session } = current(data, now)
  if (!session) return []
  const today = dateKey(now)
  const boundaries = [today, shift(today, 1)].flatMap((day) =>
    [0, ...windowEdges(data, day)]
      .map((m) => +atOccurrence(day, m, now))
      .filter((t) => t > +now && t < session.end),
  )
  return [...new Set([+now, ...boundaries])]
    .sort((a, b) => a - b)
    .map((from) => ({
      from,
      end: session.end,
      ...widgetLabel(current(data, new Date(from)), cues, new Date(from)),
    }))
}

export function widgetPlan(data: Data, now: Date, cues = false, options?: CompanionOptions) {
  const today = dateKey(now)
  // Use a reference Monday to compile the recurring wall-clock schedule
  // separately from the next seven dates and their customizations.
  const base = {
    ...data,
    monthly: undefined,
    datedWindows: undefined,
    dates: {},
    hours: {},
    done: {},
    session: null,
  }
  const week = everyDay.map((i) => dayRows(base, shift('2024-01-01', i), cues))
  const planned = { ...data, session: null }
  const dates: Record<string, ReturnType<typeof dayRows>> = {}
  for (const i of everyDay) {
    const day = shift(today, i)
    const rows = dayRows(planned, day, cues)
    if (JSON.stringify(rows) !== JSON.stringify(week[weekday(day)])) dates[day] = rows
  }
  return {
    format: 'daymark-widget-1',
    created: +now,
    week,
    dates,
    timers: timerRows(data, now, cues),
    ...(options?.countdown ? { countdown: true } : {}),
    ...(options && options.alerts !== 'off' ? { alerts: iphoneAlerts(data, now, options.alerts) } : {}),
  }
}

export function widgetFile(data: Data, cues: boolean, options?: CompanionOptions) {
  const text = JSON.stringify(widgetPlan(data, new Date(), cues, options))
  if (text.length > 2000000) throw new Error('Plan too large')
  return new File([text], 'Daymark-widget.txt', { type: 'text/plain' })
}
