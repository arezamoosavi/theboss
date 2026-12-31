import { z } from 'zod'
import {
  at,
  blockSchema,
  dateKey,
  getDay,
  hoursFor,
  makeBlock,
  minutes,
  occurs,
  overlaps,
  type Block,
  type Data,
  type Kind,
} from './model'
import { closestGap } from './week-plan'

export const mentorSchema = z.strictObject({
  version: z.literal(2),
  day: z.iso.date(),
  keep: z.array(z.string()),
  actions: z.array(blockSchema).max(3),
})
export type MentorDay = z.infer<typeof mentorSchema>
export type Energy = 'Low' | 'Okay' | 'Good'
export type Priority = 'Get moving' | 'Finish something' | 'Get outside' | 'Recharge' | 'You decide'
export const isMentorAction = (block: Block) => block.id.startsWith('mentor-')

export function remaining(data: Data, now: Date) {
  const day = dateKey(now)
  return getDay(data, day).filter((b) => b.end > minutes(now) && !data.done[day]?.includes(b.id))
}

export function runningToday(data: Data, now: Date) {
  const timer = data.session
  return timer && timer.start <= +now && timer.end > +now ? timer : null
}

export function requiredKeep(data: Data, now: Date, block: Block) {
  return !!block.pinned || runningToday(data, now)?.source?.id === block.id
}

// A running sprint may end well before the underlying scheduled work block.
// Keep its source available for timer reconciliation only until that deadline.
function retained(data: Data, now: Date, keep: string[]) {
  const day = dateKey(now)
  const timer = runningToday(data, now)
  const timerEnd = timer && timer.end < +at(day, 1440) ? minutes(new Date(timer.end - 1)) + 1 : 1440
  const blocks: Block[] = []
  for (const b of getDay(data, day)) {
    if (b.pinned || keep.includes(b.id) || data.done[day]?.includes(b.id)) blocks.push(b)
    else if (b.id === timer?.source?.id && b.start < timerEnd)
      blocks.push({ ...b, end: Math.min(b.end, timerEnd) })
  }
  return { blocks, timer, timerEnd }
}

type Action = 'walk' | 'focus' | 'rest'
function category(kind: Kind): Action | undefined {
  if (kind === 'walk') return 'walk'
  if (kind === 'focus' || kind === 'cafe' || kind === 'work') return 'focus'
  if (kind === 'read' || kind === 'reflect') return 'rest'
}

const sequences: Record<Exclude<Priority, 'You decide'>, Action[]> = {
  'Get moving': ['walk', 'focus', 'rest'],
  'Get outside': ['walk', 'rest', 'focus'],
  'Finish something': ['focus', 'walk', 'rest'],
  Recharge: ['rest', 'walk', 'focus'],
}
const lengths = {
  Low: { walk: 5, focus: 10, rest: 5, count: 1 },
  Okay: { walk: 15, focus: 25, rest: 10, count: 2 },
  Good: { walk: 20, focus: 25, rest: 15, count: 3 },
}

export function suggestDay(
  data: Data,
  now: Date,
  keep: string[],
  energy: Energy,
  priority: Priority,
  leftOpen = false,
): MentorDay {
  const day = dateKey(now)
  const { wake, bed } = hoursFor(data, day)
  const from = minutes(now)
  const rows = remaining(data, now)
  const result: MentorDay = {
    version: 2,
    day,
    keep: rows.filter((b) => keep.includes(b.id)).map((b) => b.id),
    actions: [],
  }
  if (leftOpen || from >= bed || from < wake) return result

  const { blocks, timer, timerEnd } = retained(data, now, result.keep)
  const done = data.done[day] ?? []
  const covered = new Set<Action | undefined>()
  for (const block of blocks) {
    if (block.end > from || done.includes(block.id)) covered.add(category(block.kind))
  }
  // Temporary tasks stay in completion history after exiting or rebuilding Easy Mode.
  for (const id of done) {
    const record = data.completed?.[day]?.[id]
    if (record) covered.add(category(record.kind))
  }
  if (timer) covered.add(category(timer.kind))

  const workRows = rows.filter((b) => category(b.kind) === 'focus')
  // A weekly session can have a personal instruction even with the default title.
  const work =
    workRows.find(
      (b) =>
        b.edited ||
        !['Focus sprint', 'Light work', 'Work at a café', 'Focus at a café'].includes(b.title),
    ) ?? workRows.find((b) => b.id.startsWith('planned-'))
  const goal =
    priority === 'You decide'
      ? energy === 'Low'
        ? 'Recharge'
        : work
          ? 'Get moving'
          : 'Get outside'
      : priority
  const windDown = Math.min(1200, bed - 60)
  const options = lengths[energy]
  let startAfter = timer ? Math.max(from, timerEnd) : from

  for (const kind of sequences[goal]) {
    if (result.actions.length >= options.count) break
    if (covered.has(kind)) continue
    const idea = data.library?.find((item) => item.offline && category(item.kind) === kind)
    const source = kind === 'focus' && work ? work : idea
    const length = Math.min(
      options[kind],
      source ? ('end' in source ? source.end - source.start : source.length) : options[kind],
    )
    // Use a short opening before a pin instead of deferring the first action for hours.
    const limit = kind === 'rest' ? bed : windDown
    const start = closestGap(blocks, startAfter, limit, Math.min(5, length), startAfter)
    if (start === undefined) continue
    const next = blocks.find((b) => b.start >= start)
    const end = Math.min(next?.start ?? limit, limit, start + length)
    const block =
      kind === 'walk'
        ? makeBlock(
            'walk',
            start,
            end,
            source?.title ?? 'Step outside',
            source?.message || 'Put your shoes on and take a short walk.',
          )
        : kind === 'focus'
          ? makeBlock(
              'focus',
              start,
              end,
              source?.title ?? 'Do one small task',
              source?.message || 'Open the thing you’ve been putting off and do the first small step.',
            )
          : makeBlock(
              source?.kind ?? 'read',
              start,
              end,
              source?.title ?? 'Read a page',
              source?.message || 'Put the phone down. Open a book and read one page.',
            )
    result.actions.push({ ...block, id: 'mentor-' + block.id, offline: source?.offline ?? true })
    startAfter = end + 20
  }
  return result
}

export function mentorView(data: Data, now: Date, mentor: MentorDay): Data {
  const { day, keep, actions } = mentor
  if (day !== dateKey(now)) return data
  const { blocks: required } = retained(data, now, keep)
  const selected = actions.filter((action) => !required.some((b) => overlaps(b, action)))
  return {
    ...data,
    dates: { ...data.dates, [day]: [...required, ...selected].sort((a, b) => a.start - b.start) },
    monthly: data.monthly?.map((rule) =>
      occurs(rule, day) ? { ...rule, except: [...(rule.except ?? []), day] } : rule,
    ),
  }
}
