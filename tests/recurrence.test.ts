import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyPlan,
  at,
  current,
  dataSchema,
  everyDay,
  generate,
  getDay,
  initialData,
  makeBlock,
  shift,
  weekday,
  type Data,
  type Prefs,
  type SavedIdea,
} from '../src/model'
import {
  addActivity,
  clearSchedules,
  deleteActivity,
  removeSelected,
  nextMonthly,
  previewPlacement,
  type Placement,
} from '../src/recurrence'
import { editSchedule, restoreSchedule } from '../src/commands'
import {
  openPlan,
  writePlan,
  previousKey,
  restore,
  key,
  modernKey,
  patternKey,
  libraryKey,
  beginRelease,
  beforeUpdateKey,
  history,
  StalePlan,
} from '../src/storage'
import { toggleDone } from '../src/insights'
import { encode } from '../src/compat'
import { widgetPlan } from '../src/lockscreen/schedule'

const today = '2026-12-31'
function memory() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  }
}
function plan(): Prefs {
  return {
    ...initialData().prefs,
    week: {
      gym: { days: [1, 3, 6], time: 1080, length: 45, times: [null, 480, null, null, null, null, 560] },
      lunchOut: [1, 4],
      dinnerOut: [3, 5],
    },
  }
}
function item(pattern: Placement['pattern']): Placement {
  return {
    date: today,
    pattern,
    days: [1, 3, 5],
    includeDates: false,
    block: makeBlock('custom', 945, 955, 'Push-ups', 'Make a little space.'),
  }
}
const titled = (data: Data, day: string, title = 'Morning walk') =>
  getDay(data, day).some((b) => b.title === title)
