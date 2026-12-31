import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { applyPlan, getDay, initialData } from '../src/model'
import {
  beginRelease,
  beforeUpdateKey,
  key,
  modernKey,
  history,
  openPlan,
  previousKey,
  protectedKey,
  recoverPlan,
  restore,
  StalePlan,
  writePlan,
} from '../src/storage'

const original = readFileSync(new URL('./fixtures/daymark-v1.json', import.meta.url), 'utf8')
function memory(raw?: string) {
  const values = new Map<string, string>()
  if (raw !== undefined) values.set('daymark-v1', raw)
  return {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => {
      values.set(name, value)
    },
  }
}
test('the release reads the existing address, keeps every custom field and respects intentionally empty dates', () => {
  const storage = memory(original)
  const old = JSON.parse(original)
  const opened = openPlan(storage)
  assert.equal(key, 'daymark-v1')
  assert.equal(opened.migrate, false)
  assert.equal(storage.getItem(key), original)
  const next = writePlan(storage, opened, { ...opened.data, visible: { '2026-12-31': 5000 } })
  const { data } = openPlan(storage)
  for (const field of ['routine', 'prefs', 'dates', 'windows', 'done'] as const)
    assert.deepEqual(data[field], old[field])
  assert.deepEqual(getDay(data, '2027-01-02'), [])
  assert.deepEqual(getDay(data, '2027-01-07'), old.routine[3])
  assert.equal(next.raw, storage.getItem(key))
  assert.equal(storage.getItem(previousKey), null)
})
test('only an empty installation can receive a starter plan, even when two tabs launch together', () => {
  const store = memory()
  const a = openPlan(store),
    b = openPlan(store)
  const saved = writePlan(store, a, a.data)
  assert.throws(() => writePlan(store, b, b.data), StalePlan)
  assert.equal(store.getItem(key), saved.legacy)
  assert.equal(openPlan(store).raw, saved.raw)
  const partial = memory()
  partial.setItem(previousKey, original)
  assert.throws(() => openPlan(partial))
})
test('unsupported and damaged plans never become starter schedules or lose nested fields', () => {
  const future = JSON.parse(original)
  future.routine[3][0].futureReminder = 'important'
  for (const value of [
    '',
    '{',
    JSON.stringify({ ...JSON.parse(original), version: 2 }),
    JSON.stringify(future),
  ]) {
    const store = memory(value)
    assert.throws(() => openPlan(store))
    assert.equal(store.getItem(key), value)
  }
})
test('stale saves, restores and background updates cannot roll back a newer plan', () => {
  const store = memory(original)
  const first = openPlan(store)
  const newer = JSON.stringify({ ...first.data, version: 2 })
  store.setItem(key, newer)
  for (const replace of [false, true])
    assert.throws(() => writePlan(store, first, first.data, replace), StalePlan)
  assert.throws(() => recoverPlan(store, original, first.data), StalePlan)
  assert.equal(store.getItem(key), newer)
  assert.equal(store.getItem(previousKey), null)
})
test('replanning creates a recoverable checkpoint, normal use and releases leave it alone', () => {
  const store = memory(original)
  const start = openPlan(store)
  const plan = applyPlan(start.data, initialData().prefs, '2026-12-31', '2026-12-31', true)
  const after = writePlan(store, start, plan)
  const visible = writePlan(store, after, { ...plan, visible: { '2026-12-31': 12345 }, large: true })
  const copy = store.getItem(previousKey)!
  assert.equal(copy, original)
  writePlan(store, openPlan(store), restore(copy), true)
  assert.deepEqual(openPlan(store).data, start.data)
  assert.equal(store.getItem(previousKey), visible.raw)
})
test('bad edits or failed writes leave the active copy intact', () => {
  const store = memory(original)
  const start = openPlan(store)
  assert.throws(() => writePlan(store, start, { ...start.data, routine: [] }))
  for (const blocked of [previousKey, key]) {
    const limited = {
      ...store,
      setItem(name: string, value: string) {
        if (name === blocked) throw Error('Quota exceeded')
        store.setItem(name, value)
      },
    }
    assert.throws(() => writePlan(limited, start, initialData()))
    assert.equal(store.getItem(key), original)
  }
})
test('confirmed recovery retains an incompatible original byte for byte', () => {
  const broken = '{"version":99,"plan":"preserve me"}'
  const store = memory(broken)
  recoverPlan(store, broken, { ...restore(original), notices: true })
  assert.equal(store.getItem(protectedKey), broken)
  assert.deepEqual(openPlan(store).data, restore(original))
})
test('a release freezes the last local plan once, independently of subsequent edits and reloads', () => {
  const storage = memory(original)
  const base = openPlan(storage)
  beginRelease(storage, base, 'first')
  assert.equal(storage.getItem(beforeUpdateKey), original)
  const edited = writePlan(storage, base, initialData(), false, 'first')
  beginRelease(storage, edited, 'first')
  assert.equal(storage.getItem(beforeUpdateKey), original)
  const updated = writePlan(storage, edited, initialData(), false, 'first')
  assert.equal(storage.getItem(previousKey), edited.raw)
  assert.equal(storage.getItem(beforeUpdateKey), original)
  beginRelease(storage, updated, 'second')
  assert.equal(storage.getItem(beforeUpdateKey), updated.raw)
  assert.throws(() => writePlan(storage, updated, base.data, false, 'first'), StalePlan)
  assert.equal(storage.getItem(key), updated.legacy)
  assert.equal(openPlan(storage).raw, updated.raw)
})

