import { useState } from 'react'
import { CalendarRange, CalendarDays, Repeat, Trash2 } from 'lucide-react'
import { shortDate, weekdays, type Data } from './model'
import { deleteActivity, type DeleteRange } from './recurrence'
import type { EditTarget } from './planning'
import { Modal } from './shared'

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
