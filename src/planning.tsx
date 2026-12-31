import { useState } from 'react'
import { ArrowRight, Check, ChevronLeft, ChevronRight, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import {
  applyPlan,
  at,
  clock,
  everyDay,
  generate,
  getDay,
  habits,
  isActive,
  longDate,
  makeBlock,
  minutes,
  move,
  place,
  shift,
  shortDate,
  uid,
  weekday,
  weekdays,
  type Block,
  type Data,
  type Kind,
  type Prefs,
  type WindowRule,
} from './model'
import {
  SmartphoneOff,
  ActivityIcon,
  Add,
  BlockList,
  DayPicker,
  Modal,
  MoveControls,
  Times,
  Toggle,
} from './shared'
type Close = { close: () => void }
export function BlockEditor({
  scope,
  block,
  blocks,
  save,
  close,
}: { scope: string; block?: Block; blocks: Block[]; save: (bs: Block[]) => void } & Close) {
  const [b, set] = useState(() => block ?? makeBlock('walk', 1020, 1050))
  const [remove, setRemove] = useState(false)
  const changed = block && JSON.stringify(block) !== JSON.stringify(b)
  const overlap = blocks.filter((x) => x.id !== b.id && b.start < x.end && b.end > x.start)
  const valid = b.start < b.end
  const index = blocks.findIndex((x) => x.id === b.id)
  return (
    <Modal title={(block ? 'Edit' : 'Add') + ' · ' + scope} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid && b.title.trim()) save(place(blocks, { ...b, title: b.title.trim() }))
        }}
      >
        <label>
          Activity
          <select
            value={b.kind}
            onChange={(e) => set({ ...makeBlock(e.target.value as Kind, b.start, b.end), id: b.id })}
          >
            {(Object.keys(habits) as Kind[]).map((k) => (
              <option key={k} value={k}>
                {k === 'custom' ? 'Custom activity' : habits[k][0]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Title
          <input
            required
            maxLength={50}
            value={b.title}
            onChange={(e) => set({ ...b, title: e.target.value })}
          />
        </label>
        <label>
          Banner message
          <textarea
            maxLength={120}
            rows={2}
            value={b.message}
            onChange={(e) => set({ ...b, message: e.target.value })}
          />
        </label>
        <Times
          a="Starts"
          b="Ends"
          {...b}
          change={(start, end) => set({ ...b, start, end: end || 1440 })}
        />
        {!valid ? (
          <p role="alert">End this block later on the same day. Midnight means the end of the day.</p>
        ) : (
          !!overlap.length && (
            <p className="hint">
              This will replace {clock(b.start)}–{clock(b.end)} in{' '}
              {overlap.map((o) => o.title).join(', ')}. Time outside this range stays in place.
            </p>
          )
        )}
        <Toggle
          label="No phone"
          detail="Show a phone-free cue during this block."
          checked={b.offline}
          change={(offline) => set({ ...b, offline })}
        />
        {block && !changed && blocks.length > 1 && (
          <MoveControls
            index={index}
            count={blocks.length}
            change={(i) => save(move(blocks, index, i))}
          />
        )}
        <div className="row modal-actions">
          {block && (
            <button
              type="button"
              className="text-button danger"
              onClick={() => (remove ? save(blocks.filter((x) => x.id !== b.id)) : setRemove(true))}
            >
              <Trash2 size={17} />
              {remove ? 'Confirm delete' : 'Delete'}
            </button>
          )}
          <button className="primary push" disabled={!valid || !b.title.trim()}>
            {block ? 'Save changes' : 'Add to plan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function WindowEditor({
  entry,
  save,
  close,
}: { entry?: WindowRule; save: (w?: WindowRule) => void } & Close) {
  const [w, set] = useState<WindowRule>(
    () =>
      entry ?? {
        id: uid(),
        title: 'Phone break',
        start: 1080,
        end: 1140,
        days: everyDay,
        enabled: true,
      },
  )
  const [remove, setRemove] = useState(false)
  return (
    <Modal title={entry ? 'Edit phone-free window' : 'New phone-free window'} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          save({ ...w, title: w.title.trim() })
        }}
      >
        <label>
          Name
          <input
            value={w.title}
            required
            maxLength={50}
            onChange={(e) => set({ ...w, title: e.target.value })}
          />
        </label>
        <Times {...w} a="Starts" b="Ends" change={(start, end) => set({ ...w, start, end })} />
        {w.end <= w.start && (
          <p className="hint">
            {w.end === w.start ? 'Choose two different times.' : 'This window ends the following day.'}
          </p>
        )}
        <strong>Starts on</strong>
        <DayPicker
          values={w.days}
          select={(i) =>
            set({
              ...w,
              days: w.days.includes(i) ? w.days.filter((d) => d !== i) : [...w.days, i].sort(),
            })
          }
        />
        <Toggle label="Enabled" checked={w.enabled} change={(enabled) => set({ ...w, enabled })} />
        <div className="row">
          {entry && (
            <button
              type="button"
              className="text-button danger"
              onClick={() => (remove ? save() : setRemove(true))}
            >
              {remove ? 'Confirm delete' : 'Delete'}
            </button>
          )}
          <button
            className="primary push"
            disabled={!w.days.length || !w.title.trim() || w.start === w.end}
          >
            Save window
          </button>
        </div>
      </form>
    </Modal>
  )
}

const questions = [
  ['walk', 'Start with a walk?'],
  ['focus', 'Schedule weekday focus sprints?'],
  ['cafe', 'Work at a café in the afternoon?'],
  ['gym', 'Include gym sessions?'],
  ['outside', 'Eat lunch outside?'],
  ['quiet', 'Make time for reflection?'],
] as const
const fun = [
  ['walk', 'Walk'],
  ['read', 'Read'],
  ['movie', 'Movie'],
  ['reflect', 'Reflect'],
  ['free', 'Open time'],
] as const
export function Planner({
  data,
  today,
  apply,
  close,
}: { data: Data; today: string; apply: (d: Data, start: string) => void } & Close) {
  const [p, set] = useState<Prefs>(data.prefs)
  const [step, setStep] = useState(0)
  const [start, setStart] = useState(today)
  const [repeat, setRepeat] = useState(true)
  const [preview, setPreview] = useState(0)
  const days = everyDay.map((i) => shift(start, i))
  function finish() {
    apply(applyPlan(data, p, today, start, repeat), start)
  }
  return (
    <Modal title="Plan my week" close={close}>
      <div className="stack">
        <div className="steps">
          {[0, 1, 2].map((n) => (
            <i key={n} className={n <= step ? 'on' : ''} />
          ))}
        </div>
        {step === 0 ? (
          <>
            <h3>When does your day start and end?</h3>
            <Times
              a="Wake up"
              b="Bedtime"
              start={p.wake}
              end={p.bed}
              change={(wake, bed) => set({ ...p, wake, bed: bed || 1440 })}
            />
            {p.bed - p.wake < 300 && (
              <p role="alert">
                Allow at least five hours between waking and bedtime, with bedtime by midnight.
              </p>
            )}
            {questions.slice(0, 3).map(([key, q]) => (
              <Choice key={key} label={q} value={p[key]} set={(v) => set({ ...p, [key]: v })} />
            ))}
          </>
        ) : step === 1 ? (
          <>
            <h3>What else fits your week?</h3>
            {questions.slice(3).map(([key, q]) => (
              <Choice key={key} label={q} value={p[key]} set={(v) => set({ ...p, [key]: v })} />
            ))}
            <h3>In my free time, I’d like to…</h3>
            <div className="chips">
              {fun.map(([k, label]) => (
                <button
                  key={k}
                  aria-pressed={p.leisure.includes(k)}
                  onClick={() =>
                    set({
                      ...p,
                      leisure: p.leisure.includes(k)
                        ? p.leisure.filter((x) => x !== k)
                        : [...p.leisure, k],
                    })
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <p>Pick one or more. Your choices rotate through the week.</p>
          </>
        ) : (
          <>
            <div className="row">
              <h3>Your next seven days</h3>
              <select
                aria-label="First day"
                className="compact"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              >
                <option value={today}>From today</option>
                <option value={shift(today, 1)}>From tomorrow</option>
              </select>
            </div>
            <DayPickerDays
              day={days[preview]}
              first={start}
              select={(s) => setPreview(days.indexOf(s))}
            />
            <div
              className="sample"
              key={days[preview]}
              tabIndex={0}
              role="region"
              aria-label="Day preview"
            >
              {generate(p, weekday(days[preview])).map((b) => (
                <div key={b.start} className="flex">
                  <span>{clock(b.start)}</span>
                  <ActivityIcon kind={b.kind} />
                  {b.title}
                  {b.offline && <SmartphoneOff size={15} />}
                </div>
              ))}
            </div>
            <Toggle label="Repeat this routine weekly" checked={repeat} change={setRepeat} />
            <p className="hint">
              This replaces blocks and checkmarks for {shortDate(start)} – {shortDate(days[6])}
              {repeat ? ' and updates your repeating routine' : ''}. Your phone-free windows stay the
              same.
            </p>
          </>
        )}
        <div className="row modal-actions">
          {step !== 0 && (
            <button className="text-button" onClick={() => setStep(step - 1)}>
              <ChevronLeft size={18} />
              Back
            </button>
          )}
          <button
            className="primary push"
            disabled={p.bed - p.wake < 300 || (step === 1 && !p.leisure.length)}
            onClick={() => (step === 2 ? finish() : setStep(step + 1))}
          >
            {['Continue', 'Preview week', 'Use this plan'][step]}
            {step === 2 ? <Check size={18} /> : <ArrowRight size={18} />}
          </button>
        </div>
      </div>
    </Modal>
  )
}
function Choice({ label, value, set }: { label: string; value: boolean; set: (b: boolean) => void }) {
  return (
    <div className="row choice" role="group" aria-label={label}>
      {label}
      <div className="seg">
        {[true, false].map((v) => (
          <button key={String(v)} aria-pressed={value === v} onClick={() => set(v)}>
            {v ? 'Yes' : 'No'}
          </button>
        ))}
      </div>
    </div>
  )
}
function DayPickerDays({
  day,
  first,
  select,
  today,
}: {
  day: string
  first: string
  select: (s: string) => void
  today?: string
}) {
  return (
    <div className="day-selector dates">
      {everyDay.map((i) => {
        const d = shift(first, i)
        return (
          <button
            key={d}
            className={today === d ? 'today' : ''}
            title={longDate(d)}
            aria-pressed={day === d}
            onClick={() => select(d)}
          >
            {weekdays[weekday(d)]}
            <b>{at(d).getDate()}</b>
          </button>
        )
      })}
    </div>
  )
}
export function PlanButton({ plan }: { plan: () => void }) {
  return (
    <button className="primary plan-button" onClick={plan}>
      <Sparkles size={18} strokeWidth={1.85} />
      Plan my week
    </button>
  )
}
export type EditTarget = { date?: string; repeat?: number; block?: Block }
export type PlanActions = {
  data: Data
  today: string
  edit: (target: EditTarget) => void
  save: (t: EditTarget, bs: Block[] | null) => void
}
export function Week({
  data,
  today,
  edit,
  save,
  day,
  currentId,
  select,
  plan,
  toggle,
}: {
  day: string
  currentId?: string
  select: (d: string) => void
  plan: () => void
  toggle: (id: string) => void
} & PlanActions) {
  const first = shift(day, -weekday(day))
  const [reset, setReset] = useState<string>()
  return (
    <>
      <div className="page-title row">
        <h1>Week</h1>
        <PlanButton plan={plan} />
      </div>
      <div className="week-grid">
        <section className="panel stack">
          <div className="row">
            <button
              className="icon-btn outline"
              aria-label="Previous week"
              onClick={() => select(shift(day, -7))}
            >
              <ChevronLeft />
            </button>
            <strong>
              {shortDate(first)} – {shortDate(shift(first, 6))}, {at(shift(first, 6)).getFullYear()}
            </strong>
            <button
              className="icon-btn outline"
              aria-label="Next week"
              onClick={() => select(shift(day, 7))}
            >
              <ChevronRight />
            </button>
          </div>
          <DayPickerDays first={first} day={day} select={select} today={today} />
          <p>
            Drag a handle to move a block, or tap one to edit it. Changes here apply to the selected
            date.
          </p>
          <div className="row">
            <button className="text-button" onClick={() => select(today)}>
              Go to today
            </button>
            {data.dates[day] && (
              <button
                className="text-button"
                onClick={() =>
                  reset === day ? (save({ date: day }, null), setReset(undefined)) : setReset(day)
                }
              >
                <RotateCcw size={15} />
                {reset === day ? 'Confirm reset' : 'Use routine'}
              </button>
            )}
          </div>
        </section>
        <section>
          <div className="row section-heading">
            <h2>{longDate(day)}</h2>
            <Add action={() => edit({ date: day })} />
          </div>
          <BlockList
            blocks={getDay(data, day)}
            currentId={day === today ? currentId : undefined}
            edit={(block) => edit({ date: day, block })}
            reorder={(bs) => save({ date: day }, bs)}
            toggle={toggle}
            done={data.done[day]}
          />
        </section>
      </div>
    </>
  )
}
export function Routines({
  data,
  today,
  edit,
  save,
  rule,
  change,
  now,
}: { rule: (w?: WindowRule) => void; change: (w: WindowRule) => void; now: Date } & PlanActions) {
  const [day, setDay] = useState(weekday(today))
  return (
    <>
      <div className="page-title row">
        <h1>Routines</h1>
      </div>
      <div className="week-grid">
        <section className="panel stack">
          <div className="row">
            <h2>Phone-free windows</h2>
            <Add label="Add" action={() => rule()} />
          </div>
          <p>
            Keep “No phone” on your banner across activities. Each block can also have its own reminder.
          </p>
          {data.windows.map((w) => (
            <div className="rule row" key={w.id}>
              <button className="rule-details" onClick={() => rule(w)}>
                <span>
                  {w.title} {isActive(w, today, minutes(now)) && <small className="now-tag">Now</small>}
                </span>
                <small>
                  {clock(w.start)} – {clock(w.end)} ·{' '}
                  {w.days.length === 7 ? 'Daily' : w.days.map((i) => weekdays[i]).join(', ')}
                </small>
              </button>
              <input
                type="checkbox"
                role="switch"
                aria-label={'Enable ' + w.title}
                checked={w.enabled}
                onChange={(e) => change({ ...w, enabled: e.target.checked })}
              />
            </div>
          ))}
        </section>
        <section>
          <div className="row section-heading">
            <h2>Weekly routine</h2>
            <Add action={() => edit({ repeat: day })} />
          </div>
          <DayPicker values={[day]} select={setDay} />
          <p className="explain">
            Repeats every{' '}
            {at(shift(today, day - weekday(today))).toLocaleDateString('en-US', { weekday: 'long' })}.
            Dates customized in Week keep their own plan.
          </p>
          <BlockList
            blocks={data.routine[day]}
            edit={(block) => edit({ repeat: day, block })}
            reorder={(bs) => save({ repeat: day }, bs)}
          />
        </section>
      </div>
    </>
  )
}
