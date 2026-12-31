import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { applyPlan, getDay, initialData } from '../src/model'
import {
  beginRelease,
  beforeUpdateKey,
  key,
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
  assert.equal(store.getItem(key), saved.raw)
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
  assert.equal(storage.getItem(key), updated.raw)
})
