import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Bell,
  CalendarDays,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  Clock3,
  Ellipsis,
  Expand,
  EyeOff,
  Headphones,
  LifeBuoy,
  Undo2,
  Minimize2,
  Pencil,
  Play,
  Plus,
  Repeat2,
  Settings2,
  Settings as Gear,
  Square,
  Sun,
} from 'lucide-react'
import {
  clock,
  current,
  finishTimer,
  sprintLimit,
  startTimer,
  dateKey,
  duration,
  getDay,
  habits,
  longDate,
  minutes,
  quick,
  shift,
  shortDate,
  weekdays,
  updateRoutine,
  type Block,
  type Data,
  type Kind,
  type WindowRule,
} from './model'
import { closeNotice, useClock, useDevice, useOffline, useReminders } from './device'
import { BlockList, LiveTiming, Modal, SmartphoneOff, Toggle } from './shared'
import { SoundPanel, SoundButton, useSound, type Mixer } from './sound/player'
import { hasAudio, mixName } from './sound/catalog'
import {
  BlockEditor,
  PlanButton,
  Planner,
  Routines,
  Week,
  WindowEditor,
  type EditTarget,
} from './planning'
import { Insights, Recovery, Reminders, Settings, UsageLog } from './options'
import { rescueDay, undoRescue, canUndoRescue } from './rescue'
import { WidgetSetup } from './lockscreen/WidgetSetup'
import { openPlan, type Saved } from './storage'
import '@fontsource-variable/dm-sans'
import './style.css'

const tabs = [
  ['Today', Sun],
  ['Week', CalendarDays],
  ['Routines', Repeat2],
  ['Insights', ChartNoAxesColumn],
] as const
type Tab = (typeof tabs)[number][0]
type Dialog =
  | { name: 'planner' | 'settings' | 'reminders' | 'widget' | 'status' | 'expand' | 'sound' }
  | { name: 'window'; entry?: WindowRule }
  | { name: 'log'; day: string }
  | { name: 'block'; target: EditTarget }
  | { name: 'quick'; kind: Kind; length: number }
type Live = ReturnType<typeof current>

