import {
  at,
  clock,
  everyDay,
  getDay,
  hoursFor,
  minutes,
  omitDefaults,
  overlaps,
  planEdits,
  shift,
  uid,
  weekday,
  weekdays,
  withHistory,
  type Block,
  type Data,
  type Kind,
  type PlannedActivity,
  type Prefs,
  type SavedIdea,
  type WindowRule,
} from './model'

const weekdaysOnly = [0, 1, 2, 3, 4]
type Location = PlannedActivity['location']

function activity(
  id: string,
  kind: Kind,
  title: string,
  message: string,
  days: number[],
  length: number,
  location?: Location,
): PlannedActivity {
  return {
    id,
    kind,
    title,
    message,
    days,
    length,
    location,
    time: null,
    offline: true,
    overrides: everyDay.map(() => null),
  }
}

export function setupFor(data: Data): PlannedActivity[] {
  if (data.weeklySetup) return data.weeklySetup.map(sharedMealLocation)
  const p = data.prefs
  const gym = p.week?.gym
  const meals = (id: string, title: string, length: number, outside: number[]) =>
    sharedMealLocation({
      ...activity(id, 'meal', title, '', everyDay, length, 'Home'),
      overrides: everyDay.map((i) => (outside.includes(i) ? ({ location: 'Outside' } as const) : null)),
    })
  return [
    activity(
      'morning-walk',
      'walk',
      'Morning walk',
      'Put your shoes on and step outside.',
      p.walk ? everyDay : [],
      20,
    ),
    meals('breakfast', 'Breakfast', 20, []),
    activity(
      'focus',
      'focus',
      'Focus sprint',
      'Open one task and take the first step.',
      p.focus || p.cafe ? weekdaysOnly : [],
      25,
      p.cafe && !p.focus ? 'Café' : 'Home',
    ),
    ...(p.cafe && p.focus
      ? [
          activity(
            'cafe-focus',
            'focus',
            'Focus at a café',
            'Settle in, then open the one task you came to work on.',
            weekdaysOnly,
            25,
            'Café',
          ),
        ]
      : []),
    {
      ...activity(
        'gym',
        'gym',
        'Go to the gym',
        'Put your shoes on and start with a warm-up.',
        p.gym ? (gym?.days ?? [0, 2, 4]) : [],
        gym?.length ?? 60,
      ),
      time: gym?.time ?? null,
      overrides: gym?.times.map((time) => (time === null ? null : { time })) ?? everyDay.map(() => null),
    },
    meals('lunch', 'Lunch', 45, p.week?.lunchOut ?? (p.outside ? everyDay : [])),
    meals('dinner', 'Dinner', 45, p.week?.dinnerOut ?? []),
    activity(
      'reflection',
      'reflect',
      'Quiet reflection',
      'Put the phone away and take a few quiet breaths.',
      p.quiet ? everyDay : [],
      10,
    ),
  ]
}

// Earlier plans used a Home default plus seven Outside overrides. Expose
// the actual shared location and retain independent time and length edits.
function sharedMealLocation(item: PlannedActivity): PlannedActivity {
  if (item.kind !== 'meal') return item
  const location = item.overrides[0]?.location
  if (!location || !item.overrides.every((day) => day?.location === location)) return item
  return {
    ...item,
    location,
    overrides: item.overrides.map((day) => {
      const { location, ...other } = day!
      return Object.keys(other).length ? other : null
    }),
  }
}

export function fromIdea(idea: Omit<SavedIdea, 'id' | 'category'>, days: number[]): PlannedActivity {
  return {
    ...activity(
      uid(),
      idea.kind,
      idea.title,
      idea.message,
      days,
      idea.length,
      idea.kind === 'focus' ? 'Home' : undefined,
    ),
    offline: idea.offline,
    preferred: idea.start,
  }
}

export function addFocus(): PlannedActivity {
  return activity(
    uid(),
    'focus',
    'Focus sprint',
    'Open one task and take the first step.',
    weekdaysOnly,
    25,
    'Home',
  )
}

export function preferredTime(item: PlannedActivity, wake: number, bed: number) {
  const preferred =
    (
      {
        'morning-walk': wake,
        breakfast: wake + 25,
        focus: wake + 90,
        'cafe-focus': 780,
        lunch: 720,
        gym: 1020,
        dinner: 1110,
        reflection: bed - 45,
      } as Record<string, number>
    )[item.id] ??
    item.preferred ??
    (item.kind === 'focus' ? wake + 120 : wake + 180)
  return Math.max(wake, Math.min(preferred, bed - item.length))
}

