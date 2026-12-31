import { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock3,
  Compass,
  Ellipsis,
  Expand,
  Headphones,
  Leaf,
  Wind,
  Minimize2,
  Pin,
  Play,
  Plus,
  Square,
  Undo2,
  Sunrise,
  Moon,
} from 'lucide-react'
import {
  clock,
  duration,
  getDay,
  hoursFor,
  isDecision,
  longDate,
  minutes,
  quick,
  shift,
  shortDate,
  type Data,
  type current,
} from './model'
import { BlockList, LiveTiming, SelectTasksButton, SmartphoneOff } from './shared'
import { SoundButton, type Mixer } from './sound/player'
import { hasAudio, mixName } from './sound/catalog'
import { LibraryButton } from './library'
import { PlanButton, type EditTarget } from './planning'
import type { EasyMode } from './easy'
import { isMentorAction } from './mentor'
import { canUndoRescue } from './rescue'
import type { Dialog } from './dialogs'
import { Countdown } from './lockscreen/Countdown'
import { useCountdown } from './lockscreen/preferences'
import './today.css'

type Live = ReturnType<typeof current>

function FocusTiming({ start, end, left, progress }: Live) {
  return (
    <div className="focus-timing">
      <div className="row">
        <span>
          <Clock3 size={17} /> {clock(minutes(start))} – {clock(minutes(end))}
        </span>
        <strong>{duration(left)} left</strong>
      </div>
      <div className="focus-track" aria-hidden="true">
        <div style={{ width: progress * 100 + '%' }} />
      </div>
    </div>
  )
}

