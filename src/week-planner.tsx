import { useState } from 'react'
import { ArrowRight, Check, ChevronLeft, LibraryBig, Pin, Plus, Search, Trash2 } from 'lucide-react'
import {
  clock,
  duration,
  everyDay,
  getDay,
  parseTime,
  planEdits,
  plannedActivitySchema,
  quietUntil,
  shift,
  shortDate,
  weekday,
  weekdays,
  windowsStarting,
  type Data,
  type PlannedActivity,
  type WindowRule,
} from './model'
import { ActivityIcon, DayPicker, Modal, SmartphoneOff, Times, Toggle } from './shared'
import { DayPickerDays, WindowEditor } from './planning'
import { flipDay } from './preferences'
import { suggestions } from './library'
import { activityTitle, addFocus, buildWeek, fromIdea, preferredTime, setupFor } from './week-plan'
import './routines.css'

type Close = { close: () => void }

function StartTime({
  label,
  value,
  suggested,
  change,
}: {
  label: string
  value: number | null
  suggested: number
  change: (time: number | null) => void
}) {
  return (
    <div className="stack">
      <Toggle
        label={label + ' at an exact time'}
        checked={value !== null}
        detail={value === null ? 'Suggested around ' + clock(suggested) : undefined}
        change={(exact) => change(exact ? suggested : null)}
      />
      {value !== null && (
        <label>
          {label} starts
          <input
            type="time"
            value={clock(value)}
            onChange={(e) => e.target.value && change(parseTime(e.target.value))}
          />
        </label>
      )}
    </div>
  )
}

function LocationPicker({
  label,
  value,
  options,
  change,
}: {
  label: string
  value: string
  options: NonNullable<PlannedActivity['location']>[]
  change: (location: PlannedActivity['location']) => void
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => change(e.target.value as PlannedActivity['location'])}>
        {options.map((location) => (
          <option key={location}>{location}</option>
        ))}
      </select>
    </label>
  )
}

function Length({
  label,
  value,
  change,
}: {
  label: string
  value: number
  change: (length: number) => void
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={1440}
        value={value || ''}
        onChange={(e) => change(Number(e.target.value))}
      />
    </label>
  )
}

