import { z } from 'zod'
import { defaultMix, soundSchema } from './sound/catalog'

export const habits = {
  focus: ['Focus sprint', 'Phone away. One task, full attention.', true],
  walk: ['Go for a walk', 'Put your phone down. Look up at the trees.', true],
  read: ['Read a book', 'Find a quiet spot. Start with one page.', true],
  break: ['Take a break', 'Look out the window. Take three slow breaths.', true],
  gym: ['Go to the gym', 'Put your shoes on. Start with a warm-up.', true],
  meal: ['Lunch outside', 'Step outside. Enjoy your food without a screen.', true],
  cafe: ['Work at a café', 'Order something you like. Open just one task.', true],
  work: ['Light work', 'Pick one small task and see it through.', false],
  movie: ['Movie night', 'Choose one movie. Leave your phone in another room.', true],
  reflect: ['Quiet time', 'Be still for a moment. Name one thing you’re grateful for.', true],
  bed: ['Time for bed', 'Put the phone away. Read a page, then lights out.', true],
  free: ['Free time', 'Leave the screen behind. Do one thing you enjoy.', false],
  custom: ['New activity', 'Take the first small step.', false],
} as const
export type Kind = keyof typeof habits
export const quick = [
  ['focus', 'Focus', 25],
  ['walk', 'Walk', 20],
  ['read', 'Read', 20],
  ['break', 'Break', 10],
] as const
const id = z.string().min(1).max(100)
const start = z.int().min(0).max(1439)
const end = z.int().min(1).max(1440)
const name = z.string().trim().min(1).max(50)
const kind = z.enum(Object.keys(habits) as Kind[])
export const blockSchema = z
  .strictObject({
    id,
    kind,
    title: name,
    message: z.string().max(120),
    offline: z.boolean(),
    pinned: z.boolean().optional(),
    edited: z.boolean().optional(),
    slot: start.optional(),
    start,
    end,
  })
  .refine((b) => b.start < b.end)
export type Block = z.infer<typeof blockSchema>
export const categories = ['Move', 'Reset', 'Make', 'Connect'] as const
export type Category = (typeof categories)[number]
const savedIdea = z
  .strictObject({
    id,
    title: name,
    category: z.enum(categories),
    kind,
    start,
    length: z.int().positive(),
    message: z.string().max(120),
    offline: z.boolean(),
  })
  .refine((item) => item.start + item.length <= 1440)
export type SavedIdea = z.infer<typeof savedIdea>
const librarySchema = z
  .array(savedIdea)
  .refine((items) => new Set(items.map((item) => item.id)).size === items.length)
export const libraryRecord = z.strictObject({ schema: z.literal(1), items: librarySchema.optional() })
const daySchema = z
  .array(blockSchema)
  .max(1440)
  .refine(
    (bs) =>
      bs.every((b, i) => !i || bs[i - 1].end <= b.start) &&
      new Set(bs.map((b) => b.id)).size === bs.length,
  )
export const windowSchema = z
  .strictObject({
    id,
    title: name,
    start,
    end: start,
    enabled: z.boolean(),
    days: z.array(z.int().min(0).max(6)).min(1).max(7),
  })
  .refine((w) => w.start !== w.end)
export type WindowRule = z.infer<typeof windowSchema>
const daysSchema = z
  .array(z.int().min(0).max(6))
  .max(7)
  .refine((days) => new Set(days).size === days.length)
const placeChoice = z.enum(['Home', 'Café', 'Outside'])
const activitySettings = {
  time: start.nullable(),
  length: z.int().min(1).max(1440),
  location: placeChoice.optional(),
}
export const plannedActivitySchema = z.strictObject({
  id: z.string().min(1).max(80),
  kind,
  title: name,
  message: z.string().max(120),
  offline: z.boolean(),
  days: daysSchema,
  ...activitySettings,
  preferred: start.optional(),
  overrides: z
    .array(
      z
        .strictObject({
          time: activitySettings.time.optional(),
          length: activitySettings.length.optional(),
          location: activitySettings.location,
        })
        .nullable(),
    )
    .length(7),
})
export type PlannedActivity = z.infer<typeof plannedActivitySchema>
export const weeklySetupSchema = z
  .array(plannedActivitySchema)
  .refine((activities) => new Set(activities.map((item) => item.id)).size === activities.length)