test('gym honors individual times on weekdays and weekends, moving an overlapping dinner intact', () => {
  const prefs = plan()
  const data = applyPlan(initialData(), prefs, today, today, true)
  for (const i of everyDay) {
    const rows = data.routine[i]
    const gyms = rows.filter((b) => b.kind === 'gym')
    assert.equal(gyms.length, [1, 3, 6].includes(i) ? 1 : 0)
    if (gyms.length) {
      assert.equal(gyms[0].start, ({ 1: 480, 3: 1080, 6: 560 } as Record<number, number>)[i])
      assert.equal(gyms[0].end - gyms[0].start, 45)
    }
    assert.equal(
      rows.find((b) => b.slot === 300)?.title,
      [1, 4].includes(i) ? 'Lunch outside' : 'Lunch at home',
    )
    assert.equal(
      rows.find((b) => b.slot === 660)?.title,
      [3, 5].includes(i) ? 'Dinner outside' : 'Dinner at home',
    )
  }
  assert.equal(data.routine[3].find((b) => b.slot === 660)?.start, 1125)
  dataSchema.parse(data)
  const week = applyPlan(initialData(), prefs, today, today, false)
  assert.equal(week.prefs.week, undefined)
  assert.equal(getDay(week, today).find((b) => b.kind === 'gym')?.start, 1080)
  assert.equal(
    getDay(week, shift(today, 7)).find((b) => b.kind === 'gym'),
    undefined,
  )
})
test('every preferred gym time fits without overlapping or dropping either main meal', () => {
  const p = plan()
  const gym = p.week!.gym!
  for (const length of [15, 30, 45, 60, 75, 90, 120]) {
    gym.length = length
    for (let start = p.wake; start + length <= p.bed; start += 5) {
      gym.time = start
      const rows = generate(p, 3)
      assert.ok(rows.every((b, i) => b.start < b.end && (!i || b.start >= rows[i - 1].end)))
      assert.equal(new Set(rows.map((b) => b.id)).size, rows.length)
      assert.equal(rows.filter((b) => b.kind === 'gym').length, 1)
      for (const slot of [300, 660]) assert.equal(rows.filter((b) => b.slot === slot).length, 1)
    }
  }
})
test('library scope covers a date, weekly days, optionally customized dates and protected slots', () => {
  const data = initialData()
  const once = addActivity(data, today, item('once'))
  assert.ok(titled(once, today, 'Push-ups'))
  assert.ok(!titled(once, shift(today, 7), 'Push-ups'))
  data.dates[today] = []
  const weekly = item('weekly')
  const recurring = addActivity(data, today, weekly)
  assert.ok(!titled(recurring, today, 'Push-ups'))
  for (let i = 1; i <= 21; i++) {
    const day = shift(today, i)
    assert.equal(titled(recurring, day, 'Push-ups'), weekly.days.includes(weekday(day)))
  }
  weekly.includeDates = true
  assert.ok(titled(addActivity(data, today, weekly), today, 'Push-ups'))
  data.dates[today] = [{ ...makeBlock('custom', 930, 960), pinned: true }]
  assert.equal(previewPlacement(data, today, weekly).conflicts.length, 1)
  assert.equal(addActivity(data, today, weekly), data)
  const pin = data.routine[3].find((b) => b.start === 900)!
  pin.pinned = true
  weekly.includeDates = false
  assert.equal(addActivity(data, today, weekly), data)
})
test('monthly series clamp at the end of February, recover their anchor, have stable IDs, and support exceptions', () => {
  const choice = item('monthly')
  const data = addActivity(initialData(), today, choice)
  for (const day of [
    '2026-12-31',
    '2027-01-31',
    '2027-02-28',
    '2027-03-31',
    '2028-02-29',
    '2031-09-30',
  ]) {
    assert.ok(titled(data, day, 'Push-ups'))
    assert.deepEqual(getDay(data, day), getDay(data, day))
    assert.equal(current(data, at(day, 946)).title, 'Push-ups')
  }
  assert.ok(!titled(data, '2027-03-28', 'Push-ups'))
  assert.equal(nextMonthly(data.monthly![0], '2027-02-01'), '2027-02-28')
  const rule = data.monthly![0]
  assert.ok(JSON.stringify(widgetPlan(data, at(today, 500))).includes('Push-ups'))
  const skipped = deleteActivity(data, today, { date: today, block: rule.block }, 'single').data
  assert.ok(!titled(skipped, today, 'Push-ups'))
  assert.ok(titled(skipped, '2027-01-31', 'Push-ups'))
  const reset = editSchedule(skipped, today, { date: today }, null)
  assert.ok(titled(reset, today, 'Push-ups'))
  const ended = deleteActivity(data, today, { date: '2027-02-28', block: rule.block }, 'future').data
  assert.ok(titled(ended, '2027-01-31', 'Push-ups'))
  assert.ok(!titled(ended, '2027-02-28', 'Push-ups'))
  assert.ok(!titled(ended, '2029-03-31', 'Push-ups'))
  const later = '2027-01-31'
  data.dates[later] = [{ ...makeBlock('custom', 940, 960), pinned: true }]
  assert.ok(!titled(data, later, 'Push-ups'))
  assert.equal(dataSchema.safeParse(ended).success, true)
})
test('deleting through Sunday across New Year leaves future weeks, pins and checkmarks alone', () => {
  const data = initialData()
  const block = getDay(data, today)[0]
  data.routine[4][0].pinned = true
  data.done['2027-01-02'] = [data.routine[5][0].id]
  const removed = deleteActivity(data, today, { date: today, block }, 'week')
  assert.equal(removed.skipped.length, 2)
  assert.equal(removed.labels.length, 2)
  for (const next of [removed.data, applyPlan(removed.data, data.prefs, today, today, true)]) {
    for (const i of [-1, 1, 2, 4, 7]) assert.ok(titled(next, shift(today, i)))
    for (const i of [0, 3]) assert.ok(!titled(next, shift(today, i)))
    assert.deepEqual(data.done, next.done)
  }
  assert.ok(titled(data, today))
})
test('future deletion respects the selected date, preserves unrelated edits and does not erase the other sprint', () => {
  const data = initialData()
  const start = '2027-01-05'
  const source = getDay(data, start).find((b) => b.slot === 90)!
  data.dates['2027-01-06'] = getDay(data, '2027-01-06').map((b) =>
    b.slot === 90 ? { ...b, title: 'Private call', edited: true } : b,
  )
  const removed = deleteActivity(data, today, { date: start, block: source }, 'future').data
  assert.ok(getDay(removed, today).some((b) => b.slot === 90))
  assert.ok(titled(removed, '2027-01-06', 'Private call'))
  for (const next of [removed, applyPlan(removed, removed.prefs, today, start, true)]) {
    for (const day of [start, '2027-01-07', '2027-03-01']) {
      assert.ok(!getDay(next, day).some((b) => b.slot === 90))
      assert.ok(getDay(next, day).some((b) => b.slot === 210))
    }
    dataSchema.parse(next)
  }
})
test('deleting a linked weekly activity removes only its own series', () => {
  const choice = item('weekly')
  const data = addActivity(initialData(), today, choice)
  const block = data.routine[3].find((b) => b.id === choice.block.id)!
  const another = { ...choice, block: { ...choice.block, id: 'other', start: 1000, end: 1010 } }
  const modified = addActivity(data, today, another)
  const next = deleteActivity(modified, today, { repeat: 3, block }, 'future').data
  for (const i of choice.days) {
    assert.ok(!next.routine[i].some((b) => b.id === block.id))
    assert.ok(next.routine[i].some((b) => b.id === 'other'))
  }
})
test('preferences and monthly rules round-trip through old-client mirrors, backup, rollback and schedule restore', () => {
  const local = memory()
  let data = applyPlan(initialData(), plan(), today, today, true)
  data = JSON.parse(JSON.stringify(addActivity(data, today, item('monthly'))))
  const saved = writePlan(local, openPlan(local), data)
  for (const name of [key, modernKey]) {
    const raw = JSON.parse(local.getItem(name)!)
    assert.equal((raw.plan ?? raw).prefs.week, undefined)
    assert.equal((raw.plan ?? raw).monthly, undefined)
  }
  assert.deepEqual(openPlan(local).data, data)
  const backup = restore(encode(data))
  assert.deepEqual(backup, data)
  assert.deepEqual(restoreSchedule(initialData(), backup, today, 'schedule').monthly, data.monthly)
  const limited = {
    ...local,
    setItem(k: string, v: string) {
      if (k === patternKey) throw Error('Storage full')
      local.setItem(k, v)
    },
  }
  const changed = initialData()
  assert.throws(() => writePlan(limited, saved, changed))
  assert.deepEqual(openPlan(local).data, data)
  writePlan(local, saved, changed)
  assert.deepEqual(restore(local.getItem(previousKey)!), data)
  const start = openPlan(local)
  local.setItem(patternKey, '{"schema":999}')
  assert.throws(() => openPlan(local))
  assert.throws(() => writePlan(local, start, changed), StalePlan)
})