function ActivityCard({
  item,
  wake,
  bed,
  change,
  remove,
  initiallyOpen,
}: {
  item: PlannedActivity
  wake: number
  bed: number
  change: (patch: Partial<PlannedActivity>) => void
  remove?: () => void
  initiallyOpen: boolean
}) {
  const suggested = preferredTime(item, wake, bed)
  const locations = item.kind === 'focus' ? (['Home', 'Café'] as const) : (['Home', 'Outside'] as const)
  const label = item.kind === 'gym' ? 'Gym' : item.kind === 'focus' ? 'Focus' : item.title
  const title = (item.kind === 'focus' ? activityTitle(item) : item.title) || 'Unnamed session'
  const valid = plannedActivitySchema.safeParse(item).success
  const frequency =
    item.days.length === 7
      ? 'Daily'
      : item.days.join() === '0,1,2,3,4'
        ? 'Weekdays'
        : item.days.map((i) => weekdays[i]).join(', ') || 'Off'
  const chooseDay = (i: number) => {
    const days = flipDay(item.days, i)
    const length = item.overrides[i]?.length
    // Avoid persisting an empty hidden input after a weekday is deselected.
    if (
      !days.includes(i) &&
      length !== undefined &&
      (!Number.isInteger(length) || length < 1 || length > 1440)
    ) {
      const overrides = [...item.overrides]
      const { length: discarded, ...rest } = overrides[i]!
      overrides[i] = Object.keys(rest).length ? rest : null
      change({ days, overrides })
    } else change({ days })
  }
  const changeOverride = (i: number, value: PlannedActivity['overrides'][number]) =>
    change({ overrides: item.overrides.map((override, day) => (day === i ? value : override)) })
  return (
    <details className="planner-card" open={initiallyOpen || undefined} data-invalid={!valid}>
      <summary>
        <ActivityIcon kind={item.kind} title={title} />
        <strong>{title}</strong>
        <small>
          {valid ? frequency : 'Check details'}
          {valid && item.days.length > 0 && ' · ' + duration(item.length)}
          {valid && item.days.length > 0 && item.time !== null && ' · ' + clock(item.time)}
        </small>
      </summary>
      <div className="stack planner-card-body" role="group" aria-label={title + ' schedule'}>
        <DayPicker values={item.days} select={chooseDay} />
        {(item.days.length > 0 || !valid) && (
          <>
            <div className="pair">
              <Length
                label={label + ' length in minutes'}
                value={item.length}
                change={(length) => change({ length })}
              />
              {item.location && (
                <LocationPicker
                  label={label + ' location'}
                  value={item.location}
                  options={[...locations]}
                  change={(location) =>
                    change({
                      location,
                      ...(item.kind === 'focus' &&
                      (item.title === 'Focus at a café' || item.title === 'Focus sprint')
                        ? { title: activityTitle(item, location) }
                        : {}),
                    })
                  }
                />
              )}
            </div>
            <StartTime
              label={label}
              value={item.time}
              suggested={suggested}
              change={(time) => change({ time })}
            />
            {item.kind === 'focus' && (
              <label>
                Session name
                <input
                  maxLength={50}
                  value={item.title}
                  onChange={(e) => change({ title: e.target.value })}
                />
              </label>
            )}
            {(item.kind === 'focus' || item.kind === 'meal' || remove) && (
              <label>
                {item.kind === 'focus' ? 'What will you work on?' : 'What will you do?'}
                <input
                  maxLength={120}
                  value={item.message}
                  placeholder={
                    item.kind === 'meal' ? 'Make a simple meal and eat away from your desk' : undefined
                  }
                  onChange={(e) => change({ message: e.target.value })}
                />
              </label>
            )}
            <Toggle label="No phone" checked={item.offline} change={(offline) => change({ offline })} />
            <details className="compact-help">
              <summary>Different settings by day</summary>
              {item.days.map((i) => {
                const override = item.overrides[i]
                const exact = override?.time !== undefined ? override.time : item.time
                return (
                  <details className="planner-override" key={i}>
                    <summary>
                      {weekdays[i]}
                      {override ? ' · Custom' : ''}
                    </summary>
                    <div className="stack">
                      <Length
                        label={weekdays[i] + ' length in minutes'}
                        value={override?.length ?? item.length}
                        change={(length) => changeOverride(i, { ...override, length })}
                      />
                      <StartTime
                        label={weekdays[i] + ' ' + label}
                        value={exact}
                        suggested={preferredTime(
                          { ...item, length: override?.length ?? item.length },
                          wake,
                          bed,
                        )}
                        change={(time) => changeOverride(i, { ...override, time })}
                      />
                      {item.location && (
                        <LocationPicker
                          label={weekdays[i] + ' location'}
                          value={override?.location ?? item.location}
                          options={[...locations]}
                          change={(location) => changeOverride(i, { ...override, location })}
                        />
                      )}
                      {override && (
                        <button className="text-button" onClick={() => changeOverride(i, null)}>
                          Use shared settings
                        </button>
                      )}
                    </div>
                  </details>
                )
              })}
            </details>
          </>
        )}
        {remove && (
          <button className="text-button danger" onClick={remove}>
            <Trash2 size={16} /> Remove from draft
          </button>
        )}
      </div>
    </details>
  )
}

const builtIn = new Set([
  'morning-walk',
  'breakfast',
  'focus',
  'cafe-focus',
  'gym',
  'lunch',
  'dinner',
  'reflection',
])

function routineActivity(item: PlannedActivity) {
  return builtIn.has(item.id) || (item.kind === 'focus' && item.preferred === undefined)
}

