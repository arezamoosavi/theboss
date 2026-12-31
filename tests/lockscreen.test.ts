import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { widgetLabel, widgetPlan } from '../src/lockscreen/schedule'
import { at, current, getDay, initialData, makeBlock, shift, startTimer } from '../src/model'
import { rescueDay } from '../src/rescue'
import { restore } from '../src/storage'

const code = readFileSync('src/lockscreen/Daymark.js', 'utf8')
const fixture = () => restore(readFileSync('tests/fixtures/daymark-v1.json', 'utf8'))
const day = '2026-12-31'
const path = 'library/daymark-widget-1.json'

// Exercise the exact program copied into Scriptable. Stub the iPhone host, not
// its schedule resolver, formatting, file handling, validation or menu logic.
function phone() {
  const storage = new Map<string, string>()
  const pending = new Map<string, { title: string; body: string; at: number }>()
  const permissions = { allowed: true }
  return {
    storage,
    pending,
    permissions,
    async run(date: Date, mode: 'widget' | 'inline' | 'share' | 'app', choices: number[] = []) {
      const labels: string[] = []
      const prompts: string[] = []
      const countdowns: number[] = []
      let widget: any
      const config = {
        runsInWidget: mode === 'widget' || mode === 'inline',
        widgetFamily: mode === 'inline' ? 'accessoryInline' : 'accessoryRectangular',
        runsInActionExtension: mode === 'share',
      }
      class MockWidget {
        setPadding() {}
        addSpacer() {}
        addDate(date: Date) {
          return { applyTimerStyle: () => countdowns.push(+date) }
        }
        addText(value: string) {
          labels.push(value)
          return {}
        }
        async presentAccessoryRectangular() {
          widget = this
        }
      }
      const host = {
        config,
        args: { fileURLs: mode === 'share' ? ['file:///import%20file.txt'] : [] },
        Date: class extends Date {
          constructor(arg?: number) {
            super(arg ?? +date)
          }
        },
        FileManager: {
          local: () => ({
            joinPath: (a: string, b: string) => a + '/' + b,
            libraryDirectory: () => 'library',
            fileExists: (p: string) => storage.has(p),
            readString: (p: string) => storage.get(p),
            writeString: (p: string, content: string) => storage.set(p, content),
            remove: (p: string) => storage.delete(p),
          }),
        },
        DocumentPicker: { openFile: async () => '/import file.txt' },
        Script: {
          complete() {},
          setWidget: (w: unknown) => {
            widget = w
          },
        },
        ListWidget: MockWidget,
        Notification: class {
          identifier = ''
          title = ''
          body = ''
          at = 0
          setTriggerDate(date: Date) {
            this.at = +date
          }
          async schedule() {
            if (!permissions.allowed) throw Error()
            pending.set(this.identifier, { at: this.at, title: this.title, body: this.body })
          }
          static async allPending() {
            return [...pending.keys()].map((identifier) => ({ identifier }))
          }
          static async removePending(ids: string[]) {
            for (const id of ids) pending.delete(id)
          }
        },
        Font: new Proxy({}, { get: () => () => null }),
        Alert: class {
          title = ''
          addAction() {}
          addCancelAction() {}
          async presentAlert() {
            prompts.push(this.title)
            return choices.shift() ?? -1
          }
        },
      }
      const api = await runInNewContext('(async()=>{' + code + '\nreturn {stateAt,readPlan}})()', host)
      return { labels, prompts, widget, countdowns, ...api }
    },
  }
}

test('the widget handoff omits private history, checkmarks, IDs, windows and cues by default', () => {
  const data = fixture()
  data.usage[day] = { total: 111, apps: [{ name: 'Private app', minutes: 100 }] }
  data.outside = { [day]: 42 }
  data.dates[shift(day, 8)] = [makeBlock('custom', 540, 600, 'Future appointment')]
  const plan = widgetPlan(data, at(day, 687))
  const text = JSON.stringify(plan)
  assert.ok(text.includes('Write chapter four'))
  for (const field of [
    'Open the draft',
    'custom-focus',
    'Private app',
    'Quiet mornings',
    'Future appointment',
    '"usage"',
    '"outside"',
    '"done"',
    '"session"',
    '"prefs"',
    '"sound"',
    '"cue"',
  ])
    assert.ok(!text.includes(field), field)
  assert.equal(plan.week.length, 7)
  assert.ok(JSON.stringify(widgetPlan(data, at(day, 687), true)).includes('Open the draft'))
})

