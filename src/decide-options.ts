import {
  atOccurrence,
  clock,
  dateKey,
  getDay,
  habits,
  hoursFor,
  minutes,
  pinLimit,
  sprintLimit,
  uid,
  type Block,
  type Data,
  type Kind,
} from './model'

const needs = {
  work: 'Make progress',
  movement: 'Get moving',
  meal: 'Eat something',
  rest: 'Unwind',
  social: 'Spend time with people',
}
type Need = keyof typeof needs
export type Option = Pick<Block, 'kind' | 'title' | 'message' | 'offline'> & {
  length: number
  need?: Need
  place?: 'home' | 'out'
  pace?: 'calm' | 'active'
  source?: 'Today' | 'Library'
}

type Suggestion = [string, Kind, Need, Option['place'], Option['pace'], number, string]
const daytime: Suggestion[] = [
  [
    'Focus at home',
    'focus',
    'work',
    'home',
    'calm',
    25,
    'Clear one spot at your desk. Open the task and write the first line.',
  ],
  [
    'Work at a café',
    'focus',
    'work',
    'out',
    'active',
    25,
    'Pack your laptop and keys. Head to the closest familiar café.',
  ],
  [
    'Go for a run',
    'custom',
    'movement',
    'out',
    'active',
    20,
    'Put on your shoes. Start with an easy walk down the street.',
  ],
  [
    'Have breakfast',
    'meal',
    'meal',
    'home',
    'calm',
    15,
    'Pour a glass of water. Make the simplest breakfast you have.',
  ],
  [
    'Coffee outside',
    'break',
    'rest',
    'out',
    'calm',
    15,
    'Grab your keys. Walk to a nearby spot and sit outside with a coffee.',
  ],
  [
    'Read outside',
    'read',
    'rest',
    'out',
    'calm',
    20,
    'Take your book to a bench or a quiet café. Open to the next page.',
  ],
]
const evening: Suggestion[] = [
  [
    'Watch a movie at home',
    'movie',
    'rest',
    'home',
    'calm',
    90,
    'Put the phone away. Play the first film on your watchlist.',
  ],
  [
    'Go for a walk',
    'walk',
    'movement',
    'out',
    'calm',
    15,
    'Put on your shoes. Walk to the corner and back.',
  ],
  [
    'Go to the cinema',
    'movie',
    'rest',
    'out',
    'active',
    120,
    'Choose one nearby showing that fits your evening. Get ready to leave.',
  ],
  [
    'Meet friends at a bar',
    'custom',
    'social',
    'out',
    'calm',
    60,
    'Pick a familiar spot. If you want company, invite one friend.',
  ],
  [
    'Go to a party',
    'custom',
    'social',
    'out',
    'active',
    90,
    'Check when it starts and how you’ll get home. Pick an outfit.',
  ],
  [
    'Read at home',
    'read',
    'rest',
    'home',
    'calm',
    15,
    'Sit somewhere comfortable. Read one page before deciding how far to go.',
  ],
]

const byKind: Partial<Record<Kind, Need>> = {
  focus: 'work',
  cafe: 'work',
  work: 'work',
  meal: 'meal',
  walk: 'movement',
  gym: 'movement',
  break: 'rest',
  reflect: 'rest',
  read: 'rest',
  movie: 'rest',
}
const byCategory = { Move: 'movement', Reset: 'rest', Make: 'work', Connect: 'social' } as const
export const optionKey = (title: string) => title.trim().replace(/\s+/g, ' ').toLowerCase()

// Recognise common variations locally. Unknown choices still get an urgency
// and ease comparison, without forcing a category or requiring a network.
const aliases: [RegExp, string][] = [
  [/\b(?:cinema|movie theat(?:er|re))\b/, 'Go to the cinema'],
  [/\b(?:party|partying|clubbing)\b/, 'Go to a party'],
  [/\b(?:pub|bar)\b/, 'Meet friends at a bar'],
  [/\b(?:jog|jogging|running|a run)\b|^run$/, 'Go for a run'],
  [/\b(?:walk|walking|stroll)\b/, 'Go for a walk'],
  [/\bbreakfast\b/, 'Have breakfast'],
  [/\b(?:film|movie)\b/, 'Watch a movie at home'],
]