export function Planner({
  data,
  today,
  apply,
  close,
}: {
  data: Data
  today: string
  apply: (plan: Data, first: string) => void
} & Close) {
  const [prefs, setPrefs] = useState(data.prefs)
  const [setup, setSetup] = useState(() => setupFor(data))
  const [windows, setWindows] = useState(data.windows)
  const [step, setStep] = useState(0)
  const [first, setFirst] = useState(today)
  const [repeat, setRepeat] = useState(true)
  const [keep, setKeep] = useState(true)
  const [preview, setPreview] = useState(0)
  const [skip, setSkip] = useState(false)
  const [acceptAlternatives, setAcceptAlternatives] = useState(false)
  const [subview, setSubview] = useState<'library' | 'new-window' | WindowRule>()
  const [query, setQuery] = useState('')
  const [openActivity, setOpenActivity] = useState<string>()
  const { wake, bed } = prefs
  const changedWindows =
    windows !== data.windows && JSON.stringify(windows) !== JSON.stringify(data.windows)
  const result =
    step === 2
      ? buildWeek(
          data,
          prefs,
          setup,
          windows,
          today,
          first,
          repeat,
          keep,
          new Date(),
          changedWindows,
          acceptAlternatives,
        )
      : undefined
  const visibleItems =
    step === 0 ? setup.filter(routineActivity) : setup.filter((item) => !routineActivity(item))
  const wakeValid = bed - wake >= 300
  const valid =
    wakeValid &&
    (step === 2 ? setup : visibleItems).every((item) => plannedActivitySchema.safeParse(item).success)
  const day = shift(first, preview)
  const blocks = result ? getDay(result.data, day) : []
  const starting = result ? windowsStarting(result.data, day) : []
  const overnight = result
    ? windowsStarting(result.data, shift(day, -1)).filter((w) => w.end < w.start && w.end > 0)
    : []
  const dates = everyDay.map((i) => shift(first, i))
  const edited = result
    ? dates.flatMap((date) =>
        [
          ...new Map(
            [...planEdits(data, weekday(date)), ...planEdits(data, weekday(date), date)].map((b) => [
              b.id,
              b,
            ]),
          ).values(),
        ]
          .filter((b) => !b.pinned && !data.done[date]?.includes(b.id))
          .map((block) => ({
            date,
            block,
            kept: getDay(result.data, date).some(
              (b) =>
                b.id === block.id &&
                b.start === block.start &&
                b.end === block.end &&
                b.title === block.title &&
                b.kind === block.kind &&
                b.message === block.message &&
                b.offline === block.offline,
            ),
          })),
      )
    : []
  const updateSetup = (id: string, patch: Partial<PlannedActivity>) =>
    setSetup((rows) => rows.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  const addItem = (item: PlannedActivity) => {
    setSetup((rows) => [...rows, item])
    setOpenActivity(item.id)
    setSubview(undefined)
  }

  if (subview === 'library') {
    const entries = [...(data.library ?? []), ...suggestions].filter((idea) =>
      (idea.title + ' ' + idea.category).toLowerCase().includes(query.trim().toLowerCase()),
    )
    return (
      <Modal key="picker" title="Add from activity library" close={() => setSubview(undefined)}>
        <div className="stack">
          <label className="idea-search">
            <Search size={18} />
            <input
              type="search"
              aria-label="Search activities"
              placeholder="Search activities"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {entries.length === 0 && <p>No activities found.</p>}
          {entries.map((idea) => (
            <button
              className="outline planner-library-item"
              key={idea.id ?? idea.title}
              onClick={() => addItem(fromIdea(idea, [weekday(first)]))}
            >
              {idea.title}{' '}
              <small>
                {idea.category} · {duration(idea.length)}
              </small>
            </button>
          ))}
        </div>
      </Modal>
    )
  }
  if (subview) {
    const entry = subview === 'new-window' ? undefined : subview
    return (
      <WindowEditor
        key="window"
        entry={entry}
        close={() => setSubview(undefined)}
        save={(window) => {
          setWindows((rows) =>
            entry
              ? rows.flatMap((row) => (row.id === entry.id ? (window ? [window] : []) : [row]))
              : window
                ? [...rows, window]
                : rows,
          )
          setSubview(undefined)
        }}
      />
    )
  }

  const card = (item: PlannedActivity, removable = false) => (
    <ActivityCard
      key={item.id}
      item={item}
      wake={wake}
      bed={bed}
      initiallyOpen={openActivity === item.id}
      change={(patch) => updateSetup(item.id, patch)}
      remove={removable ? () => setSetup((rows) => rows.filter((row) => row.id !== item.id)) : undefined}
    />
  )
  const navigate = (next: number, button: HTMLElement) => {
    setStep(next)
    setSkip(false)
    setAcceptAlternatives(false)
    button.closest('dialog')?.scrollTo(0, 0)
  }
  return (
    <Modal key="planner" title="Plan my week" close={close}>
      <div className="stack">
        <div
          className="steps"
          role="img"
          aria-label={['Your routine', 'Activities and phone-free time', 'Week preview'][step]}
        >
          {[0, 1, 2].map((n) => (
            <i key={n} className={n <= step ? 'on' : ''} />
          ))}
        </div>
        {step === 0 && (
          <>
            <Times
              a="Wake up"
              b="Bedtime"
              start={wake}
              end={bed}
              change={(wake, bed) => setPrefs({ ...prefs, wake, bed: bed || 1440 })}
            />
            {!wakeValid && <p role="alert">Allow five hours between waking and bedtime.</p>}
            {visibleItems.map((item) => card(item, !builtIn.has(item.id)))}
            <button className="text-button" onClick={() => addItem(addFocus())}>
              <Plus size={18} /> Add another focus session
            </button>
          </>
        )}
        {step === 1 && (
          <>
            <button
              className="outline"
              onClick={() => {
                setQuery('')
                setSubview('library')
              }}
            >
              <LibraryBig size={18} /> Add from activity library
            </button>
            {visibleItems.map((item) => card(item, true))}
            <section className="stack">
              <h3>Phone-free time</h3>
              {windows.map((w) => (
                <button
                  className="outline planner-library-item"
                  key={w.id}
                  onClick={() => setSubview(w)}
                >
                  {w.title}{' '}
                  <small>
                    {clock(w.start)}–{clock(w.end)} ·{' '}
                    {w.days.length === 7 ? 'Daily' : w.days.map((i) => weekdays[i]).join(', ')}
                    {!w.enabled && ' · Off'}
                  </small>
                </button>
              ))}
              <button className="text-button" onClick={() => setSubview('new-window')}>
                <Plus size={18} /> Add phone-free time
              </button>
            </section>
          </>
        )}
        {result && (
          <>
            <div className="row">
              <h3>Your next seven days</h3>
              <select
                aria-label="First day"
                className="compact"
                value={first}
                onChange={(e) => {
                  setFirst(e.target.value)
                  setSkip(false)
                  setAcceptAlternatives(false)
                }}
              >
                <option value={today}>From today</option>
                <option value={shift(today, 1)}>From tomorrow</option>
              </select>
            </div>
            <DayPickerDays
              day={day}
              first={first}
              select={(selected) => setPreview(dates.indexOf(selected))}
            />
            <div className="sample planner-preview" tabIndex={0} role="region" aria-label="Day preview">
              {blocks.map((b) => (
                <div key={b.id} className="flex">
                  <span>
                    {clock(b.start)}–{clock(b.end)}
                  </span>
                  <ActivityIcon kind={b.kind} title={b.title} />
                  <span>{b.title}</span>
                  {b.pinned && <Pin size={15} role="img" aria-label="Pinned" />}
                  {data.done[day]?.includes(b.id) && (
                    <Check size={15} role="img" aria-label="Completed" />
                  )}
                  {(b.offline || quietUntil(result.data, day, b.start) >= b.end) && (
                    <SmartphoneOff size={15} aria-label="No phone" />
                  )}
                </div>
              ))}
              {!blocks.length && <p>This day is open.</p>}
            </div>
            {(starting.length > 0 || overnight.length > 0) && (
              <details className="compact-help">
                <summary>Phone-free windows</summary>
                {overnight.map((w) => (
                  <p key={'overnight-' + w.id}>
                    Until {clock(w.end)} · {w.title}
                  </p>
                ))}
                {starting.map((w) => (
                  <p key={w.id}>
                    {clock(w.start)}–{clock(w.end)}
                    {w.end < w.start && ' tomorrow'} · {w.title}
                  </p>
                ))}
              </details>
            )}
            {result.conflicts.length > 0 && (
              <section className="stack" aria-label="Scheduling conflicts">
                <h3>
                  {result.conflicts.length === 1
                    ? 'One activity doesn’t fit'
                    : result.conflicts.length + ' activities don’t fit'}
                </h3>
                <ul className="planner-conflicts">
                  {result.conflicts.map((c) => (
                    <li key={c.id}>
                      {c.label} · {c.title}
                      {c.suggestion ? ' · Try ' + c.suggestion : ' · No full slot available'}
                    </li>
                  ))}
                </ul>
                {result.conflicts.some((conflict) => conflict.suggestion) && (
                  <button
                    className="text-button"
                    onClick={() => {
                      setAcceptAlternatives(true)
                      setSkip(false)
                    }}
                  >
                    Find another time
                  </button>
                )}
                <Toggle label="Skip these occurrences" checked={skip} change={setSkip} />
              </section>
            )}
            <Toggle
              label="Repeat this routine weekly"
              checked={repeat}
              change={(value) => {
                setRepeat(value)
                setSkip(false)
                setAcceptAlternatives(false)
              }}
            />
            <Toggle
              label="Keep my edits"
              checked={keep}
              change={(value) => {
                setKeep(value)
                setSkip(false)
                setAcceptAlternatives(false)
              }}
            />
            {!!edited.length && (
              <details className="plan-edits">
                <summary>Review edited blocks ({edited.length})</summary>
                {edited.map(({ date, block, kept }) => (
                  <p key={date + block.id}>
                    {shortDate(date)} · {clock(block.start)} {block.title} · {kept ? 'Kept' : 'Changes'}
                  </p>
                ))}
              </details>
            )}
            <p>
              {shortDate(first)}–{shortDate(dates[6])}
              {repeat ? ' and your recurring routine' : ' only'}.
            </p>
          </>
        )}
        {!valid && wakeValid && (
          <p role="alert">Give each activity a name and a whole number of minutes from 1 to 1440.</p>
        )}
        <div className="row modal-actions">
          {step > 0 && (
            <button className="text-button" onClick={(e) => navigate(step - 1, e.currentTarget)}>
              <ChevronLeft size={18} /> Back
            </button>
          )}
          <button
            className="primary push"
            disabled={!valid || (!!result?.conflicts.length && !skip)}
            onClick={(e) => (result ? apply(result.data, first) : navigate(step + 1, e.currentTarget))}
          >
            {['Continue', 'Preview week', 'Use this plan'][step]}
            {step === 2 ? <Check size={18} /> : <ArrowRight size={18} />}
          </button>
        </div>
      </div>
    </Modal>
  )
}
