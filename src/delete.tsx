import { useState } from 'react'
import { CalendarRange, CalendarDays, Check, Repeat, Trash2 } from 'lucide-react'
import { at, clock, everyDay, longDate, shift, shortDate, weekday, weekdays, type Data } from './model'
import {
  deleteActivity,
  tasksFor,
  type DeleteRange,
  type TaskDay,
  type TaskSelection,
} from './recurrence'
import type { EditTarget } from './planning'
import { ActivityIcon, Modal, Toggle } from './shared'

export function DeleteActivity({
  data,
  target,
  today,
  close,
  cancel,
  confirm,
  seriesOnly = false,
}: {
  data: Data
  target: EditTarget
  today: string
  close: () => void
  cancel: () => void
  confirm: (range: DeleteRange) => void
  seriesOnly?: boolean
}) {
  const [range, choose] = useState<DeleteRange>(seriesOnly ? 'future' : 'single')
  const block = target.block!
  const monthly = data.monthly?.some((r) => r.block.id === block.id)
  const { start, last, from, labels, skipped } = deleteActivity(data, today, target, range)
  const options = [
    {
      value: 'single',
      icon: CalendarDays,
      title: target.date ? 'Only this date' : 'This weekday only',
      detail: target.date
        ? shortDate(target.date)
        : 'Every ' + weekdays[target.repeat!] + ' in your routine',
    },
    {
      value: 'week',
      icon: CalendarRange,
      title: 'Rest of this week',
      detail: shortDate(start) + ' – ' + shortDate(last) + ' · Keep your repeating routine',
    },
    {
      value: 'future',
      icon: Repeat,
      title: monthly ? 'This and future months' : 'This and all future days',
      detail:
        'From ' +
        shortDate(from) +
        (monthly ? ' · End the monthly routine' : ' · Update matching routines and custom dates'),
    },
  ] as const
  return (
    <Modal title={'Delete ' + block.title + '?'} close={close}>
      <div className="stack">
        {!seriesOnly && (
          <div className="delete-ranges" role="group" aria-label="Delete from">
            {options.map(({ value, icon: Icon, title, detail }) => (
              <button key={value} aria-pressed={range === value} onClick={() => choose(value)}>
                <Icon size={20} />
                <span>
                  <b>{title}</b>
                  <small>{detail}</small>
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="hint" role="status">
          {labels.length ? (
            <>
              <strong>
                {range === 'single'
                  ? 'Remove from '
                  : monthly && range === 'future'
                    ? 'End repeat · '
                    : 'Remove matching blocks from '}
              </strong>
              {labels.slice(0, 9).join(', ')}
              {labels.length > 9 ? ' and ' + (labels.length - 9) + ' more' : ''}.
              {range !== 'single' && <p>Pinned and completed activities stay in place.</p>}
            </>
          ) : (
            'No matching activities to remove.'
          )}
          {!!skipped.length && <p>Protected on {skipped.slice(0, 7).join(', ')}.</p>}
          {block.pinned && range === 'single' && <p>This removes a pinned activity.</p>}
        </div>
        <p>To undo, use Settings → Previous plan before your next schedule edit.</p>
        <div className="row">
          <button className="text-button" onClick={cancel}>
            Cancel
          </button>
          <button
            className="primary delete-confirm"
            disabled={!labels.length}
            onClick={() => confirm(range)}
          >
            <Trash2 size={16} /> Confirm delete
          </button>
        </div>
      </div>
    </Modal>
  )
}

type RemovalProps = {
  data: Data
  close: () => void
}

function dayLabel(day: TaskDay) {
  return typeof day === 'number' ? 'Every ' + weekdays[day] : longDate(day)
}

export function SelectTasks({
  data,
  start,
  close,
  confirm,
}: RemovalProps & {
  start: TaskDay
  confirm: (selection: TaskSelection) => void
}) {
  const [day, choose] = useState(start)
  const [selection, select] = useState<TaskSelection>(new Map())
  const [review, setReview] = useState(false)
  const days = everyDay.map((i) => (typeof start === 'number' ? i : shift(start, i - weekday(start))))
  const blocks = tasksFor(data, day)
  const ids = selection.get(day) ?? new Set<string>()
  const all = blocks.length > 0 && ids.size === blocks.length
  const count = [...selection.values()].reduce((sum, group) => sum + group.size, 0)
  const scope =
    typeof start === 'number'
      ? 'Changes repeat every week. Dates with their own plan stay as they are.'
      : 'Only the selected dates change. Your routines stay the same.'

  function replace(ids: Set<string>) {
    const next = new Map(selection)
    if (ids.size) next.set(day, ids)
    else next.delete(day)
    select(next)
  }

  if (review) {
    const groups = days
      .filter((d) => selection.has(d))
      .map((d) => ({
        day: d,
        tasks: tasksFor(data, d).filter((b) => selection.get(d)?.has(b.id)),
      }))
    const pinned = groups.some((group) => group.tasks.some((b) => b.pinned))
    return (
      <Modal key="review" title={'Remove ' + count + (count === 1 ? ' task?' : ' tasks?')} close={close}>
        <div className="stack">
          <p>
            {scope} {pinned && <strong>This includes pinned tasks.</strong>}
          </p>
          <div className="removal-review" role="region" aria-label="Tasks to remove" tabIndex={0}>
            {groups.map(({ day: d, tasks }) => (
              <div key={d}>
                <strong>
                  {dayLabel(d)}
                  {typeof d === 'string' && ', ' + d.slice(0, 4)}
                </strong>
                {tasks.map((b) => (
                  <p key={b.id}>
                    {clock(b.start)} · {b.title}
                    {b.pinned && ' · Pinned'}
                    {typeof d === 'string' && data.done[d]?.includes(b.id) && ' · Completed'}
                  </p>
                ))}
              </div>
            ))}
          </div>
          <p className="hint">To undo, use Settings → Previous plan before your next schedule edit.</p>
          <div className="row">
            <button className="text-button" onClick={() => setReview(false)}>
              Back
            </button>
            <button className="primary delete-confirm" onClick={() => confirm(selection)}>
              <Trash2 size={16} /> Confirm delete
            </button>
          </div>
        </div>
      </Modal>
    )
  }
  return (
    <Modal key="pick" title="Select tasks" close={close}>
      <div className="task-picker">
        <p>{scope}</p>
        <div className="day-selector" role="group" aria-label="Choose a day">
          {days.map((d, i) => {
            const n = selection.get(d)?.size ?? 0
            return (
              <button
                key={d}
                aria-pressed={day === d}
                onClick={() => choose(d)}
                title={dayLabel(d)}
                data-marked={!!n}
              >
                {weekdays[i]}
                {typeof d === 'string' && <b>{at(d).getDate()}</b>}
                {!!n && <span className="sr-only">{n} selected</span>}
              </button>
            )
          })}
        </div>
        <div className="row">
          <strong>{dayLabel(day)}</strong>
          <button
            className="text-button"
            disabled={!blocks.length}
            onClick={() => replace(new Set(all ? [] : blocks.map((b) => b.id)))}
          >
            {all ? 'Deselect all' : 'Select all'}
          </button>
        </div>
        <div key={day} className="task-choices" role="group" aria-label={dayLabel(day)}>
          {!blocks.length && <p className="empty">No tasks on this day.</p>}
          {blocks.map((b) => {
            const picked = ids.has(b.id)
            return (
              <button
                key={b.id}
                role="checkbox"
                aria-checked={picked}
                onClick={() => {
                  const next = new Set(ids)
                  if (picked) next.delete(b.id)
                  else next.add(b.id)
                  replace(next)
                }}
              >
                <ActivityIcon kind={b.kind} title={b.title} />
                <span>
                  {b.title}
                  <small>
                    {clock(b.start)} – {clock(b.end)}
                    {b.pinned && ' · Pinned'}
                    {typeof day === 'string' && data.done[day]?.includes(b.id) && ' · Completed'}
                  </small>
                </span>
                <span className="task-check">{picked && <Check size={16} strokeWidth={3} />}</span>
              </button>
            )
          })}
        </div>
        <div className="row selection-actions">
          <button className="text-button" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={!count} onClick={() => setReview(true)}>
            Review removal <span aria-live="polite">({count})</span>
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function ClearSchedules({
  data,
  close,
  confirm,
}: RemovalProps & { confirm: (includeWindows: boolean) => void }) {
  const [windows, include] = useState(false)
  const weekly = data.routine.reduce((n, rows) => n + rows.length, 0)
  const monthly = data.monthly?.length ?? 0
  const dates = new Set([...Object.keys(data.dates), ...Object.keys(data.hours)]).size
  const hasPlan = weekly || monthly || dates || Object.keys(data.omissions ?? {}).length
  return (
    <Modal title="Clear all schedules?" close={close}>
      <div className="stack">
        <p>
          This clears every day on this device, including past dates, pinned tasks and repeating
          activities.
        </p>
        <div className="removal-review">
          <div className="row">
            Weekly tasks <strong>{weekly}</strong>
          </div>
          <div className="row">
            Monthly routines <strong>{monthly}</strong>
          </div>
          <div className="row">
            Custom dates <strong>{dates}</strong>
          </div>
        </div>
        {(!!data.windows.length || !!Object.keys(data.datedWindows ?? {}).length) && (
          <Toggle label="Also clear phone-free windows" checked={windows} change={include} />
        )}
        <p>Your activity library, preferences and completion stats stay saved.</p>
        <p className="hint">To undo, use Settings → Previous plan before your next schedule edit.</p>
        <div className="row">
          <button className="text-button" onClick={close}>
            Cancel
          </button>
          <button
            className="primary delete-confirm"
            disabled={!hasPlan && !windows}
            onClick={() => confirm(windows)}
          >
            <Trash2 size={16} /> Confirm clear
          </button>
        </div>
      </div>
    </Modal>
  )
}