export const datedWindowsSchema = z.record(z.iso.date(), z.array(windowSchema))
export const plannerRecord = z.strictObject({
  schema: z.literal(1),
  weeklySetup: weeklySetupSchema.optional(),
  datedWindows: datedWindowsSchema.optional(),
})
const weekSchema = z.strictObject({
  gym: z
    .strictObject({
      days: daysSchema,
      time: start,
      length: z.int().min(1).max(240),
      times: z.array(start.nullable()).length(7),
    })
    .optional(),
  lunchOut: daysSchema.optional(),
  dinnerOut: daysSchema.optional(),
})
const monthlySchema = z
  .array(
    z.strictObject({
      first: z.iso.date(),
      block: blockSchema,
      splitId: id,
      until: z.iso.date().optional(),
      except: z.array(z.iso.date()).optional(),
    }),
  )
  .refine((rows) => new Set(rows.map((r) => r.block.id)).size === rows.length)
const omissionsSchema = z.record(
  z.union([z.iso.date(), z.string().regex(/^w[0-6]$/)]),
  z.array(
    z.union([
      z.strictObject({ slot: start, kind, title: name }),
      z.strictObject({ id, kind, title: name }),
    ]),
  ),
)
export const patternsSchema = z.strictObject({
  schema: z.literal(1),
  week: weekSchema.optional(),
  monthly: monthlySchema.optional(),
  omissions: omissionsSchema.optional(),
})
export type WeekChoices = z.infer<typeof weekSchema>
export type Monthly = z.infer<typeof monthlySchema>[number]
const prefSchema = z
  .strictObject({
    wake: start,
    bed: end,
    walk: z.boolean(),
    gym: z.boolean(),
    week: weekSchema.optional(),
    focus: z.boolean(),
    cafe: z.boolean(),
    outside: z.boolean(),
    quiet: z.boolean(),
    leisure: z.array(z.enum(['movie', 'read', 'walk', 'free', 'reflect'])).min(1),
  })
  .refine((p) => p.bed - p.wake >= 300)
export type Prefs = z.infer<typeof prefSchema>
const quickSchema = z
  .strictObject({
    kind,
    start: z.int().nonnegative(),
    end: z.int().positive(),
    source: blockSchema.optional(),
  })
  .refine((q) => q.end > q.start)
export type Session = z.infer<typeof quickSchema>
const usageSchema = z.strictObject({
  total: z.int().min(0).max(1440),
  apps: z.array(z.strictObject({ name, minutes: z.int().min(0).max(1440) })),
})
export type Usage = z.infer<typeof usageSchema>
export const dataSchema = z.strictObject({
  version: z.literal(1),
  library: librarySchema.optional(),
  prefs: prefSchema,
  monthly: monthlySchema.optional(),
  omissions: omissionsSchema.optional(),
  hours: z
    .record(
      z.iso.date(),
      z.strictObject({ wake: start, bed: end }).refine((h) => h.wake < h.bed),
    )
    .default({}),
  routine: z.array(daySchema).length(7),
  dates: z.record(z.iso.date(), daySchema),
  windows: z.array(windowSchema),
  weeklySetup: weeklySetupSchema.optional(),
  datedWindows: datedWindowsSchema.optional(),
  done: z.record(z.iso.date(), z.array(id)),
  session: quickSchema.nullable(),
  completed: z
    .record(z.iso.date(), z.record(id, z.strictObject({ kind, offline: z.boolean() })))
    .optional(),
  sprints: z.record(z.iso.date(), z.int().nonnegative()).optional(),
  outside: z.record(z.iso.date(), z.int().min(0).max(1440)).optional(),
  rescue: z
    .strictObject({ day: z.iso.date(), original: daySchema, fromRoutine: z.boolean() })
    .optional(),
  sound: soundSchema.default(defaultMix),
  banner: z.boolean(),
  notices: z.boolean(),
  large: z.boolean(),
  systemFont: z.boolean(),
  usage: z.record(z.iso.date(), usageSchema),
  visible: z.record(z.iso.date(), z.number().nonnegative()),
})
export type Data = z.infer<typeof dataSchema>
export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const everyDay = weekdays.map((_, i) => i)
export const uid = () => crypto.randomUUID()
export const pad = (n: number) => String(n).padStart(2, '0')
export const clock = (m: number) => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60)
export const parseTime = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5))
export const minutes = (d: Date) => d.getHours() * 60 + d.getMinutes()
export const duration = (m: number) =>
  m < 60 ? m + ' min' : Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + (m % 60) + ' min' : '')