test('Scriptable imports a local plan and handles short sessions, end times, the next day and next week', async () => {
  const device = phone()
  const data = fixture()
  const now = at(day, 687)
  const block = current(data, now).activeBlock
  data.session = startTimer('focus', 3, now, block)
  device.storage.set('/import file.txt', JSON.stringify(widgetPlan(data, now, true)))
  const incoming = await device.run(now, 'share', [0])
  assert.deepEqual(incoming.prompts, ['Update Lock Screen?'])
  const active = await device.run(now, 'widget')
  assert.deepEqual(active.labels, ['Write chapter four', 'No phone · Until 11:30', 'Open the draft'])
  assert.equal(+active.widget.refreshAfterDate, +at(day, 690))
  assert.equal((await device.run(at(day, 690), 'widget')).labels[0], 'Free time')
  assert.equal((await device.run(at(shift(day, 1), 717), 'widget')).labels[0], 'New Year swim')
  assert.equal((await device.run(at(shift(day, 7), 475), 'widget')).labels[0], 'Walk to the canal')
  assert.deepEqual((await device.run(now, 'inline')).labels, ['Write chapter four · No phone · 11:30'])
})

test('the widget and the app agree through a week of resets, checkmarks, phone rules and sleep', async () => {
  const now = at(day, 870)
  const data = rescueDay(initialData(), now).data
  const later = shift(day, 1)
  data.done[later] = [getDay(data, later)[0].id]
  data.windows.push({ id: 'extra', title: 'Private', enabled: true, start: 955, end: 974, days: [4] })
  data.dates[shift(day, 2)] = []
  const { readPlan, stateAt } = await phone().run(now, 'widget')
  const plan = readPlan(JSON.stringify(widgetPlan(data, now, true)))
  for (let i = 0; i < 8; i++) {
    for (let m = 0; m < 1440; m += 3) {
      const time = at(shift(day, i), m)
      const { active, refresh } = stateAt(plan, time)
      const expected = widgetLabel(current(data, time), true)
      assert.equal(active.title, expected.title, time.toString())
      assert.equal(active.phone, expected.phone, time.toString())
      assert.equal(active.cue, expected.cue, time.toString())
      assert.equal(active.until, expected.until, time.toString())
      assert.ok(refresh > time)
    }
  }
})

test('midnight and phone-window transitions inside a timer request new widget states', async () => {
  const now = at(day, 1430)
  const data = initialData()
  data.windows = [{ id: 'one', title: 'Quiet', enabled: true, start: 1435, end: 5, days: [3] }]
  data.session = startTimer('work', 25, now)
  const { stateAt } = await phone().run(now, 'widget')
  const plan = widgetPlan(data, now)
  for (const [minute, phone, next] of [
    [1430, false, 1435],
    [1435, true, 1440],
    [1440, true, 1445],
    [1445, false, 1455],
  ] as const) {
    const state = stateAt(plan, at(day, minute))
    assert.equal(state.active.phone, phone)
    assert.equal(+state.refresh, +at(day, next))
  }
  assert.equal(stateAt(plan, at(day, 1455)).active.title, 'Time for bed')
})

test('an invalid or cancelled file never replaces a good plan, and local removal works', async () => {
  const now = at(day, 687)
  const device = phone()
  const valid = JSON.stringify(widgetPlan(fixture(), now))
  device.storage.set('/import file.txt', valid)
  const opened = await device.run(now, 'app', [0, 0])
  assert.ok(opened.widget)
  assert.equal(device.storage.get(path), valid)
  for (const bad of ['{', '{}', JSON.stringify(fixture()), valid.replace('"at":0', '"at":-1')]) {
    device.storage.set('/import file.txt', bad)
    const result = await device.run(now, 'share', [0])
    assert.match(result.prompts[0], /Couldn’t open/)
    assert.equal(device.storage.get(path), valid)
  }
  device.storage.set('/import file.txt', JSON.stringify(widgetPlan(initialData(), at(day, 600))))
  const cancelled = await device.run(now, 'share', [-1])
  assert.match(cancelled.prompts[0], /older/)
  assert.equal(device.storage.get(path), valid)
  await device.run(now, 'app', [2, 0])
  assert.equal(device.storage.has(path), false)
  assert.equal((await device.run(now, 'widget')).labels[0], 'Daymark')
})