function familiarChoice(title: string) {
  const words = optionKey(title).replaceAll('é', 'e')
  const home = /\bhome\b/.test(words)
  const cafe = /\b(?:cafe|coffee shop)\b/.test(words)
  const outside = cafe || /\b(?:park|outside|outdoors)\b/.test(words)
  let match = aliases.find(([pattern]) => pattern.test(words))?.[1]
  if (/\b(?:work(?! out)|focus|study|studying|homework)\b/.test(words))
    match = cafe ? 'Work at a café' : home ? 'Focus at home' : undefined
  else if (/\b(?:read|reading)\b/.test(words) || /\bmy book\b/.test(words))
    match = outside ? 'Read outside' : home ? 'Read at home' : undefined
  else if (outside && /\bcoffee\b/.test(words)) match = 'Coffee outside'
  return [...daytime, ...evening].find(([name]) => name === match)
}

// A title can say enough about the activity without specifying a location.
const generalActivities: [RegExp, Kind][] = [
  [/\b(?:read|reading|my book)\b/, 'read'],
  [/\b(?:focus|work(?! out)|study|homework)\b/, 'focus'],
  [/\b(?:gym|workout|work out)\b/, 'gym'],
  [/\b(?:eat|lunch|dinner|meal)\b/, 'meal'],
]

export function decisionOptions(data: Data, now: Date): Option[] {
  const day = dateKey(now)
  const time = minutes(now)
  const options = new Map<string, Option>()
  const add = (option: Option) => {
    const key = optionKey(option.title)
    if (!options.has(key)) options.set(key, option)
  }
  const suggestions = time >= 300 && time < 1020 ? [...daytime, ...evening] : [...evening, ...daytime]
  const scheduled = getDay(data, day).filter(
    (b) =>
      b.end > time &&
      !b.pinned &&
      !data.done[day]?.includes(b.id) &&
      !['bed', 'free'].includes(b.kind) &&
      b.slot !== 900,
  )
  for (const b of scheduled.slice(0, 2)) {
    const template =
      suggestions.find(([title]) => optionKey(title) === optionKey(b.title)) ?? familiarChoice(b.title)
    add({
      title: b.title,
      kind: b.kind,
      message: b.message,
      offline: b.offline,
      need: byKind[b.kind] ?? template?.[2],
      length: b.end - Math.max(b.start, time),
      source: 'Today',
      place: template?.[3],
      pace: template?.[4],
    })
  }
  for (const [title, kind, need, place, pace, length, message] of suggestions) {
    if (time >= 690 && title === 'Have breakfast') {
      add({
        title: time < 1020 ? 'Have lunch' : 'Have dinner',
        kind,
        need,
        place,
        pace,
        length: 25,
        message: 'Choose something simple you have on hand. Sit down to eat away from your desk.',
        offline: true,
      })
      continue
    }
    add({ title, kind, need, place, pace, length, message, offline: true })
  }
  for (const item of data.library ?? []) {
    const key = optionKey(item.title)
    const template = options.get(key)
    if (template?.source) continue
    options.set(key, {
      ...template,
      title: item.title,
      kind: item.kind,
      message: item.message,
      length: item.length,
      offline: item.offline,
      need: byKind[item.kind] ?? byCategory[item.category],
      source: template ? undefined : 'Library',
    })
  }
  return [...options.values()]
}

export function personalOption(value: string): Option {
  const title = value.trim().replace(/\s+/g, ' ').slice(0, 50).trim()
  const template = familiarChoice(title)
  if (template) {
    const [, kind, need, place, pace, length, message] = template
    return { title, kind, need, place, pace, length, message, offline: true }
  }
  const kind = generalActivities.find(([pattern]) => pattern.test(optionKey(title)))?.[1] ?? 'custom'
  const message =
    kind === 'custom'
      ? 'Gather what you need. Take the smallest step you can do right away.'
      : kind === 'meal'
        ? 'Choose a simple meal and sit down away from screens.'
        : habits[kind][1]
  return {
    kind,
    need: byKind[kind],
    title,
    message,
    length: kind === 'custom' ? 10 : sprintLimit,
    offline: true,
  }
}

