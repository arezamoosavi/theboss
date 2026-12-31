import { useMemo, useState } from 'react'
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Leaf,
  Pin,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react'
import {
  applyPlan,
  at,
  clock,
  everyDay,
  planEdits,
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
  SelectTasksButton,
  Times,
  Toggle,
} from './shared'
import { LibraryButton } from './library'
import { IdeaEditor, type LibraryEdits } from './idea-editor'
import { nextMonthly, type TaskDay } from './recurrence'
import { WeekPreferences, gymConflicts } from './preferences'
type Close = { close: () => void }
export function BlockEditor({
  scope,
  items,
  store,
  onDelete,
  library,
  block,
  blocks,
  save,
  close,
}: {
  scope: string
  onDelete: () => void
  library: () => void
  block?: Block
  blocks: Block[]
  save: (bs: Block[]) => void
} & Close &
  LibraryEdits) {
  const [b, set] = useState(() => block ?? makeBlock('walk', 1020, 1050))
  const [copy, setCopy] = useState(false)
  const [notice, notify] = useState('')
  if (copy)
    return (
      <IdeaEditor
        {...{ items, store, close }}
        source={b}
        back={() => setCopy(false)}
        finish={(message, ok) => {
          setCopy(false)
          notify(ok ? message : 'Change is temporary. Back up in Settings before reloading.')
        }}
      />
    )
  const changed = block && JSON.stringify(block) !== JSON.stringify(b)
  const overlap = blocks.filter((x) => x.id !== b.id && b.start < x.end && b.end > x.start)
  const conflict = overlap.find((x) => x.pinned)
  const valid = b.start < b.end && !conflict
  const index = blocks.findIndex((x) => x.id === b.id)
  return (
    <Modal title={(block ? 'Edit' : 'Add') + ' · ' + scope} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid && b.title.trim()) save(place(blocks, { ...b, edited: true, title: b.title.trim() }))
        }}
      >
        {!block && (
          <div className="library-link">
            <LibraryButton open={library} />
          </div>
        )}
        <label>
          Activity
          <select
            value={b.kind}
            onChange={(e) =>
              set({
                ...makeBlock(e.target.value as Kind, b.start, b.end),
                id: b.id,
                pinned: b.pinned,
                slot: b.slot,
              })
            }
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
        {conflict ? (
          <p role="alert">
            {conflict.title} is pinned at {clock(conflict.start)}–{clock(conflict.end)}. Choose another
            time or unpin it first.
          </p>
        ) : !valid ? (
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
        <Toggle
          label="Pin this time"
          detail="Keep this block when planning a week or rescuing a day."
          checked={!!b.pinned}
          change={(pinned) => set({ ...b, pinned })}
        />
        {notice ? (
          <p className="library-notice" role="status">
            {notice}
          </p>
        ) : (
          <button type="button" className="text-button" onClick={() => setCopy(true)}>
            <BookmarkPlus size={17} /> Save a copy to library
          </button>
        )}
        {block && !changed && !block.pinned && blocks.length > 1 && (
          <MoveControls index={index} blocks={blocks} change={(i) => save(move(blocks, index, i))} />
        )}
        <div className="row modal-actions">
          {block && (
            <button type="button" className="text-button danger" onClick={onDelete}>
              <Trash2 size={17} />
              Delete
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
  const [keep, setKeep] = useState(true)
  const draft = useMemo(
    () => (step === 2 ? applyPlan(data, p, today, start, repeat, keep) : null),
    [data, p, today, start, repeat, keep, step],
  )
  const changes = useMemo(() => {
    if (!draft) return []
    return everyDay.flatMap((offset) => {
      const day = shift(start, offset)
      const index = weekday(day)
      const edits = [...planEdits(data, index), ...planEdits(data, index, day)]
      return [
        ...new Set(
          edits
            .filter((b) => !b.pinned && !data.done[day]?.includes(b.id))
            .map(
              (b) =>
                weekdays[index] +
                ' · ' +
                clock(b.start) +
                ' ' +
                b.title +
                ' · ' +
                (getDay(draft, day).some(
                  (x) =>
                    x.id === b.id &&
                    x.start === b.start &&
                    x.end === b.end &&
                    x.title === b.title &&
                    x.message === b.message &&
                    x.offline === b.offline,
                )
                  ? 'kept'
                  : 'changes'),
            ),
        ),
      ]
    })
  }, [draft, data, start])
  function finish() {
    if (draft) apply(draft, start)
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
            <WeekPreferences p={p} set={set} />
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
              {draft &&
                getDay(draft, days[preview]).map((b) => (
                  <div key={b.start} className="flex">
                    <span>{clock(b.start)}</span>
                    <ActivityIcon kind={b.kind} title={b.title} />
                    {b.title}
                    {b.pinned && <Pin size={15} role="img" aria-label="Pinned" />}
                    {data.done[days[preview]]?.includes(b.id) && (
                      <Check size={15} role="img" aria-label="Completed" />
                    )}
                    {b.offline && <SmartphoneOff size={15} />}
                  </div>
                ))}
            </div>
            {draft &&
              p.gym &&
              p.week?.gym &&
              p.week.gym.days.some((i) => {
                const date = days.find((day) => weekday(day) === i)!
                const gym = p.week!.gym!
                return !getDay(draft, date).some(
                  (b) =>
                    b.kind === 'gym' &&
                    b.start === (gym.times[i] ?? gym.time) &&
                    b.end - b.start === gym.length,
                )
              }) && (
                <p className="hint">
                  A kept activity affects a gym session. Check the preview or adjust the time.
                </p>
              )}
            <Toggle label="Repeat this routine weekly" checked={repeat} change={setRepeat} />
            {(!!changes.length || !!Object.keys(data.omissions ?? {}).length) && (
              <>
                <Toggle label="Keep my edits" checked={keep} change={setKeep} />
                {!!Object.keys(data.omissions ?? {}).length && (
                  <p>Deleted defaults stay out of the plan while this is on.</p>
                )}
                {!!changes.length && (
                  <details className="plan-edits">
                    <summary>Review edited blocks ({changes.length})</summary>
                    {changes.map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </details>
                )}
              </>
            )}
            <p className="hint">
              {shortDate(start)} – {shortDate(days[6])}
              {repeat ? ' and your weekly routine' : ' only'}. Pins, completed blocks and phone-free
              windows stay. Date-specific pins and completions take priority.
            </p>
          </>
        )}
        <div className="row modal-actions">
          {step !== 0 && (
            <button
              className="text-button"
              onClick={(e) => {
                setStep(step - 1)
                e.currentTarget.closest('dialog')?.scrollTo(0, 0)
              }}
            >
              <ChevronLeft size={18} />
              Back
            </button>
          )}
          <button
            className="primary push"
            disabled={
              p.bed - p.wake < 300 || (step === 1 && (!p.leisure.length || gymConflicts(p).length > 0))
            }
            onClick={(e) => {
              if (step === 2) finish()
              else {
                setStep(step + 1)
                e.currentTarget.closest('dialog')?.scrollTo(0, 0)
              }
            }}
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
  selectTasks: (day: TaskDay) => void
  edit: (target: EditTarget) => void
  library: (target: EditTarget) => void
  save: (t: EditTarget, bs: Block[] | null) => void
}
export function Week({
  data,
  today,
  edit,
  save,
  library,
  selectTasks,
  day,
  easy,
  currentId,
  select,
  plan,
  toggle,
}: {
  day: string
  easy?: Data
  currentId?: string
  select: (d: string) => void
  plan: () => void
  toggle: (id: string) => void
} & PlanActions) {
  const first = shift(day, -weekday(day))
  const [reset, setReset] = useState<string>()
  const [full, showFull] = useState(false)
  const light = day === today && easy && !full ? easy : undefined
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
          {day === today && easy && (
            <div className="easy-strip">
              <span className="flex">
                <Leaf size={17} /> Easy mode
              </span>
              <button className="text-button" onClick={() => showFull(!full)}>
                {full ? 'Show essentials' : 'Edit full day'}
              </button>
            </div>
          )}
          {!light && (
            <>
              <LibraryButton open={() => library({ date: day })} />
              <details className="compact-help">
                <summary>Editing this date only</summary>
                <p>Drag to move a block. Tap to edit or pin it. Use Routines to change every week.</p>
              </details>
            </>
          )}
          <div className="row">
            <button className="text-button" onClick={() => select(today)}>
              Go to today
            </button>
            {!light && (data.dates[day] || data.monthly?.some((rule) => rule.except?.includes(day))) && (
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
          <div className="row section-heading task-heading">
            <h2>{longDate(day)}</h2>
            {!light && (
              <div className="flex">
                <SelectTasksButton open={() => selectTasks(day)} />
                <Add action={() => edit({ date: day })} />
              </div>
            )}
          </div>
          <BlockList
            blocks={getDay(light ?? data, day)}
            currentId={day === today ? currentId : undefined}
            edit={(block) => edit({ date: day, block })}
            reorder={light ? undefined : (bs) => save({ date: day }, bs)}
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
  library,
  selectTasks,
  clear,
  endMonthly,
  change,
  now,
}: {
  clear: () => void
  endMonthly: (target: EditTarget) => void
  rule: (w?: WindowRule) => void
  change: (w: WindowRule) => void
  now: Date
} & PlanActions) {
  const [day, setDay] = useState(weekday(today))
  return (
    <>
      <div className="page-title row">
        <h1>Routines</h1>
        <LibraryButton open={() => library({ repeat: day })} />
      </div>
      <div className="week-grid">
        <section className="panel stack windows-panel">
          <div className="row">
            <h2>Phone-free windows</h2>
            <Add label="Add" action={() => rule()} />
          </div>
          <p>These times keep “No phone” on across activities.</p>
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
          <div className="row section-heading task-heading">
            <h2>Weekly routine</h2>
            <div className="flex">
              <SelectTasksButton open={() => selectTasks(day)} />
              <Add action={() => edit({ repeat: day })} />
            </div>
          </div>
          <DayPicker values={[day]} select={setDay} />
          <p className="explain">
            Repeats every{' '}
            {at(shift(today, day - weekday(today))).toLocaleDateString('en-US', { weekday: 'long' })}.
            Dates customized in Week keep their own plan.
          </p>
          {data.monthly?.some((r) => nextMonthly(r, today)) && (
            <details className="monthly-panel">
              <summary>
                Monthly routines · {data.monthly.filter((r) => nextMonthly(r, today)).length}
              </summary>
              {data.monthly.map((r) => {
                const date = nextMonthly(r, today)
                if (!date) return null
                return (
                  <div key={r.block.id} className="row">
                    <div>
                      <strong>{r.block.title}</strong>
                      <p>
                        Day {Number(r.first.slice(-2))} · {clock(r.block.start)} · Next {shortDate(date)}
                      </p>
                    </div>
                    <button
                      aria-label={'End monthly ' + r.block.title}
                      className="icon-btn danger"
                      onClick={() => endMonthly({ date, block: r.block })}
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                )
              })}
              <p>Edit one date in Week. Monthly repeats skip protected times.</p>
            </details>
          )}
          <BlockList
            blocks={data.routine[day]}
            edit={(block) => edit({ repeat: day, block })}
            reorder={(bs) => save({ repeat: day }, bs)}
          />
          <button className="text-button danger clear-schedules" onClick={clear}>
            <Trash2 size={16} /> Clear all schedules
          </button>
        </section>
      </div>
    </>
  )
}
