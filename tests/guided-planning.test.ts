import test from 'node:test'
import assert from 'node:assert/strict'
import { beginTimer } from '../src/commands'
import { calendar } from '../src/device'
import { mentorView, suggestDay } from '../src/mentor'
import { appHistory, toggleDone, weekSummary } from '../src/insights'
import { widgetPlan } from '../src/lockscreen/schedule'
import {
  at,
  current,
  dataSchema,
  getDay,
  initialData,
  makeBlock,
  reconcileTimer,
  shift,
  startTimer,
  weeklySetupSchema,
  type Data,
  type WindowRule,
} from '../src/model'
import { openPlan, plannerKey, restore, writePlan } from '../src/storage'
import { buildWeek, fromIdea, setupFor } from '../src/week-plan'

const day = '2026-12-31'
const now = at(day, 660)
const pins = (data: Data) => getDay(data, day).filter((b) => b.pinned)

test('weekly planning reserves an active focus timer and never splits conflicting gym time', () => {
  const base = initialData()
  const pin = { ...makeBlock('custom', 675, 715, 'Meeting'), pinned: true }
  const focus = makeBlock('focus', 640, 675, 'Send draft')
  base.dates[day] = [focus, pin]
  base.session = startTimer('focus', 25, now, focus)
  const gym = { ...setupFor(base).find((b) => b.id === 'gym')!, days: [3], time: 660, length: 60 }
  const draft = buildWeek(base, base.prefs, [gym], base.windows, day, day, true, true, now, false)
  assert.ok(draft.conflicts.some((conflict) => conflict.label.includes(day)))
  assert.deepEqual(pins(draft.data), [pin])
  assert.equal(
    getDay(draft.data, day).some((b) => b.kind === 'gym'),
    false,
  )
  assert.equal(reconcileTimer(draft.data, now).session?.end, base.session?.end)
  const resolved = buildWeek(
    base,
    base.prefs,
    [{ ...gym, time: null, preferred: 660 }],
    base.windows,
    day,
    day,
    false,
    false,
    now,
    false,
  )
  const visit = getDay(resolved.data, day).find((b) => b.kind === 'gym')!
  assert.equal(visit.end - visit.start, 60)
  assert.equal(resolved.data.routine, base.routine)
  dataSchema.parse(resolved.data)
})

test('in-planner library selections and dated overnight windows save and restore with the schedule', () => {
  const base = initialData()
  const template = {
    title: 'Read by the window',
    kind: 'read',
    length: 30,
    message: 'Open your novel.',
    start: 1080,
    offline: true,
  } as const
  const idea = fromIdea(template, [3])
  const morning = fromIdea({ ...template, title: 'Morning reading', start: 480, length: 20 }, [4])
  const windows: WindowRule[] = [
    { id: 'one', title: 'Evening', days: [3], start: 1260, end: 510, enabled: true },
    { id: 'two', title: 'No breakfast scroll', days: [4], start: 480, end: 540, enabled: true },
  ]
  const result = buildWeek(
    base,
    base.prefs,
    [idea, morning],
    windows,
    day,
    day,
    false,
    true,
    now,
    true,
  ).data
  assert.match(getDay(result, day)[0].title, /Read by the window/)
  assert.equal(getDay(result, day)[0].start, 1080)
  assert.equal(
    getDay(result, shift(day, 7)).some((b) => b.title === template.title),
    false,
  )
  assert.equal(current(result, at(shift(day, 1), 485)).phoneEnd?.getHours(), 9)
  assert.match(calendar(result, now, true), /SUMMARY:Evening/)
  assert.doesNotMatch(calendar(result, now, true), /SUMMARY:No breakfast scroll/)
  assert.ok(widgetPlan(result, now).dates[shift(day, 1)].some((row) => row.phoneUntil === '09:00'))
  const repeating = buildWeek(base, base.prefs, [idea], windows, day, day, true, true, now, true).data
  assert.equal(getDay(repeating, shift(day, 7))[0].title, template.title)
  weeklySetupSchema.parse(repeating.weeklySetup)
  const records = new Map<string, string>()
  const local = {
    getItem: (key: string) => records.get(key) ?? null,
    setItem: (key: string, value: string) => {
      records.set(key, value)
    },
    removeItem: (key: string) => {
      records.delete(key)
    },
  }
  writePlan(local, openPlan(local), { ...result, weeklySetup: [idea] })
  assert.ok(local.getItem(plannerKey))
  assert.equal(JSON.parse(local.getItem('daymark-v2')!).plan.weeklySetup, undefined)
  assert.deepEqual(openPlan(local).data.datedWindows, result.datedWindows)
  assert.deepEqual(
    restore(JSON.stringify(repeating)).weeklySetup,
    weeklySetupSchema.parse(JSON.parse(JSON.stringify([idea]))),
  )
})

test('the mentor creates a startable action on an empty day without touching the base agenda', () => {
  const base = initialData()
  base.dates[day] = []
  const proposal = suggestDay(base, now, [], 'Low', 'Get moving')
  const view = mentorView(base, now, proposal)
  const [action] = proposal.actions
  assert.equal(action.end - action.start, 5)
  assert.equal(current(view, now).activeBlock?.id, action.id)
  const timer = beginTimer(view, 'walk', 5, now, action)
  assert.equal(current({ ...base, session: timer }, now).session?.source?.id, action.id)
  const checked = toggleDone(base, day, action.id, action)
  assert.deepEqual(checked.dates[day], [])
  assert.equal(weekSummary(checked, day).walks, 1)
  assert.equal(weekSummary(toggleDone(checked, day, action.id, action), day).walks, 0)
})

test('app trends keep unlogged days unknown and count explicitly logged zero minutes', () => {
  const base = initialData()
  const last = shift(day, 2)
  base.usage[day] = { total: 40, apps: [{ name: 'Books', minutes: 25 }] }
  base.usage[last] = { total: 0, apps: [{ name: 'books', minutes: 0 }] }
  assert.deepEqual(appHistory(base, [day, shift(day, 1), last]), [
    {
      name: 'Books',
      readings: [
        { day, minutes: 25 },
        { day: last, minutes: 0 },
      ],
    },
  ])
})
