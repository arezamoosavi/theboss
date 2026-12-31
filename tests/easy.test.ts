import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseEssentials, easyView } from '../src/easy'
import { at, current, dataSchema, getDay, initialData, makeBlock, shift, startTimer } from '../src/model'
import { toggleDone } from '../src/insights'
import { calendar } from '../src/device'
import { widgetPlan } from '../src/lockscreen/schedule'

const day = '2027-01-01'
const now = at(day, 660)

test('easy mode shortens one work block and one walk and keeps the scheduled gym', () => {
  const data = initialData()
  const original = structuredClone(data)
  const easy = chooseEssentials(data, now)
  const view = easyView(data, now, easy)
  const rows = getDay(view, day)
  assert.deepEqual(
    rows.map((b) => [b.kind, b.start, b.end]),
    [
      ['focus', 660, 685],
      ['walk', 870, 885],
      ['gym', 1020, 1080],
    ],
  )
  assert.equal(current(view, now).left, 25)
  assert.equal(current(view, at(day, 686)).title, 'Free time')
  assert.equal(current(view, at(day, 1270)).title, 'No phone')
  assert.equal(current(view, at(day, 1390)).title, 'Time for bed')
  assert.deepEqual(getDay(view, shift(day, 1)), getDay(data, shift(day, 1)))
  assert.equal(easyView(data, at(shift(day, 1), 0), easy), data)
  assert.deepEqual(data, original)
  const checked = toggleDone(data, day, rows[0].id)
  const later = easyView(checked, at(day, 811), easy)
  assert.equal(current(later, at(day, 811)).title, 'Free time')
  const again = chooseEssentials(checked, now)
  assert.deepEqual(again.keep.sort(), [rows[1].id, rows[2].id].sort())
  assert.equal(getDay(checked, day).find((b) => b.id === rows[0].id)!.end, 720)
})

test('open days respect pins, completed work, active timers and days with nothing scheduled', () => {
  const data = initialData()
  const walk = makeBlock('walk', 690, 710)
  const pin = { ...makeBlock('walk', 800, 855, 'Walk with a friend'), pinned: true }
  const gym = makeBlock('gym', 900, 960)
  const work = makeBlock('focus', 640, 740)
  data.dates[day] = [work, walk, pin, gym]
  data.done[day] = [gym.id]
  const easy = chooseEssentials(data, now)
  assert.deepEqual(easy.keep, [work.id])
  assert.deepEqual(getDay(easyView(data, now, easy), day)[1], pin)
  const open = { ...easy, open: true }
  assert.deepEqual(getDay(easyView(data, now, open), day), [pin])
  data.session = startTimer('focus', 25, now, work)
  const running = easyView(data, now, open)
  assert.equal(current(running, now).session?.end, data.session!.end)
  assert.equal(getDay(running, day)[0].end, 685)
  assert.deepEqual(getDay(easyView(data, at(day, 686), open), day), [pin])
  data.dates[day] = []
  assert.deepEqual(getDay(easyView(data, now, chooseEssentials(data, now)), day), [])
})

test('a monthly overlay stays hidden for today in the banner, exported calendar and widget only', () => {
  const data = initialData()
  const block = makeBlock('custom', 770, 790, 'Monthly review')
  data.monthly = [{ first: day, block, splitId: 'split' }]
  const view = easyView(data, now, chooseEssentials(data, now))
  assert.ok(getDay(data, day).some((b) => b.id === block.id))
  assert.equal(current(view, at(day, 775)).title, 'Free time')
  assert.deepEqual(data.monthly[0].except, undefined)
  assert.ok(getDay(view, '2027-02-01').some((b) => b.id === block.id))
  assert.ok(!calendar(view, now, true).includes('Monthly review'))
  assert.ok(!widgetPlan(view, now).dates[day].some((row) => row.title === 'Monthly review'))
  assert.ok(widgetPlan(view, now).dates[day].some((row) => row.title === 'Afternoon walk'))
})

test('easy mode stays inside the original slots even when enabled late or just before a task ends', () => {
  const data = initialData()
  const original = getDay(data, day)
  for (const time of [0, 419, 420, 461, 625, 716, 720, 899, 1021, 1079, 1230, 1400]) {
    const instant = at(day, time)
    const view = easyView(data, instant, chooseEssentials(data, instant))
    dataSchema.parse(view)
    const blocks = getDay(view, day)
    assert.ok(blocks.length <= 3)
    for (const b of blocks) {
      const full = original.find((block) => block.id === b.id)!
      assert.ok(b.start >= Math.max(time, full.start) && b.end <= full.end)
    }
  }
})
