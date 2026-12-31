import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import {
  Bell,
  CalendarDays,
  ChartNoAxesColumn,
  Ellipsis,
  Repeat2,
  Settings as Gear,
  Sun,
} from 'lucide-react'
import {
  clock,
  minutes,
  current,
  finishTimer,
  getDay,
  isDecision,
  sprintLimit,
  dateKey,
  duration,
  type Block,
  type Data,
  type Kind,
  type WindowRule,
} from './model'
import { useClock, useDevice, useOffline, useReminders } from './device'
import { SmartphoneOff } from './shared'
import { SoundButton, useSound, type Mixer } from './sound/player'
import { Routines, Week, type EditTarget } from './planning'
import { Insights, Recovery } from './options'
import { undoRescue } from './rescue'
import { useEasyDay } from './easy'
import { EasyMentor } from './easy-mentor'
import { Decide } from './decide'
import { isMentorAction } from './mentor'
import { toggleDone } from './insights'
import { beginTimer, changeWindow, editSchedule } from './commands'
import { openPlan, type Saved } from './storage'
import '@fontsource-variable/dm-sans'
import './style.css'
import { usePlayerLabel, useWidgetExport } from './lockscreen/preferences'
import { Dialogs, type Dialog } from './dialogs'
import { Today, Banner } from './today'
import type { TaskDay } from './recurrence'

type Live = ReturnType<typeof current>
const tabs = [
  ['Today', Sun],
  ['Week', CalendarDays],
  ['Routines', Repeat2],
  ['Insights', ChartNoAxesColumn],
] as const
type Tab = (typeof tabs)[number][0]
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
  const last = useWidgetExport()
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
            {(last?.changed || last?.expired) && (
              <i className="widget-change" title="Refresh your iPhone plan" />
            )}
          </button>
          <button className="icon-btn" aria-label="Settings" onClick={() => show({ name: 'settings' })}>
            <Gear size={21} />
          </button>
        </div>
      </div>
    </header>
  )
}

