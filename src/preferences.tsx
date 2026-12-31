import { BicepsFlexed, Utensils, Moon, ChevronDown } from 'lucide-react'
import { clock, everyDay, parseTime, weekdays, type Prefs, type WeekChoices } from './model'
import { DayPicker } from './shared'
import './routines.css'

export const flipDay = (days: number[], i: number) =>
  days.includes(i) ? days.filter((d) => d !== i) : [...days, i].sort()
type Gym = NonNullable<WeekChoices['gym']>

export function gymConflicts(p: Prefs) {
  const gym = p.week?.gym
  if (!gym || !p.gym) return []
  return gym.days.filter((i) => {
    const start = gym.times[i] ?? gym.time
    return start < p.wake || start + gym.length > p.bed
  })
}
export function WeekPreferences({ p, set }: { p: Prefs; set: (p: Prefs) => void }) {
  const week = p.week ?? {}
  const gym: Gym = week.gym ?? {
    days: p.gym ? [0, 2, 4, 5, 6] : [],
    time: Math.min(p.bed - 60, Math.max(p.wake, 1020)),
    length: 60,
    times: everyDay.map(() => null),
  }
  const errors = gymConflicts(p)
  const updateGym = (patch: Partial<Gym>) => {
    const next = { ...gym, ...patch }
    set({ ...p, gym: !!next.days.length, week: { ...week, gym: next } })
  }
  return (
    <div className="preference-sheet">
      <section role="group" aria-label="Gym days">
        <div className="row">
          <h3>
            <BicepsFlexed size={18} /> Gym days
          </h3>
          <button
            className="text-button"
            onClick={() => updateGym({ days: gym.days.length ? [] : [0, 2, 4] })}
          >
            {gym.days.length ? 'No gym' : 'Mon, Wed, Fri'}
          </button>
        </div>
        <DayPicker values={gym.days} select={(i) => updateGym({ days: flipDay(gym.days, i) })} />
        {!!gym.days.length && (
          <>
            {!week.gym && (
              <p>Gym follows the day’s schedule. Change a gym setting to use these times instead.</p>
            )}
            <div className="pair">
              <label>
                Gym starts
                <input
                  type="time"
                  value={clock(gym.time)}
                  onChange={(e) => {
                    if (e.target.value) updateGym({ time: parseTime(e.target.value) })
                  }}
                />
              </label>
              <label>
                Gym length
                <select
                  value={gym.length}
                  onChange={(e) => updateGym({ length: Number(e.target.value) })}
                >
                  {[15, 30, 45, 60, 75, 90, 120].map((n) => (
                    <option key={n} value={n}>
                      {n} min
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <details>
              <summary>
                Different times by day <ChevronDown size={16} />
              </summary>
              {gym.days.map((i) => (
                <div key={i} className="row gym-time">
                  <label>
                    {weekdays[i]}
                    <input
                      aria-label={weekdays[i] + ' gym time'}
                      type="time"
                      value={clock(gym.times[i] ?? gym.time)}
                      onChange={(e) => {
                        if (e.target.value)
                          updateGym({
                            times: gym.times.map((t, d) => (d === i ? parseTime(e.target.value) : t)),
                          })
                      }}
                    />
                  </label>
                  {gym.times[i] !== null && (
                    <button
                      className="text-button"
                      onClick={() => updateGym({ times: gym.times.map((t, d) => (d === i ? null : t)) })}
                    >
                      Use default
                    </button>
                  )}
                </div>
              ))}
            </details>
            {errors.length > 0 && (
              <p role="alert">
                {errors.map((i) => weekdays[i]).join(', ')} gym must fit between {clock(p.wake)} and{' '}
                {clock(p.bed)}.
              </p>
            )}
          </>
        )}
      </section>
      {(['lunchOut', 'dinnerOut'] as const).map((key) => {
        const lunch = key === 'lunchOut'
        const days = week[key] ?? (lunch && p.outside ? everyDay : [])
        const label = lunch ? 'Lunch outside' : 'Dinner outside'
        const update = (selected: number[]) =>
          set({
            ...p,
            outside: lunch ? !!selected.length : p.outside,
            week: { ...week, [key]: selected },
          })
        return (
          <section key={key} role="group" aria-label={label}>
            <div className="row">
              <h3>
                {lunch ? <Utensils size={17} /> : <Moon size={17} />} {label}
              </h3>
              <button className="text-button" onClick={() => update(days.length ? [] : everyDay)}>
                {days.length ? 'All at home' : 'All outside'}
              </button>
            </div>
            <DayPicker values={days} select={(i) => update(flipDay(days, i))} />
            <p>
              {!days.length
                ? 'At home every day'
                : days.length === 7
                  ? 'Outside every day'
                  : 'At home on ' +
                    everyDay
                      .filter((i) => !days.includes(i))
                      .map((i) => weekdays[i])
                      .join(', ')}
            </p>
          </section>
        )
      })}
    </div>
  )
}
