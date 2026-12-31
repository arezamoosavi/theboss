import test from 'node:test'
import assert from 'node:assert/strict'
import {
  at,
  current,
  dateKey,
  getDay,
  initialData,
  makeBlock,
  place,
  reconcileTimer,
  shift,
  startTimer,
  weekday,
} from '../src/model'
import { beginTimer, editSchedule, restoreSchedule } from '../src/commands'
import { captureCompletions, toggleDone, weekSummary } from '../src/insights'
import { rescueDay } from '../src/rescue'
import { restore } from '../src/storage'

const day = '2026-12-31'
test('new pins shorten a running sprint and never extend it when removed', () => {
  let data = initialData()
  const now = at(day, 640)
  const source = current(data, now).activeBlock!
  data.session = beginTimer(data, 'focus', 25, now, source)
  assert.equal(data.session?.end, +at(day, 665))
  const pin = { ...makeBlock('custom', 645, 670, 'Call client'), pinned: true }
  const rows = getDay(data, day)
  data = editSchedule(data, day, { date: day }, place(rows, pin))
  assert.equal(current(data, now).session?.end, +at(day, 645))
  assert.equal(current(data, at(day, 646)).title, 'Call client')
  assert.equal(beginTimer(data, 'focus', 25, at(day, 646)), null)
  data = reconcileTimer(data, now)
  assert.equal(data.session?.end, +at(day, 645))
  const removed = editSchedule(data, day, { date: day }, rows)
  assert.equal(reconcileTimer(removed, now).session?.end, +at(day, 645))
  assert.equal(reconcileTimer(editSchedule(data, day, { date: day }, []), now).session, null)
})
test('a quick session respects a pin on the next date and stops for a pin added mid-session', () => {
  const data = initialData()
  const now = at(day, 1430)
  const pin = { ...makeBlock('custom', 5, 30), pinned: true }
  data.dates[shift(day, 1)] = [pin]
  data.session = beginTimer(data, 'walk', 30, now)
  assert.equal(data.session?.end, +at(day, 1445))
  data.dates[day] = [{ ...pin, start: 1425, end: 1440 }]
  assert.equal(reconcileTimer(data, now).session, null)
})
test('rescue moves a customized activity without changing its type, cue or phone rule', () => {
  const data = initialData()
  const b = { ...makeBlock('work', 900, 1020, 'Call home', 'Use the phone'), edited: true }
  data.dates[day] = [b]
  const after = getDay(rescueDay(data, at(day, 910)).data, day)
  assert.deepEqual(after[1], { ...b, start: 920, end: 1030 })
})
test('a checked task remembers its type and applicable phone rules, even across a routine change', () => {
  let data = initialData()
  const row = makeBlock('work', 930, 945)
  data.windows = [
    { id: 'a', title: 'Offline', enabled: true, start: 930, end: 945, days: [weekday(day)] },
  ]
  data.dates[day] = [row]
  data = toggleDone(data, day, row.id)
  const legacy = captureCompletions({ ...data, completed: undefined })
  for (const copy of [data, legacy]) {
    const edited = restore(
      JSON.stringify({ ...copy, windows: [], dates: { [day]: [{ ...row, kind: 'walk' }] } }),
    )
    const s = weekSummary(edited, shift(day, 1))
    assert.equal(s.offline, 1)
    assert.equal(s.walks, 0)
    const undone = toggleDone(edited, day, row.id)
    assert.equal(weekSummary(undone, day).offline, 0)
    const next = weekSummary(toggleDone(undone, day, row.id), day)
    assert.equal(next.walks, 1)
    assert.equal(next.offline, 0)
  }
})
test('selective restores preserve device preferences, checkmarks, past dates and logged time', () => {
  const before = initialData()
  const backup = initialData()
  before.notices = true
  before.outside = { [day]: 10 }
  const last = shift(day, -1)
  before.done[last] = [getDay(before, last)[0].id]
  for (const scope of ['schedule', '3', 'today']) {
    const result = restoreSchedule(before, backup, day, scope)
    assert.deepEqual(getDay(result, day), getDay(backup, day))
    assert.deepEqual(getDay(result, last), getDay(before, last))
    assert.equal(result.notices, true)
    assert.deepEqual(result.done, before.done)
    assert.deepEqual(result.outside, before.outside)
    if (scope === 'today') assert.deepEqual(result.routine, before.routine)
    if (scope !== 'schedule') assert.deepEqual(result.windows, before.windows)
  }
})
test('the repeated local hour chooses the correct occurrence for a sprint', () => {
  const previous = process.env.TZ
  try {
    process.env.TZ = 'Europe/Amsterdam'
    for (const offset of ['+02:00', '+01:00']) {
      const now = new Date('2026-10-25T02:15:00' + offset)
      const data = initialData()
      const block = makeBlock('focus', 125, 150)
      data.dates[dateKey(now)] = [block]
      assert.equal(current(data, now).left, 15)
      assert.equal(startTimer('focus', 25, now, block)?.end, +now + 900000)
    }
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})

test('a sprint ending inside the skipped hour stops when the clocks jump forward', () => {
  const previous = process.env.TZ
  try {
    process.env.TZ = 'Europe/Amsterdam'
    const now = new Date('2026-03-29T01:55:00+01:00')
    const data = initialData()
    const block = makeBlock('focus', 110, 135)
    data.dates[dateKey(now)] = [block]
    assert.equal(current(data, now).left, 5)
    assert.equal(startTimer('focus', 25, now, block)?.end, +now + 300000)
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})
