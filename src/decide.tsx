import { useRef, useState, useEffect, type FormEvent } from 'react'
import { ArrowRight, Check, ChevronLeft, Clock3, Play, Plus, RotateCw, X } from 'lucide-react'
import { clock, duration, minutes, type Block, type Data } from './model'
import { ActivityIcon, Modal } from './shared'
import {
  decisionBlock,
  decisionCue,
  decisionLength,
  decisionOptions,
  decisionWindow,
  nextQuestion,
  optionKey,
  personalOption,
  rankOptions,
  type Option,
} from './decide-options'
import './decide.css'

type Props = {
  data: Data
  now: Date
  start: (block: Block) => void
  close: () => void
}

function advice(choice: Option, room: number, reason: string) {
  if (choice.length > room) return 'Only commit to the first step for now.'
  if (reason) return reason
  if (choice.source === 'Today') return 'This is already in your plan for today.'
  return 'This fits the time you have.'
}

export function Decide({ data, now, start, close }: Props) {
  const [ideas] = useState(() => decisionOptions(data, now))
  const [chosen, setChosen] = useState<Option[]>([])
  const [draft, setDraft] = useState('')
  const [limit, setLimit] = useState(0)
  const [step, setStep] = useState<'options' | 'question' | 'result'>('options')
  const [previous, setPrevious] = useState<string>()
  const [preferred, setPreferred] = useState<Option[]>([])
  const [ranked, setRanked] = useState<Option[]>([])
  const [reason, setReason] = useState('')
  const [index, setIndex] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const question = nextQuestion(preferred, previous)
  const available = decisionWindow(data, now)
  const options = ideas.filter((item) => item.source !== 'Library')
  const library = ideas.filter((item) => item.source === 'Library')

  useEffect(() => {
    heading.current?.closest('dialog')?.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [step, previous, index])

  function toggle(option: Option) {
    setChosen((current) =>
      current.includes(option) ? current.filter((item) => item !== option) : [...current, option],
    )
  }

  function add(event: FormEvent) {
    event.preventDefault()
    const value = personalOption(draft)
    if (!value.title) return
    const existing = [...ideas, ...chosen].find(
      (item) => optionKey(item.title) === optionKey(value.title),
    )
    if (!existing || !chosen.includes(existing)) toggle(existing ?? value)
    setDraft('')
  }

  function begin(items: Option[], quick: boolean) {
    setPreferred(items)
    setPrevious(undefined)
    setReason('')
    setIndex(0)
    if (quick) setRanked(rankOptions(items, items, room))
    setStep(quick ? 'result' : 'question')
  }

  function answer(matches: Option[], why = '') {
    if (!question) return
    setPreferred(matches)
    if (why) setReason(why)
    if (matches.length < 2 || previous) {
      // Keep the recommendation stable as the live time budget ticks down.
      setRanked(rankOptions(chosen, matches, room))
      setStep('result')
    } else setPrevious(question.title)
  }

  function chip(item: Option) {
    const picked = chosen.includes(item)
    return (
      <button key={item.title} aria-pressed={picked} onClick={() => toggle(item)}>
        {picked && <Check size={15} />}
        {item.title}
      </button>
    )
  }

  // Someone in a meeting or a running sprint can still decide what to
  // do afterwards. Only the timer needs an open slot right now.
  const room = Math.min(available.room ?? Infinity, limit || Infinity)
  const choice = ranked[index]
  const length = choice ? decisionLength(choice, room) : 0
  const suggestions = options.slice(0, 8)
  const extraChoices = chosen.filter((option) => !suggestions.includes(option))
  const fallback = chosen.length ? chosen : suggestions

  return (
    <Modal title="Help me decide" close={close}>
      <div className="decision stack">
        {step === 'options' && (
          <>
            <h3 ref={heading} tabIndex={-1}>
              What are you choosing between?
            </h3>
            <small>
              {available.blocked
                ? 'Choose for later. ' + available.blocked
                : 'Choose two or more, or let me pick one for you.'}
            </small>
            <form className="decision-add" onSubmit={add}>
              <input
                type="text"
                aria-label="Your option"
                placeholder="Add your own option"
                maxLength={50}
                enterKeyHint="done"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button
                className="icon-btn"
                type="submit"
                aria-label="Add option"
                disabled={!draft.trim()}
              >
                <Plus size={20} />
              </button>
            </form>
            {!!extraChoices.length && (
              <div className="chips decision-chips" aria-label="Selected choices" role="group">
                {extraChoices.map((item) => (
                  <button
                    key={item.title}
                    aria-label={'Remove ' + item.title}
                    aria-pressed="true"
                    onClick={() => toggle(item)}
                  >
                    {item.title}
                    <X size={15} />
                  </button>
                ))}
              </div>
            )}
            <div className="chips decision-chips" role="group" aria-label="Suggestions">
              {suggestions.map(chip)}
            </div>
            {options.length > suggestions.length && (
              <details>
                <summary>More ideas</summary>
                <div className="chips decision-chips">{options.slice(suggestions.length).map(chip)}</div>
              </details>
            )}
            {!!library.length && (
              <details>
                <summary>My activities</summary>
                <div className="chips decision-chips">{library.map(chip)}</div>
              </details>
            )}
            <label className="decision-budget">
              Time available
              <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
                <option value="0">
                  {available.end === undefined ? 'Flexible' : 'Until ' + clock(available.end)}
                </option>
                {[10, 15, 30, 60]
                  .filter((n) => n < (available.room ?? Infinity) || n === limit)
                  .map((n) => (
                    <option key={n} value={n}>
                      {duration(n)}
                    </option>
                  ))}
              </select>
            </label>
            <div className="row modal-actions">
              <button
                className="text-button"
                disabled={!!draft.trim()}
                onClick={() => begin(fallback, true)}
              >
                Pick for me
              </button>
              <button
                className="primary"
                disabled={chosen.length < 2 || !!draft.trim()}
                onClick={() => begin(chosen, false)}
              >
                Continue <ArrowRight size={17} />
              </button>
            </div>
          </>
        )}
        {step === 'question' && question && (
          <>
            <h3 ref={heading} tabIndex={-1}>
              {question.title}
            </h3>
            <div className="decision-answers">
              {question.answers.map((item) => (
                <button
                  className="outline"
                  key={item.label}
                  onClick={() => answer(item.matches, item.reason)}
                >
                  {item.label}
                  <ArrowRight size={16} />
                </button>
              ))}
            </div>
            <div className="row modal-actions">
              <button
                className="text-button"
                onClick={() => (previous ? begin(chosen, false) : setStep('options'))}
              >
                <ChevronLeft size={17} /> Back
              </button>
              <button className="text-button" onClick={() => answer(preferred)}>
                {question.skip}
              </button>
            </div>
          </>
        )}
        {step === 'result' && choice && (
          <>
            <div className="decision-result">
              <ActivityIcon kind={choice.kind} title={choice.title} />
              <h3 ref={heading} tabIndex={-1}>
                {choice.title}
              </h3>
              <p>{decisionCue(choice, room)}</p>
              <div className="flex">
                <Clock3 size={16} />
                {length < choice.length ? 'First ' : ''}
                {duration(length)}
                {available.blocked ? ' · For later' : ' · until ' + clock(minutes(now) + length)}
              </div>
            </div>
            <p>
              {available.blocked ?? advice(choice, room, index ? '' : reason)}
              {available.room !== undefined &&
                available.room <= 60 &&
                ' Next up at ' + clock(available.end) + ' · ' + available.boundary}
            </p>
            {available.blocked ? (
              <button className="primary" onClick={close}>
                Back to today
              </button>
            ) : (
              <button
                className="primary"
                onClick={() => {
                  const instant = new Date()
                  const fresh = decisionWindow(data, instant)
                  if (fresh.room) start(decisionBlock(choice, instant, Math.min(fresh.room, room)))
                }}
              >
                <Play size={16} /> Start {length} min
              </button>
            )}
            <div className="row">
              <button className="text-button" onClick={() => setStep('options')}>
                <ChevronLeft size={16} /> Edit options
              </button>
              {ranked.length > 1 && (
                <button className="text-button" onClick={() => setIndex((index + 1) % ranked.length)}>
                  <RotateCw size={16} /> Try another
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
