import test from 'node:test'
import assert from 'node:assert/strict'
import {
  activePhoneWindows,
  at,
  dataSchema,
  everyDay,
  getDay,
  initialData,
  makeBlock,
  shift,
  type Data,
  type PlannedActivity,
} from '../src/model'
import { buildWeek, fromIdea, setupFor } from '../src/week-plan'

const today = '2027-01-04'
const now = at(today, 660)
function plan(data: Data, items: PlannedActivity[], accept = false) {
  return buildWeek(data, data.prefs, items, data.windows, today, today, true, true, now, false, accept)
}

test('one shared lunch setting handles earlier all-outside weeks and preserves daily times', () => {
  const data = initialData()
  const lunch = setupFor(data).find((b) => b.id === 'lunch')!
  assert.equal(lunch.location, 'Outside')
  assert.ok(lunch.overrides.every((day) => !day))
  data.weeklySetup = [
    {
      ...lunch,
      location: 'Home',
      overrides: everyDay.map((i) => ({
        location: 'Outside' as const,
        ...(i === 0 && { time: 750, length: 30 }),
      })),
    },
  ]
  const [restored] = setupFor(data)
  assert.equal(restored.location, 'Outside')
  const { data: next } = plan(data, [{ ...restored, location: 'Home' }])
  assert.ok(next.routine.every((day) => day[0].title === 'Lunch at home'))
  assert.equal(next.routine[0][0].start, 750)
  assert.equal(next.routine[0][0].end, 780)
  assert.equal(next.routine[1][0].start, 720)
})

test('daily focus locations change the title, while named library meals retain their own instructions', () => {
  const data = initialData()
  const cafe = setupFor(data).find((item) => item.id === 'cafe-focus')!
  cafe.overrides[0] = { location: 'Home' }
  const lunch = fromIdea(
    {
      title: 'Lunch with Sam',
      kind: 'meal',
      message: 'Meet by the canal.',
      start: 720,
      length: 30,
      offline: true,
    },
    [0],
  )
  const { data: next } = plan(data, [cafe, lunch])
  const [meal, focus] = getDay(next, today)
  assert.equal(focus.title, 'Focus sprint')
  assert.equal(meal.title, 'Lunch with Sam')
  assert.equal(meal.message, 'Meet by the canal.')
  assert.equal(next.routine[1][0].title, 'Focus at a café')
})

test('accepting a date-specific alternative preserves other exact starts and the weekly default', () => {
  const data = initialData()
  const meeting = { ...makeBlock('custom', 660, 720, 'Meeting'), pinned: true }
  data.dates[today] = [meeting]
  const gym = { ...setupFor(data).find((item) => item.id === 'gym')!, days: [0], time: 700 }
  const lunch = { ...setupFor(data).find((item) => item.id === 'lunch')!, days: [0], time: 760 }
  const before = plan(data, [gym, lunch])
  assert.equal(before.conflicts.length, 1)
  assert.equal(before.conflicts[0].suggestion, '10:00')
  const result = plan(data, [gym, lunch], true)
  assert.equal(result.conflicts.length, 0)
  const [visit, pin, meal] = getDay(result.data, today)
  assert.deepEqual(pin, meeting)
  assert.deepEqual([visit.start, visit.end, meal.start], [600, 660, 760])
  assert.equal(getDay(result.data, shift(today, 7))[0].start, 700)
  assert.deepEqual(result.data.weeklySetup, [gym, lunch])
  dataSchema.parse(result.data)
})

test('accepted routine conflicts reopen at the offered exact time and leave other weekdays alone', () => {
  const data = initialData()
  data.routine[0] = [{ ...makeBlock('custom', 660, 720), pinned: true }]
  const gym = { ...setupFor(data).find((item) => item.id === 'gym')!, days: [0, 1], time: 700 }
  const { data: next } = plan(data, [gym], true)
  assert.equal(setupFor(next)[0].overrides[0]?.time, 720)
  assert.equal(next.routine[0][1].start, 720)
  assert.equal(next.routine[1][0].start, 700)
  assert.equal(gym.overrides[0], null)
  assert.equal(plan(next, setupFor(next)).conflicts.length, 0)
})

test('multiple proposed alternatives fit together and are honored when accepted', () => {
  const data = initialData()
  data.dates[today] = [{ ...makeBlock('custom', 660, 720, 'Meeting'), pinned: true }]
  const activities = setupFor(data)
    .filter((item) => item.id === 'gym' || item.id === 'lunch')
    .map((item) => ({ ...item, days: [0], time: 700 }))
  const before = plan(data, activities)
  assert.deepEqual(
    before.conflicts.map((item) => item.suggestion),
    ['10:55', '12:00', '13:00'],
  )
  const result = plan(data, activities, true)
  assert.deepEqual(
    result.data.routine[0].map((b) => b.start),
    [655, 700],
  )
  assert.deepEqual(
    getDay(result.data, today).map((b) => b.start),
    [660, 720, 780],
  )
  dataSchema.parse(result.data)
})

test('a temporary choice timer reserves only its running interval during a week replan', () => {
  const data = initialData()
  const source = { ...makeBlock('walk', 660, 720), id: 'choice-test' }
  data.session = { kind: 'walk', start: +now, end: +at(today, 670), source }
  const walk = fromIdea(
    {
      title: 'Sketch',
      kind: 'custom',
      message: 'Pick up a pencil.',
      start: 660,
      length: 30,
      offline: true,
    },
    [0],
  )
  const result = plan(data, [walk])
  const rows = getDay(result.data, today)
  assert.deepEqual(
    rows.map((b) => [b.title, b.start]),
    [['Sketch', 670]],
  )
  assert.equal(result.data.session?.source?.id, source.id)
})

test('recurring phone window edits honor yesterday’s overnight rule', () => {
  const data = initialData()
  const next = buildWeek(data, data.prefs, [], [], today, today, true, true, at(today, 350), true).data
  assert.equal(activePhoneWindows(next, today, 350)[0]?.title, 'Evening offline')
  assert.equal(activePhoneWindows(next, today, 420).length, 0)
  assert.equal(activePhoneWindows(next, shift(today, 1), 350).length, 0)
})
