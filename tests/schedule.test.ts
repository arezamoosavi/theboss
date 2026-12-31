import test from 'node:test'
import assert from 'node:assert/strict'
import {
  applyPlan,
  at,
  current,
  dataSchema,
  dateKey,
  defaults,
  everyDay,
  generate,
  getDay,
  initialData,
  isActive,
  makeBlock,
  move,
  place,
  shift,
  weekday,
  hoursFor,
  bedtime,
  updateRoutine,
} from '../src/model'
import { calendar, restore } from '../src/device'

const day = '2026-12-31'
test('blocks use local wall time, end exclusive, across the year', () => {
  const data = initialData()
  assert.equal(shift(day, 1), '2027-01-01')
  assert.equal(weekday(day), 3)
  assert.equal(current(data, at(day, 629)).title, 'Coffee break')
  const s = current(data, at(day, 630))
  assert.equal(s.title, 'Focus sprint')
  assert.equal(s.left, 90)
  assert.equal(s.offline, true)
  assert.equal(current(data, at(day, 720)).title, 'Lunch outside')
  assert.equal(current(data, at(day, 1380)).title, 'Time for bed')
  assert.equal(+current(data, at(day, 1439)).end, +at('2027-01-01', 420))
  assert.equal(+current(data, at('2027-01-01', 1)).start, +at(day, 1380))
})
test('a Monday evening window includes Tuesday morning only', () => {
  const w = { ...initialData().windows[1], days: [0] }
  assert.equal(isActive(w, '2026-12-28', 1350), true)
  assert.equal(isActive(w, '2026-12-28', 100), false)
  assert.equal(isActive(w, '2026-12-29', 100), true)
  assert.equal(isActive(w, '2026-12-29', 420), false)
  assert.equal(isActive({ ...w, enabled: false }, '2026-12-29', 100), false)
})
test('overlapping windows do not hide the main task or force the next block offline', () => {
  const d = initialData()
  d.windows.push({ ...d.windows[0], id: 'flip', start: 910, end: 935 })
  assert.equal(current(d, at(day, 910)).title, 'Light work')
  assert.equal(current(d, at(day, 910)).offline, true)
  assert.equal(current(d, at(day, 935)).offline, false)
})
test('placing blocks preserves free time, splits overlaps and retains unique keys', () => {
  const original = makeBlock('walk', 500, 600)
  const placed = place([original], makeBlock('read', 510, 530))
  assert.deepEqual(
    placed.map((b) => [b.start, b.end]),
    [
      [500, 510],
      [510, 530],
      [530, 600],
    ],
  )
  assert.equal(new Set(placed.map((b) => b.id)).size, 3)
  const next = move([...placed, makeBlock('cafe', 620, 700)], 0, 3)
  assert.deepEqual(
    next.map((b) => [b.start, b.end]),
    [
      [500, 520],
      [520, 590],
      [590, 670],
      [690, 700],
    ],
  )
})
test('defaults, shortened routines and no-gym days always have positive consecutive blocks', () => {
  for (const i of everyDay) {
    for (const hours of [300, 541, 960, 1440]) {
      const day = generate({ ...defaults, wake: 0, bed: hours, gym: false, leisure: ['movie'] }, i)
      assert.equal(day[0].start, 0)
      assert.equal(day.at(-1)?.end, hours)
      assert.ok(
        day.every((b, j) => b.kind !== 'gym' && b.start < b.end && (!j || b.start === day[j - 1].end)),
      )
    }
  }
})
test('a one-off week uses its own sleep hours and the recurring schedule resumes later', () => {
  const d = initialData(),
    prefs = { ...defaults, bed: 1200, wake: 360 }
  const week = applyPlan(d, prefs, day, day, false)
  assert.equal(current(week, at(day, 1200)).title, 'Time for bed')
  assert.equal(current(week, at(shift(day, 7), 1200)).title, current(d, at(shift(day, 7), 1200)).title)
  const later = applyPlan(d, prefs, day, shift(day, 1), true)
  assert.equal(getDay(later, day), getDay(d, day))
  assert.equal(getDay(later, shift(day, 7))[0].start, 360)
})
test('resuming a quick session past expiry uses the present block', () => {
  const d = initialData()
  d.session = { kind: 'read', start: +at(day, 710), end: +at(day, 733) }
  assert.equal(current(d, at(day, 721)).title, 'Read a book')
  assert.equal(current(d, at(day, 740)).title, 'Lunch outside')
})
test('midnight and DST use adjacent calendar days rather than fixed 24h durations', () => {
  for (const d of ['2026-03-29', '2026-10-25']) {
    assert.equal(dateKey(at(d, 1440)), shift(d, 1))
    const n = current(initialData(), at(d, 60))
    assert.equal(n.end.getHours(), 7)
    assert.equal(n.left, (+at(d, 420) - +at(d, 60)) / 60000)
  }
})
test('calendar exports future local instants, merges simultaneous events and folds UTF-8 safely', () => {
  const d = initialData()
  d.routine[3][0].title = 'Walk;\nBEGIN:VEVENT, 🌲'.padEnd(50, 'é')
  const result = calendar(d, at(day, 415))
  const unfolded = result.replaceAll('\r\n ', '')
  const starts = unfolded.match(/^DTSTART:.+$/gm)!
  assert.equal(starts.length, new Set(starts).size)
  assert.equal(starts.length, unfolded.match(/^BEGIN:VALARM/gm)?.length)
  assert.ok(result.split('\r\n').every((l) => Buffer.byteLength(l) <= 75))
  assert.ok(unfolded.includes('Walk\\;\\nBEGIN:VEVENT\\, 🌲'))
  assert.ok(!calendar(d, at(day, 421)).includes(starts[0]))
})
test('backups round trip and reject invalid and overlapping schedules', () => {
  const d = initialData()
  assert.deepEqual(restore(JSON.stringify(d)), d)
  assert.throws(() => restore('{}'))
  d.routine[0][1].start = d.routine[0][0].start
  assert.ok(!dataSchema.safeParse(d).success)
})