test('checking the earlier part of a split block keeps the monthly activity and its later neighbor', () => {
  const choice = item('monthly')
  const data = addActivity(initialData(), today, choice)
  const rows = getDay(data, today)
  const index = rows.findIndex((b) => b.id === choice.block.id)
  const next = toggleDone(data, today, rows[index - 1].id)
  assert.deepEqual(getDay(next, today), rows)
  const restored = restore(encode(next))
  assert.deepEqual(getDay(restored, today), rows)
  assert.equal(getDay(restored, today)[index + 1].id, data.monthly![0].splitId)
})
test('a renamed custom date cannot remove the underlying weekly task with the same ID', () => {
  const data = initialData()
  const changed = { ...data.routine[3][0], title: 'Trip to the station', edited: true }
  data.dates[today] = [changed]
  const removed = deleteActivity(data, today, { date: today, block: changed }, 'future').data
  assert.ok(titled(removed, shift(today, 7)))
  assert.deepEqual(getDay(removed, today), [])
})

test('replanning with edits respects dated skips of a weekly library activity', () => {
  const weekly = item('weekly')
  const data = addActivity(initialData(), today, weekly)
  const target = { date: today, block: weekly.block }
  for (const range of ['single', 'week'] as const) {
    const removed = deleteActivity(data, today, target, range).data
    const saved = restore(encode(removed))
    const replanned = applyPlan(saved, saved.prefs, today, today, true)
    assert.equal(titled(replanned, today, 'Push-ups'), false)
    assert.equal(titled(replanned, shift(today, 2), 'Push-ups'), range === 'single')
    assert.ok(titled(replanned, shift(today, 7), 'Push-ups'))
    const reset = editSchedule(replanned, today, { date: today }, null)
    assert.ok(titled(reset, today, 'Push-ups'))
  }
})

const customIdea: SavedIdea = {
  id: 'my-walk',
  title: 'Canal walk',
  category: 'Move',
  kind: 'walk',
  start: 1080,
  length: 30,
  message: 'Watch the water.',
  offline: true,
}
test('saved activities survive releases and replanning without replacing an earlier schedule checkpoint', () => {
  const local = memory()
  const plan = writePlan(local, openPlan(local), initialData())
  const edited = writePlan(local, plan, addActivity(plan.data, today, item('monthly')))
  const added = writePlan(local, edited, { ...edited.data, library: [customIdea] })
  assert.equal(added.modern, edited.modern)
  assert.equal(added.legacy, edited.legacy)
  assert.equal(added.patterns, edited.patterns)
  assert.equal(local.getItem(previousKey), plan.raw)
  assert.throws(() => writePlan(local, edited, edited.data), StalePlan)
  const reopened = openPlan(local)
  beginRelease(local, reopened, 'new-build')
  assert.deepEqual(restore(local.getItem(beforeUpdateKey)!).library, [customIdea])
  const backup = restore(encode(reopened.data))
  assert.deepEqual(backup.library, [customIdea])
  const regenerated = applyPlan(backup, backup.prefs, today, today, true, false)
  assert.deepEqual(regenerated.library, [customIdea])
  const other = initialData()
  const restored = restoreSchedule(other, backup, today, 'library')
  assert.deepEqual(restored, { ...other, library: [customIdea] })
  assert.deepEqual(restoreSchedule(restored, other, today, 'schedule').library, [customIdea])
  writePlan(local, reopened, { ...reopened.data, library: [] })
  assert.deepEqual(openPlan(local).data.library, [])
  assert.deepEqual(restore(history(local)[0].raw).library, [customIdea])
  assert.equal(local.getItem(previousKey), plan.raw)
  assert.ok(!JSON.stringify(widgetPlan(backup, at(today, 500))).includes(customIdea.title))
  const stale = openPlan(local)
  local.setItem(libraryKey, '{"schema":999}')
  assert.throws(() => openPlan(local))
  assert.throws(() => writePlan(local, stale, stale.data), StalePlan)
})
test('library validation and quota failures protect existing records', () => {
  const local = memory()
  const original = writePlan(local, openPlan(local), { ...initialData(), library: [customIdea] })
  for (const entry of [
    { title: ' ' },
    { category: 'Missing' },
    { start: 1435 },
    { length: 0 },
    { message: 'x'.repeat(121) },
  ]) {
    assert.throws(() =>
      restore(encode({ ...original.data, library: [{ ...customIdea, ...entry } as SavedIdea] })),
    )
  }
  assert.throws(() => restore(encode({ ...original.data, library: [customIdea, customIdea] })))
  const limited = {
    ...local,
    setItem(k: string, v: string) {
      if (k === libraryKey) throw Error('Storage full')
      local.setItem(k, v)
    },
  }
  assert.throws(() => writePlan(limited, original, { ...initialData(), prefs: plan(), library: [] }))
  assert.deepEqual(openPlan(local).data, original.data)
})

