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
  return {
    storage,
    async run(date: Date, mode: 'widget' | 'inline' | 'share' | 'app', choices: number[] = []) {
      const labels: string[] = []
      const prompts: string[] = []
      let widget: any
      const config = {
        runsInWidget: mode === 'widget' || mode === 'inline',
        widgetFamily: mode === 'inline' ? 'accessoryInline' : 'accessoryRectangular',
        runsInActionExtension: mode === 'share',
      }
      class MockWidget {
        setPadding() {}
        addSpacer() {}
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
      return { labels, prompts, widget, ...api }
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