export function decisionWindow(data: Data, now: Date) {
  const day = dateKey(now)
  const time = minutes(now)
  const { wake, bed } = hoursFor(data, day)
  if (data.session && data.session.start <= +now && data.session.end > +now)
    return { blocked: 'Finish or end the running timer before starting another activity.' }
  if (time < wake || time >= bed)
    return { blocked: 'It’s your sleep time. Start a timer after ' + clock(wake) + '.' }
  const pin = getDay(data, day).find((b) => b.pinned && b.end > time && !data.done[day]?.includes(b.id))
  if (pin && pin.start <= time)
    return { blocked: pin.title + ' is pinned until ' + clock(pin.end) + '.' }
  const end = Math.min(bed, pin?.start ?? bed)
  const deadline = +atOccurrence(day, end, now)
  const horizon = +now + 60 * 60000
  const cap = pinLimit(data, now, Math.min(horizon, deadline))
  const room = Math.min(end - time, Math.ceil(((cap < horizon ? cap : deadline) - +now) / 60000))
  if (room < 1) return { blocked: 'There’s no time before your next commitment.' }
  return { room, end, boundary: pin && pin.start <= bed ? pin.title : 'Bedtime' }
}

type Answer = { label: string; matches: Option[]; reason: string }
export type Question = { title: string; answers: Answer[]; skip: string }

const reasons = {
  work: 'Keep your attention on one task until the timer ends.',
  movement: 'A little movement can break up a stretch of sitting.',
  meal: 'Take a food break before choosing your next task.',
  rest: 'Give yourself a quiet break without scrolling.',
  social: 'Make room for some company.',
  home: 'You can start without going anywhere.',
  out: 'A change of scene fits what you want right now.',
  calm: 'This is the gentler option.',
  active: 'You have the energy for a little more effort.',
}

function contrast(
  options: Option[],
  field: 'need' | 'place' | 'pace',
  labels: Record<string, string>,
  title: string,
  skip: string,
): Question | undefined {
  const values = new Set(options.map((option) => option[field]))
  if (values.has(undefined) || values.size < 2) return
  const answers = Object.entries(labels)
    .filter(([key]) => options.some((option) => option[field] === key))
    .map(([key, label]) => ({
      label,
      matches: options.filter((option) => option[field] === key),
      reason: reasons[key as keyof typeof reasons],
    }))
  return { title, answers, skip }
}

// Ask only about differences between the remaining options. A pair of
// personal choices can be compared without guessing their meaning from text.
export function nextQuestion(options: Option[], previous?: string): Question | undefined {
  if (options.length < 2) return
  const work = options.every((option) => option.need === 'work')
  const questions = [
    contrast(options, 'need', needs, 'What would help right now?', 'I’m not sure'),
    contrast(
      options,
      'place',
      { home: 'At home', out: work ? 'At a café' : 'Out and about' },
      work ? 'Where would you work better?' : 'Where would you like to be?',
      'Either works',
    ),
    contrast(
      options,
      'pace',
      { calm: 'Keep it easy', active: 'I’m up for more' },
      'How much energy do you want to spend?',
      'Either works',
    ),
  ]
  const question = questions.find((q) => q && q.title !== previous)
  if (question) return question
  return {
    title: previous ? 'Which feels easiest to start?' : 'Would one be harder to do later?',
    answers: options.map((option) => ({
      label: option.title,
      matches: [option],
      reason: previous ? 'This feels easiest to begin.' : 'You said this would be harder to do later.',
    })),
    skip: previous ? 'Pick for me' : 'No rush',
  }
}

export function rankOptions(options: Option[], preferred: Option[], room: number) {
  // A practical fit wins a tie. Preserve the order in which options were
  // chosen when the answers and available time offer no distinction.
  const score = (item: Option) => Number(preferred.includes(item)) * 2 + Number(item.length <= room)
  return [...options].sort((a, b) => score(b) - score(a))
}

export function decisionCue(option: Option, room: number) {
  if (option.length > room) {
    if (option.kind === 'movie') return 'Pick one film for later and decide when to watch it.'
    if (option.place === 'out')
      return 'Pick a time and place that fit later. Use these minutes to get ready.'
  }
  return option.message || 'Take the first small step now.'
}

export function decisionLength(option: Option, room: number) {
  const prepareOnly = option.length > room && (option.place === 'out' || option.kind === 'movie')
  return Math.min(option.length, room, prepareOnly ? 5 : sprintLimit)
}

export function decisionBlock(option: Option, now: Date, room: number): Block {
  const start = minutes(now)
  const length = decisionLength(option, Math.min(room, 1440 - start))
  return {
    id: 'choice-' + uid(),
    kind: option.kind,
    title: option.title,
    offline: option.offline,
    message: decisionCue(option, room),
    start,
    end: start + length,
  }
}