export function Banner({
  status,
  show,
  end,
  full = false,
  mixer,
  sprint,
  close,
  complete,
}: {
  complete?: (id: string) => void
  status: Live
  show: (d: Dialog) => void
  end: () => void
  full?: boolean
  mixer: Mixer
  sprint: () => void
  close?: () => void
}) {
  // Sound suggestions still follow the time of day independently of the artwork.
  const artwork = status.evening ? 'evening' : 'summit'
  const countdown = useCountdown().enabled && status.offline
  const checkable = isDecision(status.session?.source)
    ? status.session.source
    : status.activeBlock?.kind !== 'focus'
      ? status.activeBlock
      : undefined
  return (
    <section className={'hero ' + artwork + (full ? ' immersive' : '')} aria-label="Current activity">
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
          {!countdown && 'Right now'}
          {status.offline && (
            <span className="badge">
              <SmartphoneOff size={16} />
              No phone
            </span>
          )}
          {countdown && <Countdown until={status.phoneEnd ?? status.end} />}
        </div>
        <div key={status.title} className="hero-title">
          <h2 className={status.title.length > 20 ? 'long' : ''}>{status.title}</h2>
          {status.message && <p>{status.message}</p>}
        </div>
        {status.phoneEnd && (
          <div className="phone-deadline">Phone-free until {clock(minutes(status.phoneEnd))}</div>
        )}
        <div className="now-controls">
          {full ? <FocusTiming {...status} /> : <LiveTiming {...status} />}
          {complete && checkable && (
            <button
              className="glass finish-block"
              onClick={() => complete(checkable.id)}
              aria-label={'Complete current activity, ' + status.title}
            >
              <Check size={17} /> Done
            </button>
          )}
        </div>
        {status.activeBlock &&
          (status.activeBlock.kind === 'focus' || isMentorAction(status.activeBlock)) && (
            <div className="sprint-actions">
              <button className="sprint-start" onClick={sprint}>
                <Play size={16} fill="currentColor" /> Start {status.sprintMinutes} min
              </button>
              {status.activeBlock.kind === 'focus' && hasAudio(mixer.mix) && (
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

function DayLine({ data, day, now }: { data: Data; day: string; now?: Date }) {
  const { wake, bed } = hoursFor(data, day)
  const blocks = getDay(data, day)
  const m = now ? minutes(now) : -1
  const nextPin = blocks.find((b) => b.pinned && b.start > m && !data.done[day]?.includes(b.id))
  const position = (t: number) => Math.max(0, Math.min(1, (t - wake) / (bed - wake))) * 100 + '%'
  return (
    <>
      <div
        className="dayline"
        role="img"
        aria-label={
          'Wake at ' + clock(wake) + (now ? ', now ' + clock(m) : '') + ', bed at ' + clock(bed)
        }
      >
        <Sunrise size={16} /> {clock(wake)}
        <div className="day-track">
          {blocks
            .filter((b) => b.start < bed && b.end > wake)
            .map((b) => (
              <i
                key={b.id}
                className={
                  b.end <= m || data.done[day]?.includes(b.id)
                    ? 'past'
                    : b.start <= m
                      ? 'present'
                      : b.pinned
                        ? 'fixed'
                        : ''
                }
                style={{ left: position(b.start), right: 'calc(100% - ' + position(b.end) + ')' }}
              />
            ))}
          {m >= wake && m < bed && <b style={{ left: position(m) }} />}
        </div>
        {clock(bed)} <Moon size={14} />
      </div>
      {nextPin && (
        <div className="next-pin">
          <Pin size={14} /> Next pin · {clock(nextPin.start)} · {nextPin.title}
        </div>
      )}
    </>
  )
}

export function Today({
  data,
  status,
  today,
  now,
  show,
  dayView,
  undoTodayRescue,
  shortBreak,
  easy,
  edit,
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
  now: Date
  show: (d: Dialog) => void
  dayView: (d: string) => void
  undoTodayRescue: () => void
  shortBreak: () => void
  easy: EasyMode
  edit: (target: EditTarget) => void
  update: (d: Partial<Data>) => void
  toggle: (day: string, id: string) => void
  end: () => void
}) {
  const [expandedDay, expand] = useState<string>()
  const day = expandedDay ?? (status.upcoming.length ? status.nextDay : today)
  const undo = canUndoRescue(data, today)
  const decide = (
    <button className="text-button decide-entry" onClick={() => show({ name: 'decide' })}>
      <Compass size={18} /> Help me decide
    </button>
  )
  const essentials = easy.active ? getDay(easy.view, today).filter((b) => b.end > minutes(now)) : []
  const all = !!expandedDay
  const list = all ? getDay(data, day) : status.upcoming.slice(0, 5)
  return (
    <>
      <div className="row page-title">
        <div className="heading">
          <h1>Today</h1>
          <span>{longDate(today)}</span>
        </div>
        {easy.active ? (
          <button className="outline plan-button" onClick={() => easy.change()}>
            <Undo2 size={16} /> Exit easy mode
          </button>
        ) : (
          <PlanButton plan={() => show({ name: 'planner' })} />
        )}
      </div>
      <div className="today-layout">
        <div className="current-column">
          {data.banner ? (
            <Banner {...{ status, show, end, mixer, sprint }} complete={(id) => toggle(today, id)} />
          ) : (
            <div className="row panel paused">
              {status.session && (
                <strong>
                  {status.title} · {duration(status.left)} left
                </strong>
              )}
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
          {easy.active ? (
            <div className="easy-strip">
              <div className="flex" role="status">
                <Leaf size={18} />
                <strong>
                  Easy mode<small>Today only</small>
                </strong>
              </div>
              <button className="text-button" onClick={() => show({ name: 'mentor' })}>
                Replan today
              </button>
              {decide}
            </div>
          ) : (
            <div className="reset-strip">
              <button
                className="text-button easy-entry"
                onClick={() => {
                  expand(undefined)
                  show({ name: 'mentor' })
                }}
              >
                <Leaf size={17} /> Easy mode
              </button>
              {decide}
              {undo && (
                <button className="text-button" onClick={undoTodayRescue}>
                  <Undo2 size={17} /> Undo rescue
                </button>
              )}
            </div>
          )}
          {!status.activeBlock &&
            !status.session &&
            +status.end - +now >= 5 * 60000 &&
            minutes(now) >= hoursFor(data, today).wake &&
            minutes(now) < hoursFor(data, today).bed && (
              <button className="text-button gap-action" onClick={shortBreak}>
                <Play size={16} /> {status.evening ? 'Read for 5 min' : 'Take a 5 min walk'}
              </button>
            )}
        </div>
        {easy.active ? (
          <section className="agenda easy-agenda">
            <h2>{essentials.length ? 'Your easy plan' : 'The rest of today is open'}</h2>
            {essentials.length ? (
              <BlockList
                blocks={essentials}
                done={data.done[today]}
                currentId={status.activeBlock?.id}
                toggle={(id) => toggle(today, id)}
                canEdit={(block) => !isMentorAction(block)}
                edit={(block) => edit({ date: today, block })}
              />
            ) : (
              <div className="open-day">
                <Wind size={27} strokeWidth={1.6} />
                <p>
                  {status.evening
                    ? 'Let the day wind down. Put your phone away and pick up a book.'
                    : 'Nothing to catch up on. Put the phone down and enjoy a little time outside.'}
                </p>
              </div>
            )}
            <p className="easy-caption">
              Your usual plan returns tomorrow. Pins, phone-free time and bedtime stay in place.
            </p>
          </section>
        ) : (
          <section className="agenda">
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
            <DayLine data={data} day={day} now={day === today ? now : undefined} />
            <BlockList
              blocks={list}
              currentId={day === today ? status.activeBlock?.id : undefined}
              resumeAt={all ? undefined : status.resumeAt}
              done={data.done[day]}
              toggle={(id) => toggle(day, id)}
              edit={(block) => edit({ date: day, block })}
            />
            <div className="row list-foot">
              <button
                className="text-button"
                onClick={() => show({ name: 'block', target: { date: day } })}
              >
                <Plus size={17} />
                Add block
              </button>
              <SelectTasksButton open={() => show({ name: 'select-tasks', day })} />
              <button className="text-button" onClick={() => dayView(day)}>
                Edit schedule
                <ChevronRight size={16} />
              </button>
            </div>
          </section>
        )}
      </div>
      {!easy.active && (
        <section className="quick">
          <div className="row section-heading">
            <h2>Quick start</h2>
            <LibraryButton open={() => show({ name: 'library', target: { date: today } })} />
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
      )}
    </>
  )
}
