import { z } from 'zod'
import { dataSchema, getDay, type Block, type Data } from './model'

// A tagged document distinguishes this migration from unknown future backups.
// Never guess a version based on which optional fields happen to be present.
const documentSchema = z.strictObject({
  format: z.literal('daymark'),
  schema: z.literal(2),
  plan: dataSchema,
})
export function encode(plan: Data) {
  return JSON.stringify({ format: 'daymark', schema: 2, plan })
}
export function decode(text: string) {
  return documentSchema.parse(JSON.parse(text)).plan
}
export function restore(raw: string): Data {
  const value = JSON.parse(raw)
  return value?.format === 'daymark' ? documentSchema.parse(value).plan : dataSchema.parse(value)
}

export function requiresMigration(plan: Data) {
  const hasExtras = (b: Block) =>
    b.edited !== undefined || b.pinned !== undefined || b.slot !== undefined
  return !!(
    plan.library ||
    plan.weeklySetup ||
    plan.datedWindows ||
    plan.monthly ||
    plan.omissions ||
    plan.prefs.week ||
    plan.completed ||
    plan.sprints ||
    plan.outside ||
    plan.rescue ||
    plan.session?.source ||
    plan.routine.some((rows) => rows.some(hasExtras)) ||
    Object.values(plan.dates).some((rows) => rows.some(hasExtras))
  )
}

// Optional scheduling rules live beside the strict v2 document. Both
// older clients can still edit the concrete weekly and dated blocks.
export function corePlan(data: Data): Data {
  const { library, monthly, omissions, weeklySetup, datedWindows, prefs, ...unchanged } = data
  const { week, ...base } = prefs
  return { ...unchanged, prefs: base }
}
function classicBlock({ pinned, edited, slot, ...block }: Block) {
  return block
}
// The original client rejects extra properties, even inside individual rows.
export function classicPlan(plan: Data): Data {
  const { completed, sprints, outside, rescue, session, ...rest } = corePlan(plan)
  return {
    ...rest,
    routine: plan.routine.map((day) => day.map(classicBlock)),
    dates: Object.fromEntries(
      Object.entries(plan.dates).map(([d, rows]) => [d, rows.map(classicBlock)]),
    ),
    session: session && { kind: session.kind, start: session.start, end: session.end },
  }
}

function reconcileRows(rows: Block[], previous: Block[]) {
  const originals = new Map(previous.map((b) => [b.id, b]))
  return rows.map((b) => {
    const prior = originals.get(b.id)
    if (!prior) return b
    const changed = JSON.stringify(classicBlock(prior)) !== JSON.stringify(classicBlock(b))
    return { ...prior, ...b, edited: b.edited ?? (changed || prior.edited) }
  })
}

// After an older build writes, its schedule wins (including deletions).
// Reattach metadata only to the same activity, never by title or position.
export function mergeRollback(older: Data, current: Data): Data {
  const prior = classicPlan(current)
  if (JSON.stringify(older) === JSON.stringify(dataSchema.parse(prior))) return current
  const completed = Object.fromEntries(
    Object.entries(older.done).map(([day, ids]) => [
      day,
      Object.fromEntries(
        Object.entries(current.completed?.[day] ?? {}).filter(([id]) => ids.includes(id)),
      ),
    ]),
  )
  const session =
    older.session &&
    current.session &&
    older.session.start === current.session.start &&
    older.session.kind === current.session.kind
      ? { ...current.session, ...older.session }
      : older.session
  const unchanged = JSON.stringify(older.dates) === JSON.stringify(prior.dates)
  return dataSchema.parse({
    ...older,
    routine: older.routine.map((rows, i) => reconcileRows(rows, current.routine[i])),
    dates: Object.fromEntries(
      Object.entries(older.dates).map(([d, rows]) => [d, reconcileRows(rows, getDay(current, d))]),
    ),
    sprints: older.sprints ?? current.sprints,
    outside: older.outside ?? current.outside,
    rescue: older.rescue ?? (unchanged ? current.rescue : undefined),
    completed: older.completed ?? (current.completed ? completed : undefined),
    session,
  })
}