function Header({
  tab,
  go,
  show,
  notices,
  mixer,
}: {
  mixer: Mixer
  tab: Tab
  go: (page: Tab) => void
  show: (d: Dialog) => void
  notices: boolean
}) {
  return (
    <header>
      <div className="container topbar">
        <button className="brand" onClick={() => go('Today')} aria-label="Daymark home">
          <img alt="" width="42" height="42" src="/mark.svg" />
          Daymark
        </button>
        <nav aria-label="Planner">
          {tabs.map(([label, Icon]) => (
            <button
              key={label}
              aria-current={tab === label ? 'page' : undefined}
              onClick={() => go(label)}
            >
              <Icon size={19} strokeWidth={1.9} />
              {label}
            </button>
          ))}
        </nav>
        <div className="tools">
          <SoundButton mixer={mixer} open={() => show({ name: 'sound' })} />
          <button
            className={'icon-btn' + (notices ? ' enabled' : '')}
            aria-label="Banner and reminders"
            onClick={() => show({ name: 'reminders' })}
          >
            <Bell size={21} />
          </button>
          <button className="icon-btn" aria-label="Settings" onClick={() => show({ name: 'settings' })}>
            <Gear size={21} />
          </button>
        </div>
      </div>
    </header>
  )
}
function Banner({
  status,
  show,
  end,
  full = false,
  mixer,
  sprint,
  close,
}: {
  status: Live
  show: (d: Dialog) => void
  end: () => void
  full?: boolean
  mixer: Mixer
  sprint: () => void
  close?: () => void
}) {
  return (
    <section
      className={'hero ' + status.scene + (full ? ' immersive' : '')}
      aria-label="Current activity"
    >
      <div className="hero-tools">
        {full && mixer?.started && <SoundButton mixer={mixer} open={() => show({ name: 'sound' })} />}
        {full ? (
          <button className="icon-btn glass" onClick={close} aria-label="Exit focus view">
            <Minimize2 size={20} />
          </button>
        ) : (
          <>
            <button
              className="icon-btn glass"
              aria-label="Expand banner"
              onClick={() => show({ name: 'expand' })}
            >
              <Expand size={18} />
            </button>
            <button
              className="icon-btn glass"
              aria-label="Banner options"
              onClick={() => show({ name: 'status' })}
            >
              <Ellipsis size={21} />
            </button>
          </>
        )}
      </div>
      <div className="hero-content">
        <div className="labels">
          <span className="live-dot" />
          Right now
          {status.offline && (
            <span className="badge">
              <SmartphoneOff size={16} />
              No phone
            </span>
          )}
        </div>
        <div key={status.title} className="hero-title">
          <h2 className={status.title.length > 20 ? 'long' : ''}>{status.title}</h2>
          {status.message && <p>{status.message}</p>}
        </div>
        <div className="time-wrap">
          <Clock3 size={17} />
          <LiveTiming {...status} />
        </div>
        {status.activeBlock?.kind === 'focus' && (
          <div className="sprint-actions">
            <button className="sprint-start" onClick={sprint}>
              <Play size={16} fill="currentColor" /> Start {status.sprintMinutes} min
            </button>
            {hasAudio(mixer.mix) && (
              <button
                className="sprint-music"
                aria-pressed={mixer.mix.withSprints}
                aria-label={'Add sound to focus sprints, ' + mixName(mixer.mix)}
                onClick={() => mixer.change({ withSprints: !mixer.mix.withSprints })}
              >
                <Headphones size={17} />
                {mixName(mixer.mix)}
                {mixer.mix.withSprints ? <Check size={14} /> : <Plus size={14} />}
              </button>
            )}
          </div>
        )}
        {status.session && (
          <button className="stop glass" onClick={end}>
            <Square size={13} fill="currentColor" />
            End session
          </button>
        )}
      </div>
    </section>
  )
}

function CompactBanner({ status, show, tab }: { status: Live; show: (d: Dialog) => void; tab: Tab }) {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const hero = document.querySelector('.hero h2')
    if (!hero) return
    const observer = new IntersectionObserver(([entry]) => setPast(entry.boundingClientRect.bottom < 1))
    observer.observe(hero)
    return () => observer.disconnect()
  }, [tab, status.title])
  if (tab === 'Today' && !past) return null
  return (
    <div className={'compact-banner' + (tab === 'Today' ? ' floating' : '')}>
      <div className="container">
        <button onClick={() => show({ name: 'expand' })}>
          <span className="live-dot" />
          <strong>{status.title}</strong>
          {status.offline && <SmartphoneOff size={16} aria-label="No phone" />}
          <span>{duration(status.left)} left</span>
        </button>
        <button
          className="icon-btn"
          aria-label="Current activity options"
          onClick={() => show({ name: 'status' })}
        >
          <Ellipsis size={19} />
        </button>
      </div>
    </div>
  )
}

