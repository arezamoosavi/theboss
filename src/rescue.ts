import {
  current,
  dateKey,
  getDay,
  hoursFor,
  makeBlock,
  minutes,
  planEdits,
  sprintLimit,
  weekday,
  type Block,
  type Data,
} from './model'

function fixed(block: Block, done: string[]) {
  return (
    block.pinned ||
    done.includes(block.id) ||
    block.slot === 900 ||
    block.title === 'Wind down' ||
    ['custom', 'gym', 'meal', 'bed'].includes(block.kind)
  )
}

// Repack only the current flexible stretch. Never cross a protected time,
// borrow from sleep, discard a task, or turn a past task into new debt.
export function rescueDay(data: Data, now: Date): { data: Data; message: string } {
  const day = dateKey(now)
  const start = minutes(now)
  const { wake, bed } = hoursFor(data, day)
  const blocks = getDay(data, day)
  const done = data.done[day] ?? []
  const stop = (message: string) => ({ data, message })
  if (current(data, now).session) return stop('Finish your timer first. Your plan can wait.')
  if (start < wake || start >= bed) return stop('Time to rest. Leave today as it is.')
  const anchor = blocks.find((b) => b.end > start && fixed(b, done))
  const end = Math.min(bed, anchor?.start ?? bed)
  if (end <= start) return stop('This time is protected. Take one slow breath and stay with your plan.')
  const flexible = blocks.filter((b) => b.end > start && b.start < end)
  if (end - start < 5 || flexible.some((b) => b.end > end))
    return stop('A short pause is enough. Put the phone down and look up.')
  const late = start >= 1200
  // Legacy plans don't mark edited blocks. Compare them with the user's
  // original routine before shortening a walk or suggesting a focus task.
  const edits = blocks.some((b) => b.edited === undefined)
    ? planEdits(data, weekday(day), data.dates[day] ? day : undefined)
    : []
  const isDefault = (b: Block) => !(b.edited ?? edits.includes(b))
  const first = flexible[0]
  const reuse =
    first && first.start <= start && first.kind === (late ? 'break' : 'walk') && isDefault(first)
  const queue = flexible
    .filter((b) => !reuse || b !== first)
    .map((b) => ({
      block: b,
      length: b.end - Math.max(start, b.start),
    }))
  // Preserve every remaining activity, trimming free time and breaks first.
  const length = Math.min(10, end - start - queue.length)
  if (length < 5) return stop('Keep your next commitment. Take three slow breaths.')
  const reset = late
    ? makeBlock(
        'break',
        start,
        start + length,
        'A quiet pause',
        'Put the phone down. Lower the lights and breathe slowly.',
      )
    : makeBlock(
        'walk',
        start,
        start + length,
        'Step outside',
        'Put your phone down. Walk for ' + length + ' minutes. Look up at the trees.',
      )
  reset.edited = false
  if (reuse) reset.id = first.id
  let trim = reset.end + queue.reduce((sum, q) => sum + q.length, 0) - end
  for (const q of [...queue].sort((a, b) => priority(a.block) - priority(b.block))) {
    if (trim <= 0) break
    const cut = Math.min(trim, q.length - 1)
    q.length -= cut
    trim -= cut
  }
  const task = queue.findIndex((q) => ['work', 'focus', 'cafe'].includes(q.block.kind))
  if (!late && task >= 0) {
    const [next] = queue.splice(task, 1)
    // Give a long, generic work block a small first step. Named tasks
    // retain their own instruction and use the bounded banner timer.
    if (next.block.kind === 'work' && isDefault(next.block) && next.length > sprintLimit + 5) {
      next.length -= sprintLimit
      const focus = makeBlock(
        'focus',
        reset.end,
        reset.end + sprintLimit,
        'One focused task',
        'Pick one small task. Open only what you need.',
      )
      queue.unshift({ block: { ...focus, edited: false }, length: sprintLimit }, next)
    } else {
      next.block = { ...next.block, kind: 'focus', offline: true }
      queue.unshift(next)
    }
  }
  let cursor = reset.end
  const shifted = queue.map(({ block, length }) => {
    const from = cursor
    cursor += length
    return { ...block, start: from, end: cursor }
  })
  const plan = [
    ...blocks.filter((b) => b.end <= start),
    reset,
    ...shifted,
    ...blocks.filter((b) => b.start >= end),
  ]
  return {
    data: {
      ...data,
      dates: { ...data.dates, [day]: plan },
      rescue: { day, original: blocks, fromRoutine: !data.dates[day] },
    },
    message: reset.message,
  }
}
function priority(b: Block) {
  return ['free', 'walk', 'break', 'movie'].includes(b.kind) ? 0 : b.edited ? 2 : 1
}
export function undoRescue(data: Data, day: string) {
  if (!data.rescue || !canUndoRescue(data, day)) return data
  const dates = { ...data.dates }
  if (
    data.rescue.fromRoutine &&
    JSON.stringify(data.rescue.original) === JSON.stringify(data.routine[weekday(day)])
  )
    delete dates[day]
  else dates[day] = data.rescue.original
  return { ...data, dates, rescue: undefined }
}
export function canUndoRescue(data: Data, day: string) {
  if (day !== data.rescue?.day) return false
  const original = data.rescue.original
  return !getDay(data, day).some(
    (b) =>
      data.done[day]?.includes(b.id) &&
      !original.some(
        (o) =>
          o.id === b.id &&
          o.start === b.start &&
          o.end === b.end &&
          o.kind === b.kind &&
          o.title === b.title,
      ),
  )
}
