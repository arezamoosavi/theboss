import { useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  LibraryBig,
  Pencil,
  Plus,
  Search,
  type LucideIcon,
} from 'lucide-react'
import { ideas } from './ideas'
import { IdeaEditor, type LibraryEdits } from './idea-editor'
import {
  categories,
  type Category,
  type SavedIdea,
  clock,
  duration,
  makeBlock,
  minutes,
  shortDate,
  weekday,
  weekdays,
  type Block,
  type Data,
} from './model'
import { anchorDay, previewPlacement, type Pattern, type Placement } from './recurrence'
import { flipDay } from './preferences'
import { DayPicker, icons, Modal, Times, Toggle } from './shared'
import type { EditTarget } from './planning'

type Entry = Omit<SavedIdea, 'id'> & { Icon: LucideIcon; id?: string }
export const suggestions: Entry[] = ideas.map(([title, category, Icon, kind, start, length, message]) => ({
  title,
  category,
  Icon,
  kind,
  start,
  length,
  message,
  offline: title !== 'Call someone',
}))
const normalize = (value: string) => value.toLowerCase().replace(/[-\s]/g, '')

type Props = {
  store: LibraryEdits['store']
  data: Data
  today: string
  target: EditTarget
  close: () => void
  apply: (choice: Placement) => void
}
export function LibraryButton({ open }: { open: () => void }) {
  return (
    <button type="button" className="text-button library-button" onClick={open}>
      <LibraryBig size={18} /> Activity library
    </button>
  )
}
export function ActivityLibrary(props: Props) {
  const [query, search] = useState('')
  const [category, filter] = useState<Category | 'All'>('All')
  const [chosen, select] = useState<Entry>()
  const [editing, edit] = useState<SavedIdea | 'new'>()
  const [notice, notify] = useState('')
  const items = props.data.library ?? []
  const matches = (entry: Pick<SavedIdea, 'category' | 'title'>) =>
    (category === 'All' || entry.category === category) &&
    normalize(entry.title).includes(normalize(query))
  const results = suggestions.filter(matches)
  const personal = items.filter(matches)
  if (editing)
    return (
      <IdeaEditor
        items={items}
        store={props.store}
        existing={editing === 'new' ? undefined : editing}
        title={query.trim()}
        category={category === 'All' ? undefined : category}
        back={() => edit(undefined)}
        close={props.close}
        finish={(message, ok) => {
          search('')
          filter('All')
          notify(ok ? message : 'Change is temporary. Back up in Settings before reloading.')
          edit(undefined)
        }}
      />
    )
  if (chosen) return <ScheduleIdea {...props} idea={chosen} back={() => select(undefined)} />
  return (
    <Modal title="Activity library" close={props.close}>
      <div className="library">
        <div className="idea-hero">
          <h3>Make time for something good.</h3>
          <button className="new-idea" onClick={() => edit('new')}>
            <Plus size={17} /> New activity
          </button>
        </div>
        <label className="idea-search">
          <Search size={18} />
          <input
            aria-label="Search activities"
            type="search"
            placeholder="Search activities"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="idea-filters" role="group" aria-label="Categories">
          {(['All', ...categories] as const).map((name) => (
            <button key={name} aria-pressed={name === category} onClick={() => filter(name)}>
              {name}
            </button>
          ))}
        </div>
        {notice && (
          <p className="library-notice" role="status">
            {notice}
          </p>
        )}
        {!!personal.length && (
          <section className="my-ideas" aria-label="My activities">
            <h3>My activities</h3>
            {personal.map((item) => {
              const Icon = icons[item.kind]
              return (
                <div key={item.id} className={'personal-row ' + item.category}>
                  <button
                    className="personal-schedule"
                    onClick={() => {
                      notify('')
                      select({ ...item, Icon })
                    }}
                  >
                    <span>
                      <Icon size={20} />
                    </span>
                    <span>
                      <strong>{item.title}</strong>
                      <small>
                        {item.category} · {clock(item.start)} · {duration(item.length)}
                      </small>
                    </span>
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={'Edit ' + item.title}
                    onClick={() => edit(item)}
                  >
                    <Pencil size={17} />
                  </button>
                </div>
              )
            })}
          </section>
        )}
        {!results.length && !personal.length && (
          <button className="outline" onClick={() => edit('new')}>
            <Plus size={18} />{' '}
            {query.trim() ? 'Create “' + query.trim().slice(0, 50) + '”' : 'Create an activity'}
          </button>
        )}
        {!!personal.length && !!results.length && <h3>Suggestions</h3>}
        <div className="idea-grid">
          {results.map((idea) => {
            const { title: name, category: group, Icon } = idea
            return (
              <button key={name} className={'idea-card ' + group} onClick={() => select(idea)}>
                <span>
                  <Icon size={20} />
                </span>
                <strong>{name}</strong>
                <small>
                  {name === 'Intermittent fasting' ? 'Reminder · ' : ''}
                  {duration(idea.length)}
                </small>
                <ChevronRight className="idea-arrow" size={15} />
              </button>
            )
          })}
        </div>
      </div>
    </Modal>
  )
}