function Today({
  data,
  status,
  today,
  show,
  dayView,
  rescue,
  rescueNote,
  update,
  toggle,
  end,
  mixer,
  sprint,
}: {
  mixer: Mixer
  sprint: () => void
  data: Data
  status: Live
  today: string
  show: (d: Dialog) => void
  dayView: (d: string) => void
  rescue: (undo: boolean) => void
  rescueNote: string
  update: (d: Partial<Data>) => void
  toggle: (day: string, id: string) => void
  end: () => void
}) {
  const [expandedDay, expand] = useState<string>()
  const day = expandedDay ?? status.nextDay
  const undo = canUndoRescue(data, today)
  const all = !!expandedDay
  const list = all ? getDay(data, day) : status.upcoming.slice(0, 5)
  return (
    <>
      <div className="row page-title">
        <div className="heading">
          <h1>Today</h1>
          <span>{longDate(today)}</span>
        </div>
        <PlanButton plan={() => show({ name: 'planner' })} />
      </div>
      {data.banner ? (
        <Banner {...{ status, show, end, mixer, sprint }} />
      ) : (
        <div className="row panel paused">
          {status.session ? (
            <button className="text-button" onClick={end}>
              <Square size={13} fill="currentColor" />
              End session
            </button>
          ) : (
            <span>Live banner hidden</span>
          )}
          <button className="text-button" onClick={() => update({ banner: true })}>
            Show banner
          </button>
        </div>
      )}
      {mixer.problem && (
        <div className="row sound-warning">
          <span role="status">{mixer.problem}</span>
          <button className="text-button" onClick={mixer.retry}>
            Retry audio
          </button>
        </div>
      )}
      {(!status.session || undo) && (
        <div className="reset-strip">
          <button
            className="text-button"
            onClick={() => {
              expand(undefined)
              rescue(undo)
            }}
          >
            {undo ? (
              <>
                <Undo2 size={17} /> Undo rescue
              </>
            ) : (
              <>
                <LifeBuoy size={17} /> Rescue my day
              </>
            )}
          </button>
          <span role="status">
            {rescueNote ||
              (undo
                ? data.banner
                  ? 'Today adjusted · Pins and bedtime kept'
                  : status.message
                : 'Today only · Keeps pins and bedtime')}
          </span>
        </div>
      )}
      <div className="columns">
        <section>
          <div className="row section-heading">
            <h2>
              {day === today ? (
                all ? (
                  'Full day'
                ) : (
                  'Up next'
                )
              ) : (
                <>
                  {day === shift(today, 1) ? 'Tomorrow' : 'Next day'}
                  <small className="list-date">
                    {shortDate(day)}, {day.slice(0, 4)}
                  </small>
                </>
              )}
            </h2>
            <div className="flex">
              <button className="text-button" onClick={() => expand(all ? undefined : day)}>
                {all ? 'Show upcoming' : 'View full day'}
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
          <BlockList
            blocks={list}
            currentId={day === today ? status.activeBlock?.id : undefined}
            resumeAt={all ? undefined : status.resumeAt}
            done={data.done[day]}
            toggle={(id) => toggle(day, id)}
            edit={(block) => show({ name: 'block', target: { date: day, block } })}
          />
          <div className="row list-foot">
            <button
              className="text-button"
              onClick={() => show({ name: 'block', target: { date: day } })}
            >
              <Plus size={17} />
              Add block
            </button>
            <button className="text-button" onClick={() => dayView(day)}>
              Edit schedule
              <ChevronRight size={16} />
            </button>
          </div>
        </section>
        <section className="quick">
          <div className="row section-heading">
            <h2>Quick start</h2>
          </div>
          <div className="tiles">
            {quick.map(([kind, name, length]) => (
              <button
                className={'tile ' + kind}
                key={kind}
                style={{ backgroundImage: 'url(/' + kind + '.webp)' }}
                onClick={() => show({ name: 'quick', kind, length })}
              >
                <b>{name}</b>
                <span>{length} min</span>
                <i>
                  <Play size={13} fill="currentColor" strokeWidth={1.5} />
                </i>
              </button>
            ))}
          </div>
          <div className="daily">
            <img alt="" src="/mark.svg" width="25" height="25" />
            <span>A little time outside beats another scroll.</span>
          </div>
        </section>
      </div>
    </>
  )
}
function Start({
  kind,
  length,
  close,
  start,
  active,
  mixer,
}: {
  mixer: Mixer
  kind: Kind
  length: number
  close: () => void
  start: (n: number, sound: boolean) => void
  active: boolean
}) {
  const [n, set] = useState(length)
  const [withSound, setSound] = useState(mixer.mix.withSprints && hasAudio(mixer.mix))
  return (
    <Modal title={habits[kind][0]} close={close}>
      <div className="stack">
        <p>{habits[kind][1]}</p>
        <div className="chips">
          {Array.from(new Set([10, length, 25, 45, 60]))
            .sort((a, b) => a - b)
            .map((m) => (
              <button key={m} aria-pressed={m === n} onClick={() => set(m)}>
                {m} min
              </button>
            ))}
        </div>
        <p className="hint">
          {active ? 'This will replace your current quick session. ' : ''}Your regular plan resumes
          automatically when the timer ends.
        </p>
        {kind === 'focus' && hasAudio(mixer.mix) && (
          <div className="sprint-sound">
            <Toggle
              label="Play focus sounds"
              detail={mixName(mixer.mix) + ' · Fades out with this sprint'}
              checked={withSound}
              change={setSound}
            />
          </div>
        )}
        <button className="primary" onClick={() => start(n, withSound)}>
          <Play size={15} fill="currentColor" />
          Start {duration(n)} session
        </button>
      </div>
    </Modal>
  )
}
function App() {
  const offlineStatus = useOffline()
  const [initial] = useState(() => {
    try {
      return openPlan(localStorage)
    } catch {
      return null
    }
  })
  return initial ? <PlannerApp initial={initial} offlineStatus={offlineStatus} /> : <Recovery />
}
function PlannerApp({ initial, offlineStatus }: { initial: Saved; offlineStatus: string }) {
  const { data, setData, error, replace, externalEdit } = useDevice(initial)
  const now = useClock()
  const today = dateKey(now)
  const [tab, setTab] = useState<Tab>('Today')
  const [date, select] = useState(today)
  const [dialog, show] = useState<Dialog | null>(null)
  const [info, setInfo] = useState('')
  const [rescueNote, setRescueNote] = useState('')

  const timeout = useRef<number>(0)
  const status = current(data, now)
  useEffect(() => setRescueNote(''), [today, data.dates, status.scheduled?.id, tab])
  const close = () => show(null)
  const update = (patch: Partial<Data>) => setData((d) => ({ ...d, ...patch }))
  const activityId = status.session
    ? 'session-' + status.session.end
    : status.scheduled
      ? today + status.scheduled.id + String(data.done[today]?.includes(status.scheduled.id) ?? false)
      : 'gap-' + Number(status.start)
  const mixer = useSound(data.sound, (sound) => update({ sound }), +status.end, activityId)
  function flash(s: string) {
    clearTimeout(timeout.current)
    setInfo(s)
    timeout.current = window.setTimeout(() => setInfo(''), 3800)
  }
  useReminders(data, status, flash)
  useEffect(() => {
    if (!externalEdit) return
    // An open editor holds a draft from the old version of the schedule.
    close()
    flash('Plan updated in another tab. Reopen any unfinished edit.')
  }, [externalEdit])
  useEffect(() => {
    document.documentElement.classList.toggle('large', data.large)
    document.documentElement.classList.toggle('system-font', data.systemFont)
  }, [data.large, data.systemFont])
  useEffect(() => {
    if (!data.session) return
    const finish = () => {
      const time = Date.now()
      if (time < data.session!.end) return
      void setData((d) => finishTimer(d, time))
      flash('Session finished. Your plan has resumed.')
    }
    const delay = data.session.end - Date.now()
    if (delay <= 0) return finish()
    const timer = window.setTimeout(finish, Math.min(delay, 2147483647))
    return () => clearTimeout(timer)
  }, [data.session, status.session])
  useEffect(() => {
    if (dialog?.name !== 'expand') return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [dialog])
  function go(page: Tab, day = today) {
    setTab(page)
    select(day)
    close()
    setInfo('')
    window.scrollTo(0, 0)
  }
  function toggle(day: string, id: string) {
    const done = data.done[day] ?? []
    update({
      done: { ...data.done, [day]: done.includes(id) ? done.filter((i) => i !== id) : [...done, id] },
    })
  }
  async function save(t: EditTarget, blocks: Block[] | null) {
    let ok = false
    if (t.date) {
      const dates = { ...data.dates }
      if (blocks) dates[t.date] = blocks
      else delete dates[t.date]
      const hours = { ...data.hours }
      if (!blocks) delete hours[t.date]
      ok = await update({ dates, hours, rescue: data.rescue?.day === t.date ? undefined : data.rescue })
    } else if (t.repeat !== undefined && blocks) {
      ok = await setData(updateRoutine(data, today, t.repeat, blocks))
    }
    close()
    flash(
      ok
        ? t.date
          ? 'Plan updated'
          : 'Weekly routine updated'
        : 'Edit is temporary. Back up in Settings.',
    )
  }
  function windowChange(w?: WindowRule, old?: WindowRule) {
    const windows = old ? data.windows.filter((x) => x.id !== old.id) : data.windows.slice()
    if (w) windows.splice(old ? data.windows.indexOf(old) : windows.length, 0, w)
    update({ windows })
    close()
  }
  function end() {
    update({ session: null })
    close()
    flash('Your plan has resumed.')
  }
  function rescue(undo: boolean) {
    if (undo) {
      void setData((d) => undoRescue(d, today))
      flash('Your original day is back.')
      return
    }
    const result = rescueDay(data, new Date())
    if (result.data === data) return setRescueNote(result.message)
    void setData(result.data)
    window.scrollTo(0, 0)
  }
  function startSession(kind: Kind, n: number, sound: boolean, source?: Block) {
    const now = new Date()
    const session = startTimer(kind, n, now, source)
    if (!session || (source && current(data, now).activeBlock?.id !== source.id)) return
    if (kind === 'focus') mixer.startSprint(session.end, sound)
    update({ session })
    close()
    window.scrollTo(0, 0)
  }
  const sprint = () => startSession('focus', sprintLimit, data.sound.withSprints, status.activeBlock)
  const plan = () => show({ name: 'planner' })
  const edit = (target: EditTarget) => show({ name: 'block', target })
  const scheduleProps = { data, today, edit, save }
  const settingsProps = { data, update, close }
  const reminders = () => show({ name: 'reminders' })
  const announcement = data.banner && (
    <span className="sr-only" aria-live="polite" aria-atomic="true">
      {status.title + (status.offline && status.title !== 'No phone' ? '. No phone.' : '.')}
    </span>
  )
  if (dialog?.name === 'expand')
    return (
      <>
        {announcement}
        <Banner {...{ status, show, end, mixer, sprint, close }} full />
      </>
    )
  return (
    <>
      {announcement}
      <Header mixer={mixer} tab={tab} go={go} show={show} notices={data.notices} />
      {data.banner && <CompactBanner key={tab} status={status} show={show} tab={tab} />}
      <main className="container">
        {error && (
          <p role="alert" className="hint">
            {error}
          </p>
        )}
        {tab === 'Today' && (
          <Today
            key={today}
            {...{ data, status, today, show, update, toggle, end, mixer, sprint, rescue, rescueNote }}
            dayView={(d) => go('Week', d)}
          />
        )}
        {tab === 'Week' && (
          <Week
            {...scheduleProps}
            day={date}
            currentId={status.activeBlock?.id}
            select={select}
            plan={plan}
            toggle={(id) => toggle(date, id)}
          />
        )}
        {tab === 'Routines' && (
          <Routines
            {...scheduleProps}
            rule={(entry) => show({ name: 'window', entry })}
            change={(w) => windowChange(w, w)}
            now={now}
          />
        )}
        {tab === 'Insights' && (
          <Insights data={data} today={today} log={(day) => show({ name: 'log', day })} />
        )}
      </main>
      {dialog?.name === 'settings' && (
        <Settings
          {...settingsProps}
          offlineStatus={offlineStatus}
          replace={async (d) => {
            if (!(await replace(d))) return false
            mixer.stop()
            flash('Backup restored')
            return true
          }}
          reminders={reminders}
        />
      )}
      {dialog?.name === 'sound' && <SoundPanel mixer={mixer} scene={status.scene} close={close} />}
      {dialog?.name === 'reminders' && (
        <Reminders {...settingsProps} widget={() => show({ name: 'widget' })} />
      )}
      {dialog?.name === 'widget' && <WidgetSetup data={data} close={close} />}
      {dialog?.name === 'planner' && (
        <Planner
          data={data}
          today={today}
          close={close}
          apply={async (d, start) => {
            void navigator.storage?.persist?.().catch(() => false)
            const ok = await setData(d)
            go('Week', start)
            flash(ok ? 'Your week is planned' : 'Week is temporary. Back up in Settings.')
          }}
        />
      )}
      {dialog?.name === 'block' && (
        <BlockEditor
          scope={
            dialog.target.date
              ? shortDate(dialog.target.date) + ' only'
              : 'Weekly routine · ' + weekdays[dialog.target.repeat!]
          }
          block={dialog.target.block}
          blocks={
            dialog.target.date ? getDay(data, dialog.target.date) : data.routine[dialog.target.repeat!]
          }
          save={(bs) => save(dialog.target, bs)}
          close={close}
        />
      )}
      {dialog?.name === 'window' && (
        <WindowEditor entry={dialog.entry} save={(w) => windowChange(w, dialog.entry)} close={close} />
      )}
      {dialog?.name === 'log' && (
        <UsageLog
          day={dialog.day}
          value={data.usage[dialog.day]}
          outside={data.outside?.[dialog.day]}
          save={(u, minutesOutside) => {
            const usage = { ...data.usage }
            const outside = { ...data.outside }
            if (minutesOutside !== undefined) outside[dialog.day] = minutesOutside
            else delete outside[dialog.day]
            if (u) usage[dialog.day] = u
            else delete usage[dialog.day]
            update({ usage, outside })
            close()
          }}
          close={close}
        />
      )}
      {dialog?.name === 'quick' && (
        <Start
          {...dialog}
          active={!!status.session}
          close={close}
          mixer={mixer}
          start={(n, sound) => startSession(dialog.kind, n, sound)}
        />
      )}
      {dialog?.name === 'status' && (
        <Modal title={status.title} close={close}>
          <div className="stack">
            <p>
              {clock(minutes(status.start))} – {clock(minutes(status.end))} · {duration(status.left)}{' '}
              left
            </p>
            {status.offline && (
              <p className="hint">
                <SmartphoneOff size={16} /> No phone ·{' '}
                {status.activeWindows.map((w) => w.title).join(', ') || 'For this activity'}
              </p>
            )}
            {status.session ? (
              <button className="outline" onClick={end}>
                End session
              </button>
            ) : (
              status.scheduled && (
                <>
                  <button
                    className="outline"
                    onClick={() => edit({ date: today, block: status.scheduled })}
                  >
                    <Pencil size={17} />
                    Edit block
                  </button>
                  <button
                    className="outline"
                    onClick={() => {
                      toggle(today, status.scheduled!.id)
                      close()
                    }}
                  >
                    <Check size={18} />
                    {data.done[today]?.includes(status.scheduled.id)
                      ? 'Undo completion'
                      : 'Mark as done'}
                  </button>
                </>
              )
            )}
            <button className="outline" onClick={reminders}>
              <Settings2 size={17} />
              Banner & reminders
            </button>
            <button
              className="text-button"
              onClick={() => {
                update({ banner: false, notices: false })
                void closeNotice().catch(() => {})
                close()
              }}
            >
              <EyeOff size={18} />
              Hide banner and silence alerts
            </button>
          </div>
        </Modal>
      )}
      {info && (
        <div role="status" className="toast">
          {info}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