test('completed days keep their blocks and sleep hours across new templates and reloads', () => {
  const data = initialData()
  const yesterday = shift(day, -1)
  const old = getDay(data, yesterday)
  data.done[yesterday] = [old[0].id]
  const prefs = { ...defaults, walk: false, wake: 480, bed: 1260 }
  const tomorrow = shift(day, 1)
  for (const first of [day, tomorrow]) {
    const next = restore(JSON.stringify(applyPlan(data, prefs, day, first, true)))
    assert.deepEqual(getDay(next, yesterday), old)
    assert.equal(next.done[yesterday][0], getDay(next, yesterday)[0].id)
    assert.equal(hoursFor(next, yesterday).bed, defaults.bed)
    assert.equal(getDay(next, first)[0].title, 'Slow morning')
    assert.equal(getDay(next, first)[0].start, 480)
    if (first === tomorrow) assert.deepEqual(getDay(next, day), getDay(data, day))
  }
  const changed = updateRoutine(data, day, weekday(yesterday), [makeBlock('work', 500, 600)])
  assert.deepEqual(getDay(changed, yesterday), old)
  assert.equal(getDay(changed, shift(yesterday, 7))[0].kind, 'work')
})
test('an explicit activity delays the bedtime alarm until the same instant as the banner', () => {
  const data = initialData()
  for (const end of [1410, 1440]) {
    data.dates[day] = [makeBlock('custom', 1350, end, 'Late rehearsal')]
    assert.equal(current(data, at(day, 1380)).title, 'Late rehearsal')
    assert.equal(current(data, at(day, end)).title, 'Time for bed')
    assert.equal(+bedtime(data, day)!, +at(day, end))
    const events = calendar(data, at(day, 1300))
      .split('BEGIN:VEVENT')
      .filter((e) => e.includes('SUMMARY:Time for bed'))
    const stamp = at(day, end).toISOString().replaceAll(/[-:]/g, '').slice(0, 15) + 'Z'
    assert.ok(events[0].includes('DTSTART:' + stamp))
  }
  data.hours[day] = { wake: 420, bed: 1440 }
  data.dates[shift(day, 1)] = [makeBlock('read', 0, 30)]
  assert.equal(+bedtime(data, day)!, +at(day, 1470))
  assert.equal(current(data, at(day, 1440)).title, 'Read a book')
  assert.equal(current(data, at(day, 1470)).title, 'Time for bed')
})

test('a session spanning midnight skips covered activities and resumes the remainder', () => {
  const data = initialData()
  const tomorrow = shift(day, 1)
  data.dates[tomorrow] = [makeBlock('read', 0, 10), makeBlock('walk', 10, 35)]
  data.session = { kind: 'focus', start: +at(day, 1430), end: +at(tomorrow, 15) }
  for (const now of [at(day, 1435), at(tomorrow, 11)]) {
    const status = current(data, now)
    assert.equal(status.nextDay, tomorrow)
    assert.equal(status.upcoming[0].kind, 'walk')
    assert.equal(status.resumeAt, 15)
    assert.equal(status.activeBlock, undefined)
  }
  assert.equal(current(data, at(tomorrow, 15)).activeBlock?.kind, 'walk')
})
