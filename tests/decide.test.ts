import test from 'node:test'
import assert from 'node:assert/strict'
import { beginTimer } from '../src/commands'
import {
  decisionBlock,
  decisionCue,
  decisionOptions,
  decisionWindow,
  nextQuestion,
  optionKey,
  personalOption,
  rankOptions,
} from '../src/decide-options'
import { at, current, dataSchema, initialData, makeBlock, reconcileTimer } from '../src/model'

const day = '2027-01-01'
const now = at(day, 660)

test('day and evening choices reflect the time, active plan and saved library', () => {
  const data = initialData()
  const done = makeBlock('walk', 645, 670, 'Completed')
  const pin = { ...makeBlock('custom', 670, 690, 'Doctor'), pinned: true }
  data.done[day] = [done.id]
  data.dates[day] = [done, pin, makeBlock('work', 690, 710, 'Send report')]
  data.library = [
    {
      id: 'my-study',
      title: 'Focus at home',
      category: 'Make',
      kind: 'focus',
      start: 660,
      length: 10,
      offline: false,
      message: 'Open the draft.',
    },
    {
      id: 'sister',
      title: 'Call my sister',
      category: 'Connect',
      kind: 'custom',
      start: 880,
      length: 15,
      offline: false,
      message: 'Ask about her trip.',
    },
  ]
  const original = structuredClone(data)
  const ideas = decisionOptions(data, now)
  assert.equal(ideas[0].title, 'Send report')
  assert.equal(ideas[0].source, 'Today')
  assert.ok(!ideas.some(({ title }) => ['Completed', 'Doctor'].includes(title)))
  assert.ok(ideas.slice(0, 8).some(({ title }) => title === 'Have breakfast'))
  const template = ideas.find(({ title }) => title === 'Focus at home')!
  assert.equal(template.message, 'Open the draft.')
  assert.equal(template.offline, false)
  assert.equal(template.length, 10)
  assert.equal(template.place, 'home')
  assert.equal(ideas.find(({ source }) => source === 'Library')?.need, 'social')
  const night = decisionOptions(data, at(day, 1200))
  assert.equal(night[0].title, 'Watch a movie at home')
  assert.ok(night.slice(0, 6).some(({ title }) => title === 'Go to a party'))
  assert.ok(!night.some(({ title }) => title === 'Have breakfast'))
  assert.deepEqual(data, original)
})

test('personal variations on familiar choices preserve the text and ask about location', () => {
  const home = personalOption('  Focus   on work at home ')
  const cafe = personalOption('Study at the cafe')
  assert.equal(home.title, 'Focus on work at home')
  assert.equal(optionKey(home.title), optionKey('FOCUS on   work at HOME '))
  const location = nextQuestion([home, cafe])!
  assert.equal(location.title, 'Where would you work better?')
  assert.deepEqual(location.answers.find((a) => a.label === 'At a café')?.matches, [cafe])
  assert.notEqual(nextQuestion([home, cafe], location.title)?.title, location.title)
  assert.equal(nextQuestion([cafe]), undefined)
})

test('the second question narrows only matching choices for an evening out', () => {
  const options = ['Watch a film', 'Go to the cinema', 'Go partying', 'Meet at the pub'].map(
    personalOption,
  )
  const need = nextQuestion(options)!
  assert.deepEqual(
    need.answers.map((a) => a.label),
    ['Unwind', 'Spend time with people'],
  )
  const [rest, social] = need.answers
  const place = nextQuestion(rest.matches, need.title)!
  assert.equal(place.title, 'Where would you like to be?')
  assert.deepEqual(place.answers[1].matches, [options[1]])
  const energy = nextQuestion(social.matches, need.title)!
  assert.equal(energy.title, 'How much energy do you want to spend?')
  assert.deepEqual(energy.answers[0].matches, [options[3]])
})

test('personal options with no location can still be compared by goal', () => {
  const options = ['Read my book', 'Go to the gym', 'Eat lunch', 'Study'].map(personalOption)
  assert.ok(options.every((item) => item.place === undefined))
  const question = nextQuestion(options)!
  assert.equal(question.title, 'What would help right now?')
  assert.deepEqual(
    question.answers.map((answer) => answer.label),
    ['Make progress', 'Get moving', 'Eat something', 'Unwind'],
  )
})

test('unknown options stay selectable without guesses, repeated questions or sorting side effects', () => {
  const items = ['Buy milk', 'Run errands', 'Sketch'].map(personalOption)
  assert.ok(items.every((item) => item.need === undefined))
  const urgent = nextQuestion(items)!
  assert.equal(urgent.title, 'Would one be harder to do later?')
  assert.equal(nextQuestion(items, urgent.title)?.title, 'Which feels easiest to start?')
  assert.equal(rankOptions(items, urgent.answers[2].matches, 25)[0].title, 'Sketch')
  assert.equal(rankOptions(items, items, 25)[0].title, 'Buy milk')
  assert.equal(items[0].title, 'Buy milk')
})

test('short openings favour practical choices and launch a temporary source without replacing the agenda', () => {
  const data = initialData()
  const pin = { ...makeBlock('custom', 678, 700, 'Meeting'), pinned: true }
  data.dates[day] = [pin]
  const { room } = decisionWindow(data, now)
  assert.equal(room, 18)
  const cinema = personalOption('Go to the cinema')
  const walk = personalOption('Take a walk')
  assert.equal(rankOptions([cinema, walk], [], room)[0], walk)
  assert.match(decisionCue(cinema, room), /later/)
  const focus = personalOption('Focus at home')
  const action = decisionBlock(focus, now, room)
  assert.match(action.id, /^choice-/)
  assert.equal(action.end, pin.start)
  data.session = beginTimer(data, action.kind, action.end - action.start, now, action)
  assert.equal(beginTimer(data, action.kind, action.end - action.start, now, action), null)
  assert.equal(current(dataSchema.parse(data), now).title, focus.title)
  assert.match(decisionWindow(data, now).blocked!, /timer/)
  assert.match(decisionWindow(data, at(day, pin.start)).blocked!, /Meeting/)
  assert.equal(current(data, at(day, pin.start)).title, pin.title)
  assert.deepEqual(data.dates[day], [pin])
  const sooner = { ...pin, start: 665 }
  data.dates[day] = [sooner]
  assert.equal(reconcileTimer(data, now).session?.end, +at(day, sooner.start))
  data.done[day] = [pin.id]
  data.session = null
  assert.equal(decisionWindow(data, now).end, data.prefs.bed)
})

test('timers honor the short sprint ceiling, bedtime and the end of today', () => {
  const data = initialData()
  const movie = personalOption('Watch a movie')
  assert.equal(decisionBlock(movie, now, 90).end, 685)
  assert.equal(decisionBlock(movie, now, 10).end, 665)
  assert.equal(decisionBlock(personalOption('Focus at home'), now, 10).end, 670)
  assert.match(decisionWindow(data, at(day, 1380)).blocked!, /sleep/)
  assert.match(decisionWindow(data, at(day, 300)).blocked!, /sleep/)
  data.hours[day] = { wake: 420, bed: 1440 }
  const last = at(day, 1438)
  const { room } = decisionWindow(data, last)
  assert.equal(room, 2)
  assert.equal(decisionBlock(movie, last, room).end, 1440)
})