type Busy = Pick<Block, 'start' | 'end'>
export function closestGap(
  busy: Busy[],
  earliest: number,
  latest: number,
  length: number,
  preferred: number,
) {
  let from = earliest
  let best: number | undefined
  for (const next of [...busy, { start: latest, end: latest }].sort((a, b) => a.start - b.start)) {
    const end = Math.min(next.start, latest)
    if (end - from >= length) {
      const candidate = Math.max(from, Math.min(preferred, end - length))
      if (best === undefined || Math.abs(candidate - preferred) < Math.abs(best - preferred))
        best = candidate
    }
    from = Math.max(from, next.end)
    if (from >= latest) break
  }
  return best
}

export function activityTitle(item: PlannedActivity, location = item.location) {
  const title = item.title.trim()
  if (!location) return title
  if (item.kind === 'focus') {
    if (title === 'Focus sprint' || title === 'Focus at a café')
      return location === 'Café' ? 'Focus at a café' : 'Focus sprint'
    if (location === 'Café' && !/caf[ée]/i.test(title)) return title.slice(0, 43) + ' · Café'
  }
  if (item.kind === 'meal') {
    if (location === 'Outside') return title + ' outside'
    if (item.id !== 'breakfast') return title + ' at home'
  }
  return title
}

function toBlock(item: PlannedActivity, start: number, length: number, location: Location): Block {
  const title = activityTitle(item, location)
  const message =
    item.message ||
    (item.kind === 'meal'
      ? location === 'Outside'
        ? 'Take your meal outside. Enjoy it away from a screen.'
        : 'Make something simple and sit down away from your desk.'
      : '')
  const slot = (
    {
      'morning-walk': 0,
      breakfast: 45,
      focus: 90,
      'cafe-focus': 360,
      lunch: 300,
      gym: 961,
      dinner: 660,
      reflection: 855,
    } as Record<string, number>
  )[item.id]
  return {
    id: 'planned-' + item.id,
    kind: item.kind,
    start,
    end: start + length,
    title: title.slice(0, 50),
    message,
    offline: item.offline,
    edited: false,
    slot,
  }
}