function ScheduleIdea({
  target,
  today,
  idea,
  back,
  data,
  apply,
  close,
}: Props & { idea: Entry; back: () => void }) {
  const { title: name, category: group, Icon, kind, start: time, length, message: cue } = idea
  const [pattern, setPattern] = useState<Pattern>(target.repeat !== undefined ? 'weekly' : 'once')
  const [date, setDate] = useState(anchorDay(target, today))
  const [days, setDays] = useState([target.repeat ?? weekday(date)])
  const [includeDates, setInclude] = useState(false)
  const [block, setBlock] = useState<Block>(() => {
    const now = minutes(new Date())
    const soon = Math.ceil((now + 1) / 5) * 5
    const start =
      !idea.id && pattern === 'once' && date === today && time < now && soon + length <= 1440
        ? soon
        : time
    return { ...makeBlock(kind, start, start + length, name, cue), offline: idea.offline }
  })
  const choice = { pattern, block, date, days, includeDates }
  const { conflicts, replaced, customized } = previewPlacement(data, today, choice)
  const valid =
    block.end > block.start &&
    block.title.trim() &&
    (pattern !== 'weekly' || days.length) &&
    !conflicts.length
  const destination =
    pattern === 'weekly' ? days.map((i) => weekdays[i]).join(', ') : date && shortDate(date)
  return (
    <Modal title="Schedule activity" close={close}>
      <form
        className="stack schedule-idea"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) apply(choice)
        }}
      >
        <div className={'chosen-idea ' + group}>
          <span>
            <Icon size={22} />
          </span>
          <div>
            <h3>{block.title || name}</h3>
            <p>{block.message}</p>
          </div>
        </div>
        <div className="repeat-control" role="group" aria-label="Repeat activity">
          {(['once', 'weekly', 'monthly'] as const).map((value, i) => (
            <button
              type="button"
              key={value}
              aria-pressed={value === pattern}
              onClick={() => setPattern(value)}
            >
              {['Once', 'Weekly', 'Monthly'][i]}
            </button>
          ))}
        </div>
        {pattern === 'weekly' ? (
          <div className="day-choice" role="group" aria-label="Repeat on">
            <DayPicker values={days} select={(i) => setDays(flipDay(days, i))} />
            <div className="row repeat-summary">
              <p>
                {!destination
                  ? 'Choose at least one weekday.'
                  : days.length === 7
                    ? 'Repeats every day.'
                    : 'Every ' + destination + '.'}
              </p>
              <button
                type="button"
                className="text-button"
                onClick={() => setDays(days.length === 7 ? [] : [0, 1, 2, 3, 4, 5, 6])}
              >
                {days.length === 7 ? 'Clear days' : 'Every day'}
              </button>
            </div>
            {customized.length > 0 && (
              <Toggle
                label="Include customized dates"
                detail={customized.length + ' upcoming dates have separate plans.'}
                checked={includeDates}
                change={setInclude}
              />
            )}
          </div>
        ) : (
          <div className="day-choice">
            <label>
              {pattern === 'monthly' ? 'First date' : 'Date'}
              <input
                type="date"
                required
                min={pattern === 'monthly' ? today : undefined}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            {pattern === 'monthly' && date && (
              <p>
                Every month on day {Number(date.slice(-2))}
                {Number(date.slice(-2)) > 28 ? ' or the last day of a shorter month' : ''}. Future pins
                and checkmarks take priority.
              </p>
            )}
          </div>
        )}
        <Times
          {...block}
          a="Starts"
          b="Ends"
          change={(start, end) =>
            setBlock({
              ...block,
              start,
              end:
                start === block.start
                  ? end || 1440
                  : Math.min(1440, start + (block.end > block.start ? block.end - block.start : length)),
            })
          }
        />
        {block.end <= block.start ? (
          <p role="alert">Choose an end time later that day.</p>
        ) : conflicts.length ? (
          <p role="alert">Time protected by {conflicts.slice(0, 3).join(', ')}. Choose another time.</p>
        ) : (
          !!replaced.length && (
            <p className="hint">
              {clock(block.start)} – {clock(block.end)} replaces time in {replaced.join(', ')}. The
              remaining time stays in your plan.
            </p>
          )
        )}
        <Toggle
          label="No phone"
          checked={block.offline}
          change={(offline) => setBlock({ ...block, offline })}
        />
        <details className="idea-personalize">
          <summary>Edit title and banner message</summary>
          <label>
            Title
            <input
              required
              maxLength={50}
              value={block.title}
              onChange={(e) => setBlock({ ...block, title: e.target.value })}
            />
          </label>
          <label>
            Banner message
            <textarea
              rows={2}
              maxLength={120}
              value={block.message}
              onChange={(e) => setBlock({ ...block, message: e.target.value })}
            />
          </label>
        </details>
        <div className="row modal-actions">
          <button type="button" className="text-button" onClick={back}>
            <ArrowLeft size={16} />
            Back
          </button>
          <button className="primary" disabled={!valid}>
            {pattern === 'once' ? 'Add to day' : pattern === 'weekly' ? 'Add weekly' : 'Add monthly'}
            <Check size={17} />
          </button>
        </div>
      </form>
    </Modal>
  )
}
