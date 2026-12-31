import { useState } from 'react'
import { Check, ChevronLeft, Leaf, Pin } from 'lucide-react'
import { clock, dateKey, duration, habits, minutes, type Data } from './model'
import {
  mentorView,
  remaining,
  runningToday,
  requiredKeep,
  suggestDay,
  type Energy,
  type MentorDay,
  type Priority,
} from './mentor'
import { Modal, Toggle } from './shared'
import './routines.css'

const energies = ['Low', 'Okay', 'Good'] as const
const priorities = ['Get moving', 'Finish something', 'Get outside', 'Recharge', 'You decide'] as const
export function EasyMentor({
  data,
  existing,
  save,
  close,
}: {
  data: Data
  existing?: MentorDay
  save: (day: MentorDay) => void
  close: () => void
}) {
  const [step, setStep] = useState(0)
  const [energy, setEnergy] = useState<Energy>('Okay')
  const [priority, setPriority] = useState<Priority>('You decide')
  const [limit, setLimit] = useState(3)
  const [short, setShort] = useState(false)
  const [backStep, setBackStep] = useState(0)
  const [openedDay] = useState(() => dateKey(new Date()))
  // The app clock rerenders this dialog on wake and while it is visible.
  const now = new Date()
  const timer = runningToday(data, now)
  const rows = remaining(data, now)
  const [keep, setKeep] = useState(
    () =>
      existing?.keep ??
      rows
        .filter((b) => !requiredKeep(data, now, b) && ['meal', 'custom'].includes(b.kind))
        .map((b) => b.id),
  )

  function suggest(level: Energy, goal: Priority) {
    setEnergy(level)
    setPriority(goal)
    setLimit(3)
    setShort(false)
    setBackStep(step)
    setStep(3)
  }

  function preview(time: Date) {
    const plan = suggestDay(data, time, keep, energy, priority, limit === 0)
    return {
      ...plan,
      actions: plan.actions
        .slice(0, limit)
        .map((b) => (short ? { ...b, end: Math.min(b.end, b.start + 5) } : b)),
    }
  }

  if (dateKey(now) !== openedDay)
    return (
      <Modal title="Easy mode" close={close}>
        <p>A new day has started. Reopen Easy mode to plan today.</p>
      </Modal>
    )

  const proposal = step === 3 ? preview(now) : undefined
  const agenda = proposal ? remaining(mentorView(data, now, proposal), now) : []
  const first = agenda[0]
  const currentMinute = minutes(now)
  const timerLabel = timer && (timer.source?.title ?? habits[timer.kind][0])
  const timerEnds = timer && clock(minutes(new Date(timer.end)))
  const cue = timer
    ? 'Stay with ' + timerLabel + ' until ' + timerEnds + '.'
    : first && first.start <= currentMinute
      ? first.message || first.title
      : first && 'Next up at ' + clock(first.start) + ' · ' + first.title
  const canSimplify =
    proposal &&
    (proposal.actions.length > 1 || proposal.actions.some((action) => action.end - action.start > 5))
  return (
    <Modal title="Easy mode" close={close}>
      <div className="stack">
        {step === 0 && (
          <>
            <h3>What needs to stay today?</h3>
            {timer && (
              <p>
                {timerLabel} · Timer ends at {timerEnds}
              </p>
            )}
            {!rows.length && !timer && <p>There are no remaining commitments.</p>}
            <div className="mentor-commitments">
              {rows
                .filter((b) => b.pinned || b.id !== timer?.source?.id)
                .map((b) =>
                  requiredKeep(data, now, b) ? (
                    <p className="flex" key={b.id}>
                      <Pin size={16} /> {clock(b.start)} · {b.title} · Kept
                    </p>
                  ) : (
                    <Toggle
                      key={b.id}
                      label={b.title}
                      detail={clock(b.start) + '–' + clock(b.end)}
                      checked={keep.includes(b.id)}
                      change={(selected) =>
                        setKeep((ids) => (selected ? [...ids, b.id] : ids.filter((id) => id !== b.id)))
                      }
                    />
                  ),
                )}
            </div>
            <div className="row modal-actions">
              <button className="text-button" onClick={() => suggest('Okay', 'You decide')}>
                Decide for me
              </button>
              <button className="primary push" onClick={() => setStep(1)}>
                Continue
              </button>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h3>How much energy do you have?</h3>
            {energies.map((value) => (
              <button
                key={value}
                className="outline"
                onClick={() => {
                  setEnergy(value)
                  setStep(2)
                }}
              >
                {value}
              </button>
            ))}
          </>
        )}
        {step === 2 && (
          <>
            <h3>What would make today feel worthwhile?</h3>
            {priorities.map((value) => (
              <button key={value} className="outline" onClick={() => suggest(energy, value)}>
                {value}
              </button>
            ))}
          </>
        )}
        {step === 3 && proposal && (
          <>
            <h3>{proposal.actions.length ? 'Keep today simple' : 'Leave some room today'}</h3>
            {cue && <p>{cue}</p>}
            <ul className="mentor-preview">
              {agenda.map((b) => (
                <li key={b.start}>
                  <strong>
                    {clock(b.start)} · {b.title}
                  </strong>
                  <small>
                    {duration(b.end - Math.max(currentMinute, b.start))}
                    {b.start < currentMinute && ' left'}
                  </small>
                </li>
              ))}
            </ul>
            <div className="row mentor-options">
              {canSimplify && (
                <button
                  className="text-button"
                  onClick={() => {
                    if (proposal.actions.length > 1) setLimit(proposal.actions.length - 1)
                    else setShort(true)
                  }}
                >
                  Make it easier
                </button>
              )}
              {proposal.actions.length > 0 && (
                <button className="text-button" onClick={() => setLimit(0)}>
                  Leave today open
                </button>
              )}
            </div>
          </>
        )}
        {step > 0 && (
          <div className="row modal-actions">
            <button className="text-button" onClick={() => setStep(step === 3 ? backStep : step - 1)}>
              <ChevronLeft size={18} /> Back
            </button>
            {step === 3 && proposal && (
              <button
                className="primary push"
                onClick={() => {
                  const time = new Date()
                  if (dateKey(time) === openedDay) save(preview(time))
                  else close()
                }}
              >
                <Check size={18} /> Use this plan
              </button>
            )}
          </div>
        )}
        {step === 0 && (
          <p className="flex">
            <Leaf size={16} /> Your usual plan returns tomorrow.
          </p>
        )}
      </div>
    </Modal>
  )
}