test('separate phone and activity deadlines stay accurate across adjoining windows', async () => {
  const data = initialData()
  data.dates[day] = [makeBlock('work', 900, 1020, 'Call clients')]
  data.windows = [
    { id: 'one', title: 'Quiet', enabled: true, start: 930, end: 939, days: [3] },
    { id: 'two', title: 'Quiet', enabled: true, start: 939, end: 945, days: [3] },
  ]
  const device = phone()
  const now = at(day, 935)
  const json = JSON.stringify(widgetPlan(data, now, true))
  device.storage.set(path, json)
  const result = await device.run(now, 'widget')
  assert.deepEqual(result.labels, ['Call clients', 'Until 17:00', 'No phone until 15:45'])
  assert.equal(+result.widget.refreshAfterDate, +at(day, 945))
  assert.equal((await device.run(at(day, 945), 'widget')).labels[1], 'Until 17:00')
  assert.throws(() => result.readPlan(json.replace('"phoneUntil":"15:45"', '"phoneUntil":"25:45"')))
})

test('alerts are opt-in, deduplicated and omit completed tasks, private window names and cues', () => {
  const data = initialData()
  const now = at(day, 660)
  const call = makeBlock('work', 690, 780, 'Make the call', 'A private cue')
  const done = makeBlock('walk', 800, 840)
  data.dates[day] = [makeBlock('work', 600, 660), call, done]
  data.done[day] = [done.id]
  data.windows = [
    { id: 'one', title: 'Private window', enabled: true, start: 690, end: 710, days: [3] },
    { id: 'two', title: 'Private window', enabled: true, start: 710, end: 720, days: [3] },
    { id: 'three', title: 'Private window', enabled: true, start: 820, end: 850, days: [3] },
    { id: 'off', title: 'Disabled', enabled: false, start: 880, end: 900, days: [3] },
  ]
  const plan = (alerts: 'off' | 'both' | 'tasks' | 'windows') =>
    widgetPlan(data, now, false, { alerts, countdown: false })
  assert.equal(plan('off').alerts, undefined)
  const first = {
    at: +at(day, 690),
    end: +at(day, 780),
    title: 'Make the call',
    phoneEnd: +at(day, 720),
  }
  const second = {
    at: +at(day, 820),
    end: +at(day, 850),
    title: 'Phone-free time',
    phoneEnd: +at(day, 850),
  }
  assert.deepEqual(
    plan('both').alerts!.filter((a) => a.at < +at(day, 1440)),
    [first, second],
  )
  assert.deepEqual(
    plan('tasks').alerts!.filter((a) => a.at < +at(day, 1440)),
    [first],
  )
  assert.deepEqual(plan('windows').alerts, [
    { ...first, title: 'Phone-free time', end: first.phoneEnd },
    second,
  ])
  assert.doesNotMatch(JSON.stringify(plan('both').alerts), /Private window|private cue/i)
})

test('Scriptable replaces only its local alerts, preserves unrelated notifications, and supports cancellation', async () => {
  const device = phone()
  const now = at(day, 660)
  const data = initialData()
  data.windows = [{ id: 'one', title: 'Private', enabled: true, start: 700, end: 730, days: [3] }]
  const setFile = (alerts: 'windows' | 'off' = 'windows') => {
    const plan = widgetPlan(data, now, false, { alerts, countdown: true })
    device.storage.set('/import file.txt', JSON.stringify(plan))
  }
  device.pending.set('other', { at: +at(day, 700), title: 'Unrelated', body: '' })
  setFile()
  await device.run(now, 'share', [-1])
  assert.equal(device.pending.size, 1)
  await device.run(now, 'share', [0])
  assert.deepEqual([...device.pending.values()][1], {
    at: +at(day, 700),
    title: 'Phone-free time',
    body: 'Phone-free until 12:10.',
  })
  await device.run(now, 'share', [0])
  assert.equal(device.pending.size, 2)
  data.windows[0].start = 715
  setFile()
  await device.run(now, 'share', [0])
  assert.deepEqual(
    [...device.pending.values()].map((a) => a.at),
    [+at(day, 700), +at(day, 715)],
  )
  await device.run(now, 'app', [3])
  assert.deepEqual([...device.pending.keys()], ['other'])
  assert.ok(device.storage.has(path))
  await device.run(now, 'share', [0])
  setFile('off')
  await device.run(now, 'share', [0])
  assert.deepEqual([...device.pending.keys()], ['other'])
  setFile()
  await device.run(now, 'share', [0])
  await device.run(now, 'app', [2, 0])
  assert.deepEqual([...device.pending.keys()], ['other'])
  assert.ok(!device.storage.has(path))
})