test('multi-select uses exact day and task IDs, including linked weekly activities and split blocks', () => {
  const weekly = item('weekly')
  const data = addActivity(initialData(), today, weekly)
  const [first, second] = data.routine[3]
  const removed = removeSelected(
    data,
    today,
    new Map([
      [3, new Set([weekly.block.id, first.id, second.id])],
      [5, new Set([weekly.block.id])],
    ]),
  )
  assert.equal(removed.routine[3].length, data.routine[3].length - 3)
  assert.ok(titled(removed, shift(today, 5), 'Push-ups'))
  assert.ok(!titled(removed, shift(today, 2), 'Push-ups'))
  const planned = applyPlan(removed, removed.prefs, today, today, true)
  assert.ok(!titled(planned, today, first.title))
  assert.ok(!titled(planned, today, second.title))
  assert.deepEqual(data.routine[3].slice(0, 2), [first, second])

  const monthly = item('monthly')
  const withMonth = addActivity(initialData(), today, monthly)
  const visible = getDay(withMonth, today)
  const selected = new Set([monthly.block.id, withMonth.monthly![0].splitId])
  const result = removeSelected(withMonth, today, new Map([[today, selected]]))
  assert.deepEqual(
    getDay(result, today),
    visible.filter((b) => !selected.has(b.id)),
  )
  assert.ok(titled(result, '2027-01-31', 'Push-ups'))
  assert.deepEqual(result.routine, withMonth.routine)
  const emptied = removeSelected(withMonth, today, new Map([[today, new Set(visible.map((b) => b.id))]]))
  assert.deepEqual(getDay(restore(encode(emptied)), today), [])
})

test('clear all persists empty schedules, preserves personal data and saves one complete checkpoint', () => {
  const local = memory()
  const data = addActivity(initialData(), today, item('monthly'))
  const first = getDay(data, today)[0]
  data.done[today] = [first.id]
  data.dates['2026-12-01'] = [first]
  data.dates['2027-01-01'] = [{ ...first, pinned: true }]
  data.hours[today] = { wake: 400, bed: 1330 }
  data.omissions = { w4: [{ id: first.id, kind: first.kind, title: first.title }] }
  data.rescue = { day: today, fromRoutine: true, original: [first] }
  data.library = [
    {
      id: 'run',
      title: 'Park run',
      message: 'Go outside',
      kind: 'walk',
      category: 'Move',
      offline: true,
      start: 600,
      length: 30,
    },
  ]
  const saved = writePlan(local, openPlan(local), data)
  const cleared = clearSchedules(data, false)
  assert.deepEqual(cleared.windows, data.windows)
  assert.equal(clearSchedules(data, true).windows.length, 0)
  writePlan(local, saved, cleared)
  const reopened = openPlan(local).data
  assert.ok(reopened.routine.every((rows) => !rows.length))
  assert.deepEqual(reopened.dates, {})
  assert.deepEqual(reopened.hours, {})
  assert.equal(reopened.monthly, undefined)
  assert.equal(reopened.rescue, undefined)
  assert.equal(reopened.omissions, undefined)
  assert.equal(reopened.completed?.[today][first.id].kind, first.kind)
  assert.deepEqual(reopened.done, data.done)
  assert.deepEqual(reopened.library, data.library)
  assert.deepEqual(reopened.prefs, data.prefs)
  assert.deepEqual(reopened.sound, data.sound)
  assert.deepEqual(getDay(reopened, '2027-01-31'), [])
  assert.deepEqual(restore(local.getItem(previousKey)!), restore(encode(data)))
})
