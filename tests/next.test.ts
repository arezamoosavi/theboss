import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  applyPlan,
  at,
  current,
  dataSchema,
  defaults,
  finishTimer,
  getDay,
  initialData,
  makeBlock,
  move,
  shift,
  startTimer,
  updateRoutine,
} from '../src/model'
import { restore } from '../src/storage'
import { canUndoRescue, rescueDay, undoRescue } from '../src/rescue'
import { weekSummary } from '../src/insights'

const day = '2026-12-31'
const legacy = () => restore(readFileSync('tests/fixtures/daymark-v1.json', 'utf8'))

test('a banner sprint borrows the exact deadline and instruction, even at a partial minute', () => {
  const data = legacy()
  const now = new Date(+at(day, 687) + 31400)
  const before = current(data, now)
  assert.equal(before.sprintMinutes, 3)
  data.session = startTimer('focus', before.sprintMinutes, now, before.activeBlock)
  const live = current(restore(JSON.stringify(data)), now)
  assert.equal(live.title, 'Write chapter four')
  assert.equal(live.message, 'Open the draft')
  assert.equal(+live.end, +at(day, 690))
  assert.equal(live.offline, true)
  assert.equal(startTimer('focus', 25, at(day, 690), before.activeBlock), null)
  assert.equal(startTimer('focus', 25, now)?.end, +now + 1500000)
  assert.equal(finishTimer(data, +live.end - 1), data)
  const finished = finishTimer(data, +live.end)
  assert.equal(finished.sprints?.[day], 1)
  assert.equal(finishTimer(finished, +live.end + 1), finished)
  assert.equal(weekSummary(finished, day).focus, 0)
})

test('older unmarked edits survive weekly and one-off plans, with a way to opt out', () => {
  const data = legacy()
  for (const repeat of [true, false]) {
    const next = applyPlan(data, defaults, day, day, repeat)
    const dated = shift(day, 1)
    for (const block of data.routine[3])
      assert.deepEqual(
        getDay(next, day).find((b) => b.id === block.id),
        block,
      )
    assert.deepEqual(
      getDay(next, dated).find((b) => b.id === 'override'),
      data.dates[dated][0],
    )
    assert.ok(!next.routine[4].some((b) => b.id === 'override'))
    assert.deepEqual(next.done, data.done)
    const replaced = applyPlan(data, defaults, day, day, repeat, false)
    assert.ok(!getDay(replaced, day).some((b) => b.id === 'custom-focus'))
    assert.deepEqual(
      getDay(replaced, day).find((b) => b.id === 'custom-walk'),
      data.routine[3][0],
    )
    dataSchema.parse(next)
  }
})

test('pins retain their identity and stop dragging, including when a day has a conflicting exception', () => {
  const d = initialData()
  const pin = {
    ...d.routine[3][0],
    start: 427,
    pinned: true,
    edited: true,
    title: 'Walk to the canal',
    message: 'Look for ducks',
    offline: false,
  }
  d.routine[3][0] = pin
  assert.equal(move(d.routine[3], 2, 0), d.routine[3])
  for (const wake of [360, 420, 480]) {
    const planned = applyPlan(d, { ...defaults, wake }, day, day, true, false)
    assert.deepEqual(
      getDay(planned, day).find((b) => b.id === pin.id),
      pin,
    )
    assert.equal(planned.routine[3].filter((b) => b.slot === 0).length, 1)
    dataSchema.parse(planned)
  }
  const fixed = { ...makeBlock('custom', 430, 445, 'One-day meeting'), pinned: true }
  d.dates[day] = [fixed]
  const next = applyPlan(d, defaults, day, day, true)
  assert.deepEqual(
    getDay(next, day).filter((b) => b.pinned),
    [fixed],
  )
  assert.deepEqual(
    getDay(next, shift(day, 7)).filter((b) => b.pinned),
    [pin],
  )
  dataSchema.parse(next)
})