type Conflict = {
  id: string
  label: string
  title: string
  suggestion?: string
}
export function buildWeek(
  data: Data,
  prefs: Prefs,
  setup: PlannedActivity[],
  windows: WindowRule[],
  today: string,
  first: string,
  repeat: boolean,
  keep: boolean,
  now: Date,
  changedWindows: boolean,
  acceptAlternatives = false,
) {
  const { wake, bed } = prefs
  const conflicts: Conflict[] = []
  let recurringSetup = setup
  const sort = (rows: Block[]) => rows.sort((a, b) => a.start - b.start)
  const { dates, hours } = repeat
    ? withHistory(data, first)
    : { dates: { ...data.dates }, hours: { ...data.hours } }
  const datedWindows = { ...data.datedWindows }
  const sessions =
    data.session && data.session.start <= +now && data.session.end > +now ? data.session : null
  // An overnight window belongs to the date on which it began. Its end
  // must survive a change to the weekly schedule made the next morning.
  if (repeat && changedWindows) {
    const yesterday = shift(today, -1)
    if (
      [...data.windows, ...windows].some((w) => w.end < w.start && w.days.includes(weekday(yesterday)))
    )
      datedWindows[yesterday] ??= data.windows
  }
  const frozenToday = repeat && first !== today
  if (frozenToday) {
    dates[today] = getDay(data, today)
    const old = hoursFor(data, today)
    hours[today] = { wake: old.wake, bed: old.bed }
    if (changedWindows) datedWindows[today] ??= data.windows
  }
  const recurringKept = everyDay.map((i) => {
    const edits = keep ? planEdits(data, i) : []
    return data.routine[i].filter((b) => b.pinned || edits.includes(b))
  })
  function placeDay(i: number, label: string, fixed: Block[], occupied: Busy[], date?: string) {
    const rows = [...fixed]
    const busy = [...rows, ...occupied]
    // Both the routine and each exception start from the requested times.
    // The routine's alternatives must not change this week's offers.
    const candidates = setup
      .filter((item) => item.days.includes(i))
      .map((item) => {
        const override = item.overrides[i]
        return {
          item,
          length: override?.length ?? item.length,
          time: override?.time !== undefined ? override.time : item.time,
          location: override?.location ?? item.location,
        }
      })
    const displaced: typeof candidates = []
    const flexible: typeof candidates = []
    // Reserve all exact starts before suggesting a replacement. A moved
    // visit must never displace another exact appointment later that day.
    for (const candidate of candidates) {
      const { item, length, time, location } = candidate
      const sample = toBlock(item, wake, length, location)
      if (
        fixed.some(
          (b) =>
            b.id === sample.id ||
            (sample.slot !== undefined && sample.slot === b.slot && b.kind === sample.kind),
        )
      )
        continue
      if (
        keep &&
        (!omitDefaults(data, 'w' + i, [sample]).length ||
          (date && !omitDefaults(data, date, [sample]).length))
      )
        continue
      if (time === null) {
        flexible.push(candidate)
        continue
      }
      const block = toBlock(item, time, length, location)
      if (time < wake || block.end > bed || busy.some((b) => b.start < block.end && b.end > time)) {
        displaced.push(candidate)
        continue
      }
      rows.push(block)
      busy.push(block)
    }
    // Alternative times must fit together, even though a user can still
    // skip all of them and let flexible activities use those open slots.
    const offers: Busy[] = []
    for (const { item, length, time, location } of [...displaced, ...flexible]) {
      const preferred = time ?? preferredTime({ ...item, length }, wake, bed)
      const available = time === null ? busy : [...busy, ...offers]
      const best = closestGap(available, wake, bed, length, preferred)
      if (best === undefined || (time !== null && !acceptAlternatives)) {
        if (best !== undefined) offers.push({ start: best, end: best + length })
        conflicts.push({
          id: label + item.id,
          label,
          title: activityTitle(item, location),
          suggestion: best === undefined ? undefined : clock(best),
        })
        continue
      }
      if (!date && time !== null) {
        recurringSetup = recurringSetup.map((row) =>
          row.id !== item.id
            ? row
            : {
                ...row,
                overrides: row.overrides.map((override, day) =>
                  day === i ? { ...override, time: best } : override,
                ),
              },
        )
      }
      const block = toBlock(item, best, length, location)
      rows.push(block)
      busy.push(block)
    }
    return sort(rows)
  }

  const routine = repeat
    ? everyDay.map((i) => placeDay(i, weekdays[i] + ' routine', recurringKept[i], []))
    : data.routine
  for (const offset of everyDay) {
    const day = shift(first, offset)
    const index = weekday(day)
    const original = getDay(data, day)
    const done = data.done[day] ?? []
    const editing = keep && data.dates[day] ? planEdits(data, index, day) : []
    const source = day === today ? sessions?.source : undefined
    const datedFixed = original.filter(
      (b) => done.includes(b.id) || b.id === source?.id || (data.dates[day] && b.pinned),
    )
    // A temporary timer from Easy mode or the decision wizard reserves
    // only its running interval and never becomes a saved agenda item.
    const fixed = [...datedFixed]
    for (const b of [
      ...recurringKept[index].filter((b) => b.pinned),
      ...editing,
      ...recurringKept[index].filter((b) => !b.pinned),
    ]) {
      if (
        !fixed.some((f) => f.id === b.id || overlaps(f, b)) &&
        (b.pinned || !keep || omitDefaults(data, day, [b]).length)
      )
        fixed.push(b)
    }
    const monthly = getDay({ ...data, dates: { ...data.dates, [day]: sort([...fixed]) } }, day).filter(
      (b) => data.monthly?.some((rule) => rule.block.id === b.id) && !fixed.some((f) => f.id === b.id),
    )
    const occupied: Busy[] = [...monthly]
    if (day === today && sessions && !datedFixed.some((b) => b.id === sessions.source?.id)) {
      occupied.push({
        start: minutes(now),
        end: sessions.end >= +at(day, 1440) ? 1440 : minutes(new Date(sessions.end - 1)) + 1,
      })
    }
    const rows = placeDay(index, weekdays[index] + ' ' + day, fixed, occupied, day)
    const same = JSON.stringify(rows) === JSON.stringify(routine[index])
    if (repeat && same) delete dates[day]
    else dates[day] = rows
    if (repeat) delete hours[day]
    else hours[day] = { wake, bed }
    if (changedWindows) {
      if (repeat) delete datedWindows[day]
      else datedWindows[day] = windows
    }
  }
  return {
    conflicts,
    data: {
      ...data,
      dates,
      hours,
      routine,
      datedWindows: Object.keys(datedWindows).length ? datedWindows : undefined,
      prefs: repeat ? prefs : data.prefs,
      weeklySetup: repeat ? recurringSetup : data.weeklySetup,
      windows: repeat && changedWindows ? windows : data.windows,
      rescue:
        data.rescue && (data.rescue.day < first || (!repeat && data.rescue.day > shift(first, 6)))
          ? data.rescue
          : undefined,
      omissions: keep
        ? data.omissions
        : Object.fromEntries(
            Object.entries(data.omissions ?? {}).filter(([key]) =>
              key.startsWith('w') ? !repeat : key < first || key > shift(first, 6),
            ),
          ),
    },
  }
}