test('a rollback sees a classic plan and a return upgrade keeps pins, newer metrics and older edits', () => {
  const store = memory()
  const data = initialData()
  const block = data.routine[3][0]
  block.pinned = true
  data.sprints = { '2026-12-31': 2 }
  data.outside = { '2026-12-31': 40 }
  data.session = { kind: block.kind, start: 1, end: 2, source: block }
  const saved = writePlan(store, openPlan(store), data)
  const classic = JSON.parse(store.getItem(key)!)
  assert.equal(classic.sprints, undefined)
  assert.equal(classic.outside, undefined)
  assert.equal(classic.session.source, undefined)
  assert.deepEqual(Object.keys(classic.routine[3][0]).sort(), [
    'end',
    'id',
    'kind',
    'message',
    'offline',
    'start',
    'title',
  ])
  assert.deepEqual(restore(store.getItem(modernKey)!), data)
  classic.routine[3][0].title = 'Early walk'
  const removed = classic.routine[3].pop()
  classic.dates['2026-12-31'] = classic.routine[3]
  store.setItem(key, JSON.stringify(classic))
  assert.throws(() => writePlan(store, saved, data), StalePlan)
  const newer = openPlan(store)
  assert.deepEqual(newer.data.routine[3][0], { ...block, title: 'Early walk', edited: true })
  assert.equal(newer.data.dates['2026-12-31'][0].pinned, true)
  assert.ok(!newer.data.routine[3].some((b) => b.id === removed.id))
  assert.deepEqual(newer.data.outside, data.outside)
  assert.deepEqual(newer.data.sprints, data.sprints)
  assert.deepEqual(newer.data.session, data.session)
})
test('a failed second write reverts the classic copy, and a future schema stays intact', () => {
  const store = memory(original)
  const base = writePlan(store, openPlan(store), initialData())
  const limited = {
    ...store,
    setItem(k: string, v: string) {
      if (k === modernKey) throw Error('Storage full')
      store.setItem(k, v)
    },
  }
  assert.throws(() => writePlan(limited, base, initialData()))
  assert.equal(store.getItem(key), base.legacy)
  assert.equal(store.getItem(modernKey), base.modern)
  const future = JSON.stringify({ ...JSON.parse(base.modern!), schema: 3 })
  store.setItem(modernKey, future)
  assert.throws(() => openPlan(store))
  assert.throws(() => writePlan(store, base, base.data), StalePlan)
  assert.equal(store.getItem(modernKey), future)
})
test('version history is bounded and ignores ordinary use and timers', () => {
  const store = memory(original)
  let saved = openPlan(store)
  for (let i = 0; i < 8; i++) {
    const data = initialData()
    data.routine[0][0].title = 'Walk ' + i
    saved = writePlan(store, saved, data)
  }
  writePlan(store, saved, { ...saved.data, large: true })
  assert.deepEqual(
    history(store).map((s) => restore(s.raw).routine[0][0].title),
    ['Walk 6', 'Walk 5', 'Walk 4', 'Walk 3', 'Walk 2'],
  )
})

test('a pin-aware release migrates after taking a full snapshot, before any user edits', () => {
  const data = initialData()
  data.routine[0][0].pinned = true
  const raw = JSON.stringify(data)
  const store = memory(raw)
  const saved = openPlan(store)
  assert.equal(saved.migrate, true)
  beginRelease(store, saved, 'migration')
  writePlan(store, saved, saved.data, false, 'migration')
  assert.equal(store.getItem(beforeUpdateKey), raw)
  assert.equal(JSON.parse(store.getItem(key)!).routine[0][0].pinned, undefined)
  assert.deepEqual(openPlan(store).data, data)
  assert.equal(openPlan(store).migrate, false)
})