export const dateKey = (d: Date) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
export function at(day: string, time = 720) {
  const d = new Date(day + 'T00:00:00')
  d.setHours(0, time, 0, 0)
  return d
}
// Local clocks repeat at the autumn transition. Pick the occurrence on the
// same side of the change as the live clock, only if the wall time matches.
export function atOccurrence(day: string, time: number, now: Date) {
  const first = at(day, time)
  // A spring-forward gap has no instant at that wall time. End a block
  // at the jump, rather than silently extending it by the missing hour.
  const wall = ((time % 1440) + 1440) % 1440
  if (minutes(first) > wall) {
    const boundary = new Date(first)
    while (
      minutes(new Date(+boundary - 60000)) > wall &&
      minutes(new Date(+boundary - 60000)) < minutes(boundary)
    ) {
      boundary.setTime(+boundary - 60000)
    }
    return boundary
  }
  const offset = now.getTimezoneOffset() - first.getTimezoneOffset()
  if (!offset) return first
  const candidate = new Date(+first + offset * 60000)
  return dateKey(candidate) === dateKey(first) && minutes(candidate) === minutes(first)
    ? candidate
    : first
}
export function shift(day: string, n: number) {
  const d = at(day)
  d.setDate(d.getDate() + n)
  return dateKey(d)
}
export const weekday = (day: string) => (at(day).getDay() + 6) % 7
export const longDate = (day: string) =>
  at(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
export const shortDate = (day: string) =>
  at(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
export const overlaps = (a: Block, b: Block) => a.start < b.end && b.start < a.end

// Monthly activities use local dates. The 29th–31st fall on the last day
// in shorter months and return to the original day the next month.
export function occurs(rule: Monthly, day: string) {
  if (day < rule.first || (rule.until && day >= rule.until) || rule.except?.includes(day)) return false
  const anchor = Number(rule.first.slice(-2))
  const number = Number(day.slice(-2))
  return number === anchor || (number < anchor && shift(day, 1).endsWith('-01'))
}
export function getDay(data: Data, day: string) {
  let blocks = data.dates[day] ?? data.routine[weekday(day)]
  for (const rule of data.monthly ?? []) {
    const block = rule.block
    if (
      !occurs(rule, day) ||
      blocks.some(
        (b) => b.id === block.id || (overlaps(b, block) && (b.pinned || data.done[day]?.includes(b.id))),
      )
    )
      continue
    // A stable split identity keeps the second half checkable after reload.
    blocks = place(
      blocks.filter((b) => !b.id.startsWith('planned-') || !overlaps(b, block)),
      block,
      rule.splitId,
    )
  }
  return blocks
}
export function makeBlock(
  kind: Kind,
  start: number,
  end: number,
  title?: string,
  message?: string,
): Block {
  const [label, cue, offline] = habits[kind]
  return { id: uid(), kind, start, end, title: title ?? label, message: message ?? cue, offline }
}

export const defaults: Prefs = {
  wake: 420,
  bed: 1380,
  walk: true,
  gym: true,
  focus: true,
  cafe: true,
  outside: true,
  quiet: true,
  leisure: ['read', 'movie', 'walk'],
}
// A 07:00–23:00 reference day. Stretch the daytime blocks to match the user's hours.
export function generate(p: Prefs, index: number): Block[] {
  const day: Block[] = []
  const scale = (m: number) =>
    m === 960 ? p.bed : p.wake + 5 * Math.round((m * (p.bed - p.wake)) / 960 / 5)
  function add(m: number, kind: Kind, title?: string, message?: string) {
    const from = scale(m)
    if (day.length) day[day.length - 1].end = from
    day.push({ ...makeBlock(kind, from, p.bed, title, message), edited: false, slot: m })
  }
  const weekend = index >= 5
  const leisure = p.leisure[index % p.leisure.length]
  if (p.walk) add(0, 'walk', 'Morning walk', 'Put your phone down. Step outside for some fresh air.')
  else add(0, p.quiet ? 'reflect' : 'free', 'Slow morning', 'Open the curtains. Drink a glass of water.')
  add(45, 'meal', 'Breakfast', 'Eat slowly. Let the day start without a screen.')
  if (p.quiet) add(75, 'reflect', 'Morning reflection')
  if (!weekend && p.focus) {
    add(90, 'focus')
    add(180, 'break', 'Coffee break')
    add(210, 'focus')
  } else if (!weekend) add(90, 'work')
  else {
    add(90, p.gym && !p.week?.gym ? 'gym' : p.walk ? 'walk' : 'free')
    add(180, leisure)
  }
  if (p.week?.lunchOut?.includes(index) ?? p.outside) add(300, 'meal')
  else add(300, 'meal', 'Lunch at home', 'Make a simple lunch. Take a seat away from your desk.')
  if (weekend) add(360, p.walk ? 'walk' : 'free', p.walk ? 'Explore outside' : 'Free time')
  else add(360, p.cafe ? 'cafe' : p.focus ? 'focus' : 'work')
  add(450, p.walk ? 'walk' : 'break', p.walk ? 'Afternoon walk' : 'Afternoon break')
  add(480, weekend ? 'free' : 'work')
  add(600, p.gym && !p.week?.gym && !weekend && index % 2 === 0 ? 'gym' : p.walk ? 'walk' : 'free')
  if (p.week?.dinnerOut?.includes(index))
    add(660, 'meal', 'Dinner outside', 'Pick a place to eat. Leave your phone in your pocket.')
  else
    add(
      660,
      'meal',
      p.week?.dinnerOut ? 'Dinner at home' : 'Dinner',
      'Slow down. Enjoy your meal without scrolling.',
    )
  add(720, leisure)
  add(855, p.quiet ? 'reflect' : 'free', p.quiet ? 'Evening reflection' : 'Unwind')
  add(
    900,
    p.leisure.includes('read') ? 'read' : 'bed',
    'Wind down',
    p.leisure.includes('read')
      ? 'Stop scrolling. Pick up your book and read a few pages.'
      : 'Dim the lights and get ready for bed.',
  )
  const gym = p.week?.gym
  if (!p.gym || !gym?.days.includes(index)) return day
  const start = gym.times[index] ?? gym.time
  const end = start + gym.length
  if (start < p.wake || end > p.bed) return day
  const session = { ...makeBlock('gym', start, end), edited: false, slot: 961 }
  // Keep the entire meal when gym time moves over it. Prefer eating
  // afterwards with the same duration, otherwise try the preceding gap.
  const meals = day.filter((b) => b.kind === 'meal' && overlaps(b, session))
  let rows = place(day, session)
  for (const meal of meals) {
    const length = meal.end - meal.start
    const alternatives = [end, start - length].map((t) => ({ ...meal, start: t, end: t + length }))
    const moved = alternatives.find(
      (option) =>
        option.start >= p.wake &&
        option.end <= p.bed &&
        !rows.some(
          (b) =>
            b.id !== meal.id &&
            b.slot !== meal.slot &&
            (b.kind === 'meal' || b.kind === 'gym' || b.slot === 900) &&
            overlaps(b, option),
        ),
    )
    if (moved)
      rows = place(
        rows.filter((b) => b.slot !== meal.slot),
        moved,
      )
  }
  return rows
}
export function initialData(): Data {
  return {
    version: 1,
    prefs: defaults,
    hours: {},
    routine: everyDay.map((i) => generate(defaults, i)),
    dates: {},
    windows: [
      { id: uid(), title: 'Morning offline', start: 420, end: 510, enabled: true, days: everyDay },
      { id: uid(), title: 'Evening offline', start: 1260, end: 420, enabled: true, days: everyDay },
    ],
    done: {},
    session: null,
    sound: defaultMix,
    banner: true,
    notices: false,
    large: false,
    systemFont: false,
    visible: {},
    usage: {},
  }
}
export function isActive(w: WindowRule, day: string, m: number) {
  if (!w.enabled) return false
  const i = weekday(day)
  if (w.start < w.end) return w.days.includes(i) && m >= w.start && m < w.end
  return (w.days.includes(i) && m >= w.start) || (w.days.includes((i + 6) % 7) && m < w.end)
}
export function windowsStarting(data: Data, day: string) {
  return (data.datedWindows?.[day] ?? data.windows).filter(
    (w) => w.enabled && w.days.includes(weekday(day)),
  )
}

export function activePhoneWindows(data: Data, day: string, minute: number) {
  return [
    ...windowsStarting(data, shift(day, -1)).filter((w) => w.end < w.start && minute < w.end),
    ...windowsStarting(data, day).filter(
      (w) => minute >= w.start && (w.end < w.start || minute < w.end),
    ),
  ]
}

// Include touching windows and the previous night's spillover.
export function quietUntil(data: Data, day: string, minute: number, activityEnd = minute) {
  const intervals = [-1, 0, 1, 2].flatMap((offset) =>
    windowsStarting(data, shift(day, offset)).map((w) => ({
      start: w.start + offset * 1440,
      end: w.end + (offset + Number(w.end < w.start)) * 1440,
    })),
  )
  let end = activityEnd
  for (const w of intervals.sort((a, b) => a.start - b.start)) {
    if (w.start > end) break
    end = Math.max(end, w.end)
  }
  return end
}
// A checkmark refers to a particular version of the day's blocks. Freeze that
// version (including its sleep hours) before replacing the template it uses.
export function withHistory(data: Data, before: string, weekdayIndex?: number) {
  const dates = { ...data.dates },
    hours = { ...data.hours }
  for (const [day, ids] of Object.entries(data.done)) {
    if (!ids.length || day >= before || (weekdayIndex !== undefined && weekday(day) !== weekdayIndex))
      continue
    dates[day] ??= getDay(data, day)
    hours[day] ??= { wake: data.prefs.wake, bed: data.prefs.bed }
  }
  return { dates, hours }
}
export function updateRoutine(data: Data, today: string, index: number, blocks: Block[]): Data {
  return {
    ...data,
    ...withHistory(data, today, index),
    routine: data.routine.map((bs, i) => (i === index ? blocks : bs)),
  }
}
// Older backups have no edit marker. Compare their visible fields with the
// template they came from. A date override stays scoped to that date.
export function planEdits(data: Data, index: number, date?: string) {
  const blocks = date ? (data.dates[date] ?? []) : data.routine[index]
  const original = generate({ ...data.prefs, ...(date ? data.hours[date] : {}) }, index)
  return blocks.filter(
    (b) =>
      b.edited ??
      !original.some(
        (o) =>
          o.kind === b.kind &&
          o.start === b.start &&
          o.end === b.end &&
          o.title === b.title &&
          o.message === b.message &&
          o.offline === b.offline,
      ),
  )
}
// A moved default replaces its old slot. Otherwise a 07:07 pinned walk
// would get a second, seven-minute walk immediately before it.
function keepBlocks(base: Block[], kept: Block[]) {
  if (!kept.length) return base
  const rest = base.filter(
    (b) =>
      !kept.some(
        (k) =>
          (b.pinned && b.start < k.end && k.start < b.end) ||
          (!b.pinned &&
            !b.edited &&
            b.slot !== undefined &&
            (b.slot === k.slot ||
              (k.slot === undefined && k.kind === b.kind && k.end === b.end && k.start >= b.start))),
      ),
  )
  return kept.reduce((rows, block) => place(rows, block), rest)
}
export function omitDefaults(data: Data, key: string, blocks: Block[]) {
  const hidden = data.omissions?.[key]
  return !hidden?.length
    ? blocks
    : blocks.filter(
        (b) =>
          b.pinned ||
          !hidden.some(
            (h) =>
              h.kind === b.kind &&
              h.title === b.title &&
              ('id' in h ? h.id === b.id : !b.edited && h.slot === b.slot),
          ),
      )
}
export function applyPlan(
  data: Data,
  p: Prefs,
  today: string,
  first: string,
  repeat: boolean,
  keep = true,
): Data {
  const { dates, hours } = repeat
    ? withHistory(data, first)
    : { dates: { ...data.dates }, hours: { ...data.hours } }
  const routine = everyDay.map((i) => {
    const edits = keep ? planEdits(data, i) : []
    return keepBlocks(
      keep ? omitDefaults(data, 'w' + i, generate(p, i)) : generate(p, i),
      data.routine[i].filter((b) => b.pinned || edits.includes(b)),
    )
  })
  if (repeat && first !== today) {
    dates[today] = getDay(data, today)
    hours[today] ??= { wake: data.prefs.wake, bed: data.prefs.bed }
  }
  for (const i of everyDay) {
    const day = shift(first, i)
    const index = weekday(day)
    const edits = keep && data.dates[day] ? planEdits(data, index, day) : []
    const template = keep ? omitDefaults(data, day, routine[index]) : routine[index]
    // A checked or explicitly pinned date takes precedence over its template.
    // Flexible edits may not displace a recurring commitment.
    const overrides = getDay(data, day).filter(
      (b) =>
        data.done[day]?.includes(b.id) ||
        (data.dates[day] &&
          (b.pinned ||
            (edits.includes(b) &&
              !template.some(
                (t) => t.pinned && (t.id === b.id || (b.start < t.end && t.start < b.end)),
              )))),
    )
    if (repeat) delete hours[day]
    else hours[day] = { wake: p.wake, bed: p.bed }
    if (repeat && !overrides.length && template === routine[index]) delete dates[day]
    else dates[day] = keepBlocks(template, overrides)
  }
  return {
    ...data,
    dates,
    hours,
    rescue: data.rescue && data.rescue.day < first ? data.rescue : undefined,
    omissions: keep
      ? data.omissions
      : Object.fromEntries(
          Object.entries(data.omissions ?? {}).filter(([key]) =>
            key.startsWith('w') ? !repeat : key < first || key > shift(first, 6),
          ),
        ),
    prefs: repeat ? p : data.prefs,
    routine: repeat ? routine : data.routine,
  }
}
export const hoursFor = (data: Data, day: string) => data.hours[day] ?? data.prefs
// Explicit blocks take precedence over sleep, including one starting at midnight.
export function bedtime(data: Data, day: string) {
  let time = at(day, hoursFor(data, day).bed)
  for (const date of [day, shift(day, 1)]) {
    for (const b of getDay(data, date)) {
      if (data.done[date]?.includes(b.id)) continue
      if (at(date, b.start) > time) break
      if (at(date, b.end) > time) time = at(date, b.end)
    }
    if (dateKey(time) === date) break
  }
  return time < at(shift(day, 1), hoursFor(data, shift(day, 1)).wake) ? time : null
}
export type Scene = 'evening' | 'summit' | 'dawn' | 'coast' | 'sunset'
export const sprintLimit = 25
export function isDecision(block?: Block): block is Block & { id: `choice-${string}` } {
  return !!block?.id.startsWith('choice-')
}
export function startTimer(kind: Kind, length: number, now: Date, source?: Block): Session | null {
  const start = +now
  const stop = start + (source ? Math.min(length, sprintLimit) : length) * 60000
  if (!source) return { kind, start, end: stop }
  if (minutes(now) < source.start || minutes(now) >= source.end) return null
  const end = Math.min(stop, +atOccurrence(dateKey(now), source.end, now))
  return end > start ? { kind, start, end, source } : null
}
// Pins also apply to ad-hoc timers. Check real minutes on offset-change
// days so a second occurrence of a local time cannot hide a commitment.
export function pinLimit(data: Data, now: Date, end: number, own?: string) {
  const first = dateKey(now)
  for (const day of [first, shift(first, 1)]) {
    if (day !== first && +at(day, 0) >= end) break
    const pins = getDay(data, day).filter(
      (b) => b.pinned && (day !== first || b.id !== own) && !data.done[day]?.includes(b.id),
    )
    if (!pins.length) continue
    if (now.getTimezoneOffset() !== new Date(end).getTimezoneOffset()) {
      // Quick sessions last at most one hour.
      const stop = Math.min(end, +at(day, 1440))
      for (let t = Math.max(+now, +at(day, 0)); t < stop; t = (Math.floor(t / 60000) + 1) * 60000) {
        const m = minutes(new Date(t))
        if (pins.some((p) => p.start <= m && m < p.end)) return t
      }
    } else {
      for (const pin of pins) {
        if (atOccurrence(day, pin.end, now) <= now) continue
        end = Math.min(end, Math.max(+now, +atOccurrence(day, pin.start, now)))
      }
    }
  }
  return end
}
export function reconcileTimer(data: Data, now: Date): Data {
  const s = data.session
  if (!s || s.start > +now || s.end <= +now) return data
  let source = s.source
  let end = s.end
  if (source) {
    const day = dateKey(now)
    const b =
      getDay(data, day).find((b) => b.id === s.source!.id) ??
      ((source.id.startsWith('mentor-') || isDecision(source)) && dateKey(new Date(s.start)) === day
        ? source
        : undefined)
    const m = minutes(now)
    if (!b || b.kind !== s.kind || b.start > m || b.end <= m || data.done[day]?.includes(b.id))
      return { ...data, session: null }
    source = b
    end = Math.min(end, +atOccurrence(day, b.end, now))
  }
  end = pinLimit(data, now, end, source?.id)
  if (end <= +now) return { ...data, session: null }
  if (end === s.end && source === s.source) return data
  return { ...data, session: { ...s, source, end } }
}
export function finishTimer(data: Data, time: number): Data {
  const timer = data.session
  if (!timer || time < timer.end) return data
  if (timer.kind !== 'focus') return { ...data, session: null }
  const day = dateKey(new Date(timer.end - 1))
  return { ...data, session: null, sprints: { ...data.sprints, [day]: (data.sprints?.[day] ?? 0) + 1 } }
}
export function current(data: Data, now: Date) {
  data = reconcileTimer(data, now)
  const day = dateKey(now),
    m = minutes(now),
    blocks = getDay(data, day)
  const activeWindows = activePhoneWindows(data, day, m)
  const session =
    data.session && data.session.start <= +now && +now < data.session.end ? data.session : null
  const scheduled = blocks.find((b) => b.start <= m && m < b.end)
  const done = scheduled && data.done[day]?.includes(scheduled.id)
  let title: string, message: string, start: Date, end: Date, offline: boolean
  const window = activeWindows[0]
  const quietEnd = window ? atOccurrence(day, quietUntil(data, day, m), now) : undefined
  if (session) {
    start = new Date(session.start)
    end = new Date(session.end)
    ;[title, message, offline] = habits[session.kind]
    if (session.source) ({ title, message, offline } = session.source)
  } else if (scheduled && !done) {
    ;({ title, message, offline } = scheduled)
    start = atOccurrence(day, scheduled.start, now)
    end = atOccurrence(day, scheduled.end, now)
  } else {
    const { wake, bed } = hoursFor(data, day)
    const night = m < wake || m >= bed
    ;[title, message, offline] = night ? habits.bed : habits.free
    if (window && !night) {
      title = 'No phone'
      message = 'Put your phone away. Notice something around you.'
    }
    const yesterday = shift(day, -1),
      tomorrow = shift(day, 1)
    const last = blocks.filter((b) => b.end <= m).at(-1)
    const next = blocks.find((b) => b.start > m)
    // A deleted first or last block creates free time, never an extra hour of sleep.
    const from =
      m < wake
        ? Math.max(hoursFor(data, yesterday).bed, getDay(data, yesterday).at(-1)?.end ?? 0) - 1440
        : m >= bed
          ? bed
          : wake
    const to =
      m < wake
        ? wake
        : m < bed
          ? bed
          : 1440 + Math.min(hoursFor(data, tomorrow).wake, getDay(data, tomorrow)[0]?.start ?? 1440)
    start = atOccurrence(day, Math.max(from, done ? scheduled.start : (last?.end ?? from)), now)
    end = atOccurrence(day, Math.min(to, next?.start ?? to), now)
    if (title === 'No phone') {
      start = new Date(
        Math.max(+start, +atOccurrence(day, window.start > m ? window.start - 1440 : window.start, now)),
      )
      end = new Date(Math.min(+end, +quietEnd!))
    }
  }
  // A sprint can end before its phone-free activity. Keep second precision for
  // ad-hoc timers, extending them only when a phone rule runs longer.
  let phoneDeadline = quietEnd
  if (offline) {
    const until =
      session?.source && session.source.id === scheduled?.id
        ? atOccurrence(day, scheduled.end, now)
        : end
    const minute = minutes(until) + (dateKey(until) === day ? 0 : 1440)
    const through = quietUntil(data, day, m, minute)
    phoneDeadline = through > minute ? atOccurrence(day, through, now) : until
  }
  const left = Math.max(1, Math.ceil((+end - +now) / 60000))
  const progress = Math.max(0, Math.min(1, (+now - +start) / Math.max(1, +end - +start)))
  const activeBlock = !session && !done ? scheduled : undefined
  const resume = session ? end : now
  const resumeDay = dateKey(resume)
  const from = minutes(resume)
  const upcoming = getDay(data, resumeDay).filter((b) => (session ? b.end > from : b.start > from))
  const nextDay = upcoming.length ? resumeDay : shift(resumeDay, 1)
  const { wake, bed } = hoursFor(data, day)
  const evening =
    m >= Math.min(1200, bed) || m < wake || activeBlock?.kind === 'bed' || activeBlock?.slot === 900
  const scene: Scene = evening
    ? 'evening'
    : (session?.kind ?? activeBlock?.kind) === 'focus'
      ? 'summit'
      : m < 720
        ? 'dawn'
        : m < 1020
          ? 'coast'
          : 'sunset'
  return {
    activeBlock,
    scene,
    sprintMinutes: Math.min(sprintLimit, left),
    nextDay,
    upcoming: upcoming.length ? upcoming : getDay(data, nextDay),
    resumeAt: session && upcoming.length ? from : undefined,
    evening,
    title,
    message,
    start,
    end,
    progress,
    left,
    session,
    scheduled,
    activeWindows,
    phoneEnd: phoneDeadline && +phoneDeadline !== +end ? phoneDeadline : undefined,
    offline: offline || !!window,
  }
}
// Carry durations with the activity. Retain the gaps between consecutive positions.
export function move(blocks: Block[], from: number, to: number) {
  if (blocks.slice(Math.min(from, to), Math.max(from, to) + 1).some((b) => b.pinned)) return blocks
  const reordered = blocks.slice()
  reordered.splice(to, 0, ...reordered.splice(from, 1))
  let t = blocks[0].start
  return reordered.map((b, i) => {
    const start = t
    t += b.end - b.start
    const end = t
    if (blocks[i + 1]) t += blocks[i + 1].start - blocks[i].end
    return b.start === start ? b : { ...b, start, end, edited: true }
  })
}
// A new block occupies its chosen time. Preserve any uncovered parts of other blocks.
export function place(blocks: Block[], next: Block, splitId?: string) {
  const result = [next]
  for (const b of blocks) {
    if (b.id === next.id) continue
    if (b.start >= next.end || b.end <= next.start) result.push(b)
    else {
      if (b.start < next.start) result.push({ ...b, end: next.start })
      if (b.end > next.end)
        result.push({ ...b, id: b.start < next.start ? (splitId ?? uid()) : b.id, start: next.end })
    }
  }
  return result.sort((a, b) => a.start - b.start)
}
