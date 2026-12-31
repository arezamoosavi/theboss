import test from 'node:test'
import assert from 'node:assert/strict'
import { toggleDone } from '../src/insights'
import { mentorView, suggestDay } from '../src/mentor'
import { at, current, dataSchema, getDay, initialData, makeBlock, shift, startTimer } from '../src/model'

const day = '2027-01-01'
const now = at(day, 660)

test('the first easy action fits the short opening before a pin, with room after the commitment', () => {
  const data = initialData()
  const pin = { ...makeBlock('custom', 668, 780, 'Lunch with Sam'), pinned: true }
  data.dates[day] = [pin]
  const proposal = suggestDay(data, now, [], 'Okay', 'Get moving')
  assert.deepEqual(
    proposal.actions.map(({ start, end }) => [start, end]),
    [
      [660, 668],
      [780, 805],
    ],
  )
  const view = mentorView(data, now, proposal)
  dataSchema.parse(view)
  assert.equal(current(view, now).title, 'Step outside')
  assert.equal(current(view, at(day, 668)).title, pin.title)
  assert.equal(mentorView(data, at(shift(day, 1), 0), proposal), data)
})

test('only the running portion of an unpinned task occupies the lighter schedule', () => {
  const data = initialData()
  const work = makeBlock('focus', 600, 780, 'Write chapter three')
  data.dates[day] = [work]
  data.session = startTimer('focus', 25, now, work)
  const proposal = suggestDay(data, now, [], 'Good', 'Finish something')
  assert.equal(proposal.actions[0].start, 685)
  assert.equal(
    proposal.actions.some((b) => b.kind === 'focus'),
    false,
  )
  const view = mentorView(data, now, proposal)
  assert.equal(current(view, now).session?.end, data.session?.end)
  assert.equal(current(view, at(day, 685)).title, 'Step outside')
  assert.equal(getDay(data, day)[0].end, 780)
  const keepWork = suggestDay(data, now, [work.id], 'Okay', 'Get moving')
  assert.equal(keepWork.actions[0].start, 780)
})

test('replanning after an easy walk and a scheduled focus completion recommends a different action', () => {
  const data = initialData()
  const work = makeBlock('focus', 570, 600, 'Send the proposal')
  data.dates[day] = [work]
  const [walk] = suggestDay(data, now, [], 'Low', 'Get outside').actions
  const checked = toggleDone(toggleDone(data, day, work.id), day, walk.id, walk)
  const later = suggestDay(checked, at(day, 700), [], 'Good', 'You decide')
  assert.deepEqual(
    later.actions.map((b) => b.kind),
    ['read'],
  )
})

test('a saved walk keeps its cue and length and late availability avoids starting work at bedtime', () => {
  const data = initialData()
  data.dates[day] = []
  data.library = [
    {
      id: 'canal',
      category: 'Move',
      kind: 'walk',
      title: 'Canal loop',
      start: 660,
      length: 10,
      offline: true,
      message: 'Walk to the bridge.',
    },
  ]
  const [walk] = suggestDay(data, now, [], 'Good', 'Get outside').actions
  assert.equal(walk.title, 'Canal loop')
  assert.equal(walk.message, 'Walk to the bridge.')
  assert.equal(walk.end - walk.start, 10)
  const meeting = { ...makeBlock('custom', 661, 1210, 'Workshop'), pinned: true }
  data.dates[day] = [meeting]
  const later = suggestDay(data, now, [], 'Good', 'Finish something')
  assert.deepEqual(
    later.actions.map((b) => b.kind),
    ['read'],
  )
  assert.equal(later.actions[0].start, 1210)
})

test('a weekly focus session keeps a personal instruction even with a generic title', () => {
  const data = initialData()
  data.dates[day] = [
    {
      ...makeBlock('focus', 780, 795, 'Focus sprint', 'Open the draft and write two paragraphs.'),
      id: 'planned-focus',
      edited: false,
    },
  ]
  const [action] = suggestDay(data, now, [], 'Okay', 'Finish something').actions
  assert.equal(action.message, 'Open the draft and write two paragraphs.')
  assert.equal(action.end - action.start, 15)
})
