import { useEffect, useState } from 'react'
import { clock, minutes } from '../model'

// Only this number ticks. Recalculate from the deadline so suspending the
// app, changing tabs or throttling background timers cannot slow the clock.
export function Countdown({ until }: { until: Date }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 1000)
    return () => window.clearInterval(timer)
  }, [])
  const left = Math.max(0, Math.ceil((+until - Date.now()) / 1000))
  const hours = Math.floor(left / 3600)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    <time
      role="timer"
      aria-live="off"
      className="phone-countdown"
      aria-label={'Phone-free until ' + clock(minutes(until))}
      dateTime={until.toISOString()}
    >
      {hours ? hours + ':' : ''}
      {pad(Math.floor(left / 60) % 60)}:{pad(left % 60)}
    </time>
  )
}