test('Scriptable handles limited slots, late imports, invalid input and a failed permission request', async () => {
  const device = phone()
  const now = at(day, 400)
  const later = at(day, 660)
  const plan = widgetPlan(initialData(), now, false, { alerts: 'both', countdown: true })
  const items = plan.alerts!
  assert.ok(items.length > 60)
  device.storage.set('/import file.txt', JSON.stringify(plan))
  device.pending.set('other', { at: +at(day, 720), title: 'Other', body: '' })
  device.permissions.allowed = false
  const result = await device.run(later, 'share', [0])
  assert.equal(result.prompts[1], 'Check Daymark alerts')
  assert.equal(device.pending.size, 1)
  device.permissions.allowed = true
  await device.run(later, 'app', [4])
  assert.equal(device.pending.size, 60)
  assert.deepEqual(
    [...device.pending.values()].slice(1).map((a) => a.at),
    items
      .filter((a) => a.at > +later)
      .slice(0, 59)
      .map((a) => a.at),
  )
  for (const bad of [
    [items[1], items[0]],
    [{ ...items[0], end: now.getTime() }],
    [{ ...items[0], title: 3 }],
  ]) {
    device.storage.set('/import file.txt', JSON.stringify({ ...plan, alerts: bad }))
    const cancelled = await device.run(later, 'share', [0])
    assert.match(cancelled.prompts[0], /Couldn’t open/)
    assert.equal(device.pending.size, 60)
  }
})

test('the countdown uses the real phone deadline through midnight and for sub-minute timer starts', async () => {
  const device = phone()
  const data = initialData()
  const time = at(day, 1270)
  const plan = widgetPlan(data, time, false, { alerts: 'windows', countdown: true })
  device.storage.set(path, JSON.stringify(plan))
  const expected = +at(shift(day, 1), 510)
  assert.deepEqual((await device.run(time, 'widget')).countdowns, [expected])
  assert.deepEqual((await device.run(at(day, 1470), 'widget')).countdowns, [expected])
  const now = new Date(+at(day, 670) + 37000)
  data.session = startTimer('walk', 5, now)
  const live = current(data, now)
  assert.equal(live.phoneEnd, undefined)
  device.storage.set(
    path,
    JSON.stringify(widgetPlan(data, now, false, { alerts: 'off', countdown: true })),
  )
  assert.deepEqual((await device.run(now, 'widget')).countdowns, [+now + 300000])
  const focus = current({ ...data, session: null }, now).activeBlock!
  data.session = startTimer('focus', 5, now, focus)
  assert.equal(+current(data, now).phoneEnd!, +at(day, focus.end))
})

test('alerts resolve a spring gap once, and merge overnight starts across the local clock change', () => {
  const data = initialData()
  const sunday = '2026-03-29'
  const saturday = shift(sunday, -1)
  const now = at(saturday, 1200)
  data.dates[saturday] = []
  data.windows = [
    { id: 'late', title: 'Late', enabled: true, start: 1300, end: 90, days: [5] },
    { id: 'early', title: 'Early', enabled: true, start: 90, end: 190, days: [6] },
  ]
  data.dates[sunday] = [makeBlock('custom', 145, 175, 'Skipped'), makeBlock('work', 175, 220, 'Wake')]
  const plan = widgetPlan(data, now, false, { alerts: 'both', countdown: true })
  const morning = plan.alerts!.filter((a) => a.at >= +at(saturday, 1300) && a.at < +at(sunday, 300))
  assert.equal(morning[0].end, +at(sunday, 190))
  if (at(sunday, 0).getTimezoneOffset() !== at(sunday, 240).getTimezoneOffset()) {
    assert.equal(morning.length, 2)
    assert.equal(morning[1].at, +at(sunday, 180))
    assert.equal(morning[1].title, 'Wake')
  }
})