function CompactBanner({ status, show, tab }: { status: Live; show: (d: Dialog) => void; tab: Tab }) {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const hero = document.querySelector('.hero .labels')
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

function App() {
  const offline = useOffline()
  const [initial] = useState(() => {
    try {
      return openPlan(localStorage)
    } catch {
      return null
    }
  })
  return initial ? <PlannerApp initial={initial} offline={offline} /> : <Recovery />
}
function PlannerApp({ initial, offline }: { initial: Saved; offline: ReturnType<typeof useOffline> }) {
  const { data, setData, error, replace, externalEdit, canReload } = useDevice(initial)
  const now = useClock()
  const today = dateKey(now)
  const [tab, setTab] = useState<Tab>('Today')
  const [date, select] = useState(today)
  const [dialog, show] = useState<Dialog | null>(null)
  const [info, setInfo] = useState('')

  const timeout = useRef<number>(0)
  const easy = useEasyDay(data, now, flash)
  const status = current(easy.view, now)
  const close = () => show(null)
  const update = (patch: Partial<Data>) => setData((d) => ({ ...d, ...patch }))
  const activityId = status.session
    ? 'session-' + status.session.start
    : status.scheduled
      ? today + status.scheduled.id + String(data.done[today]?.includes(status.scheduled.id) ?? false)
      : 'gap-' + Number(status.start)
  const player = usePlayerLabel()
  const label =
    player.enabled && data.banner
      ? {
          title: status.title,
          detail:
            'Until ' +
            clock(minutes(status.end)) +
            (status.offline && status.title !== 'No phone'
              ? ' · No phone' + (status.phoneEnd ? ' to ' + clock(minutes(status.phoneEnd)) : '')
              : ''),
        }
      : undefined
  const mixer = useSound(data.sound, (sound) => update({ sound }), +status.end, activityId, label)
  useEffect(() => {
    if (!offline.updateReady || dialog || error || mixer.started || data.session) return
    const timer = window.setInterval(() => {
      if (document.hidden || !canReload()) return
      clearInterval(timer)
      window.location.reload()
    }, 500)
    return () => clearInterval(timer)
  }, [offline.updateReady, dialog, error, mixer.started, data.session, canReload])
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
    const source = status.session?.source
    const planned =
      day === today &&
      (isDecision(source) && source.id === id ? source : easy.mentor?.actions.find((b) => b.id === id))
    void setData((d) => toggleDone(d, day, id, planned || undefined))
  }
  async function save(t: EditTarget, blocks: Block[] | null) {
    const ok = await setData((d) => editSchedule(d, today, t, blocks))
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
    void setData((d) => changeWindow(d, w, old))
    close()
  }
  function end() {
    update({ session: null })
    close()
    flash('Your plan has resumed.')
  }
  function undoTodayRescue() {
    void setData((d) => undoRescue(d, today))
    flash('Your original day is back.')
  }
  function startSession(kind: Kind, n: number, sound: boolean, source?: Block) {
    const now = new Date()
    const session = beginTimer(easy.view, kind, n, now, source)
    if (!session) {
      close()
      flash('Your plan changed. Check the current activity.')
      return
    }
    if (kind === 'focus') mixer.startSprint(session.end, sound, session.start)
    update({ session })
    close()
    window.scrollTo(0, 0)
  }
  const sprint = () => {
    const source = status.activeBlock
    if (source) startSession(source.kind, sprintLimit, data.sound.withSprints, source)
  }
  const shortBreak = () => {
    const now = new Date()
    const live = current(easy.view, now)
    if (!live.activeBlock && !live.session && +live.end - +now >= 5 * 60000)
      startSession(live.evening ? 'read' : 'walk', 5, false)
  }
  const plan = () => show({ name: 'planner' })
  const edit = (target: EditTarget) => {
    if (target.block && isMentorAction(target.block)) return
    // The short slot on Today is a temporary time limit, never an editor default.
    if (easy.active && target.date === today && target.block) {
      const block = getDay(data, today).find((b) => b.id === target.block!.id)
      if (!block) return
      show({ name: 'block', target: { ...target, block } })
    } else show({ name: 'block', target })
  }
  const library = (target: EditTarget) => show({ name: 'library', target })
  const selectTasks = (day: TaskDay) => show({ name: 'select-tasks', day })
  const scheduleProps = { data, today, edit, save, library, selectTasks }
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
            {...{
              data,
              status,
              today,
              now,
              show,
              update,
              toggle,
              end,
              mixer,
              sprint,
              undoTodayRescue,
              shortBreak,
              easy,
              edit,
            }}
            dayView={(d) => go('Week', d)}
          />
        )}
        {tab === 'Week' && (
          <Week
            {...scheduleProps}
            easy={easy.active ? easy.view : undefined}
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
            clear={() => show({ name: 'clear' })}
            endMonthly={(target) => show({ name: 'delete', target, seriesOnly: true })}
            rule={(entry) => show({ name: 'window', entry })}
            change={(w) => windowChange(w, w)}
            now={now}
          />
        )}
        {tab === 'Insights' && (
          <Insights data={data} today={today} log={(day) => show({ name: 'log', day })} />
        )}
      </main>
      {dialog?.name === 'mentor' && (
        <EasyMentor
          data={data}
          existing={easy.mentor}
          close={close}
          save={(proposal) => {
            if (proposal.day !== dateKey(new Date())) {
              close()
              flash('A new day has started. Open Easy mode again.')
              return
            }
            easy.change(proposal)
            close()
            window.scrollTo(0, 0)
          }}
        />
      )}
      {dialog?.name === 'decide' && (
        <Decide
          data={easy.view}
          now={now}
          close={close}
          start={(block) =>
            startSession(block.kind, block.end - block.start, data.sound.withSprints, block)
          }
        />
      )}
      {dialog && dialog.name !== 'mentor' && dialog.name !== 'decide' && (
        <Dialogs
          {...{
            dialog,
            liveData: easy.view,
            show,
            close,
            data,
            setData,
            replace: async (plan, selective) => {
              const restored = await replace(plan, selective)
              if (restored && !selective) easy.change()
              return restored
            },
            update,
            offlineStatus: offline.updateReady
              ? 'Update ready. Finish editing and stop any session or audio to update.'
              : offline.status,
            mixer,
            flash,
            status,
            today,
            save,
            toggle,
            edit,
            windowChange,
            startSession,
            end,
          }}
          openWeek={(d) => go('Week', d)}
        />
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
