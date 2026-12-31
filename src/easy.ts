import { useEffect, useState } from 'react'
import { z } from 'zod'
import { dateKey, getDay, hoursFor, minutes, occurs, sprintLimit, type Block, type Data } from './model'
import { mentorSchema, mentorView, type MentorDay } from './mentor'
import { markWidgetChange } from './lockscreen/preferences'

const key = 'daymark-easy-day'
const schema = z.strictObject({
  day: z.iso.date(),
  from: z.int().min(0).max(1439),
  keep: z.array(z.string()).max(3),
  open: z.boolean(),
})
export type EasyDay = z.infer<typeof schema>

function category(block: Block) {
  if (block.kind === 'walk' || block.kind === 'gym') return block.kind
  if (['focus', 'cafe', 'work'].includes(block.kind)) return 'work'
}

// Choose once. Checking off a walk or finishing a work block must not
// silently move the next one into its place.
export function chooseEssentials(data: Data, now: Date): EasyDay {
  const day = dateKey(now)
  const { wake, bed } = hoursFor(data, day)
  const from = minutes(now)
  const rows = getDay(data, day)
  const done = data.done[day] ?? []
  const keep: string[] = []
  for (const kind of ['walk', 'gym', 'work']) {
    const matches = rows.filter((b) => category(b) === kind)
    if (matches.some((b) => done.includes(b.id) || (b.pinned && b.end > from))) continue
    const next = matches.find((b) => Math.min(b.end, bed) - Math.max(b.start, wake, from) >= 5)
    if (next) keep.push(next.id)
  }
  return { day, from, keep, open: false }
}

// This view is only for the live agenda, reminders and widget. All edits,
// backups and completion marks still use the original, unshortened plan.
export function easyView(data: Data, now: Date, easy?: EasyDay): Data {
  if (!easy || easy.day !== dateKey(now)) return data
  const { day, from, keep, open } = easy
  const { wake, bed } = hoursFor(data, day)
  const blocks: Block[] = []
  // Let a running sprint finish even if the user opens up the rest of the day.
  const session = data.session
  const running = session && session.start <= +now && +now < session.end ? session : null
  for (const b of getDay(data, day)) {
    if (b.pinned) {
      blocks.push(b)
      continue
    }
    if (running?.source?.id === b.id) {
      const start = Math.max(b.start, from)
      const end = Math.min(b.end, minutes(new Date(running.end - 1)) + 1)
      if (start < end) blocks.push({ ...b, start, end })
      continue
    }
    const kind = category(b)
    if (!kind || open || !keep.includes(b.id)) continue
    const start = Math.max(from, wake, b.start)
    const limit = kind === 'walk' ? 15 : kind === 'work' ? sprintLimit : b.end - start
    const end = Math.min(b.end, bed, start + limit)
    if (start < end) blocks.push({ ...b, start, end })
  }
  return {
    ...data,
    dates: { ...data.dates, [day]: blocks },
    // getDay already resolved today's monthly tasks, including split blocks.
    monthly: data.monthly?.map((rule) =>
      occurs(rule, day) ? { ...rule, except: [...(rule.except ?? []), day] } : rule,
    ),
  }
}

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    return z.union([mentorSchema, schema]).safeParse(value).data
  } catch {
    return undefined
  }
}

export function useEasyDay(data: Data, now: Date, flash: (message: string) => void) {
  const [saved, set] = useState(read)
  const today = dateKey(now)
  const active = saved?.day === today ? saved : undefined
  useEffect(() => {
    function sync(event: StorageEvent | PageTransitionEvent) {
      if (!('key' in event) || !event.key || event.key === key) set(read())
    }
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', sync)
    }
  }, [])

  function change(next?: MentorDay | EasyDay) {
    set(next)
    try {
      if (next) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
      markWidgetChange(localStorage, data, data, true)
    } catch {
      flash('This change only lasts until you reload.')
    }
  }
  const mentor = active && 'version' in active ? active : undefined
  return {
    active,
    mentor,
    change,
    view: mentor ? mentorView(data, now, mentor) : easyView(data, now, active as EasyDay | undefined),
  }
}

export type EasyMode = ReturnType<typeof useEasyDay>