test('a rescue gives one immediate step, preserves fixed work, and undo survives reload', () => {
  const d = initialData()
  const fixed = { ...makeBlock('custom', 960, 1010), pinned: true }
  const done = makeBlock('read', 1010, 1035)
  const work = makeBlock('focus', 900, 960, 'Write chapter four', 'Open the draft')
  const plan = [makeBlock('walk', 870, 900), work, fixed, done, makeBlock('bed', 1300, 1380)]
  d.dates[day] = plan
  d.done[day] = [done.id]
  const now = at(day, 870)
  const next = restore(JSON.stringify(rescueDay(d, now).data))
  const after = getDay(next, day)
  assert.equal(current(next, now).title, 'Step outside')
  assert.equal(current(next, now).left, 10)
  assert.equal(after[1].start, 880)
  assert.equal(after[1].message, work.message)
  assert.equal(after[2].id, plan[0].id) // Keep older walks without edit metadata.
  assert.deepEqual(after.slice(3), plan.slice(2))
  assert.deepEqual(next.done, d.done)
  assert.deepEqual(next.routine, d.routine)
  assert.ok(canUndoRescue(next, day))
  assert.deepEqual(undoRescue(next, day).dates, d.dates)
  next.done[day].push(work.id)
  assert.equal(undoRescue(next, day), next)
})

test('a rescue on a routine restores it without creating an override or losing later routine changes', () => {
  const data = initialData()
  const next = restore(JSON.stringify(rescueDay(data, at(day, 870)).data))
  assert.deepEqual(undoRescue(next, day).dates, {})
  const edited = updateRoutine(next, day, 3, [makeBlock('custom', 500, 520)])
  const restored = undoRescue(edited, day)
  assert.deepEqual(getDay(restored, day), data.routine[3])
  assert.deepEqual(restored.routine, edited.routine)
})

test('plans from before pins get the same short rescue without duplicating a moved morning walk', () => {
  const data = initialData()
  for (const block of data.routine[3]) {
    delete block.edited
    delete block.slot
  }
  const walk = data.routine[3][0]
  walk.start = 427
  walk.pinned = true
  const next = applyPlan(data, defaults, day, day, true)
  assert.deepEqual(next.routine[3][0], walk)
  const rescued = rescueDay(data, at(day, 870)).data
  const after = getDay(rescued, day).filter((b) => b.start >= 870)
  assert.deepEqual(
    after.slice(0, 3).map((b) => [b.start, b.kind]),
    [
      [870, 'walk'],
      [880, 'focus'],
      [905, 'work'],
    ],
  )
})

test('rescue at every minute respects checked blocks, pins, meals, gym, wind-down and sleep', () => {
  const d = initialData()
  const blocks = d.routine[3]
  blocks[2].pinned = true
  d.done[day] = [blocks[3].id]
  for (let m = 0; m < 1440; m++) {
    const result = rescueDay(d, at(day, m)).data
    if (m < 420 || m >= 1320) assert.equal(result, d)
    if (result === d) continue
    const after = getDay(result, day)
    for (const block of blocks.filter(
      (b) =>
        b.pinned ||
        b.end <= m ||
        b.slot === 900 ||
        b.kind === 'meal' ||
        b.kind === 'gym' ||
        b === blocks[3],
    ))
      assert.deepEqual(
        after.find((b) => b.id === block.id),
        block,
      )
    assert.ok(after.every((b, i) => b.start < b.end && (!i || b.start >= after[i - 1].end)))
    assert.equal(new Set(after.map((b) => b.id)).size, after.length)
  }
  d.session = startTimer('focus', 25, at(day, 870))
  assert.equal(rescueDay(d, at(day, 875)).data, d)
})

test('insights distinguish unknown time from zero, checked walks from planned walks and independent timers', () => {
  const data = initialData()
  assert.equal(weekSummary(data, day).outside, undefined)
  const previous = shift(day, -3)
  data.outside = { [day]: 0, [previous]: 41, [shift(day, -7)]: 120 }
  data.usage = { [previous]: { total: 80, apps: [] }, [day]: { total: 0, apps: [] } }
  const blocks = getDay(data, day)
  data.done[day] = blocks.filter((b) => ['walk', 'read', 'focus'].includes(b.kind)).map((b) => b.id)
  data.sprints = { [previous]: 3 }
  const summary = weekSummary(data, day)
  assert.equal(summary.walkDays.size, 1)
  assert.equal(summary.walks, 3)
  assert.equal(summary.entries, 2)
  assert.equal(summary.outside, 41)
  assert.equal(summary.trend?.change, -80)
  assert.equal(summary.focus, 2)
  assert.equal(summary.timers, 3)
  assert.equal(summary.reading, 2)
  assert.equal(summary.offline, 7)
})

test('the scene follows the clock, with priority for focus and rest', () => {
  const data = initialData()
  assert.deepEqual(
    [380, 425, 680, 870, 1090, 1330].map((m) => current(data, at(day, m)).scene),
    ['evening', 'dawn', 'summit', 'coast', 'sunset', 'evening'],
  )
  data.session = startTimer('focus', 25, at(day, 870))
  assert.equal(current(data, at(day, 875)).scene, 'summit')
})
