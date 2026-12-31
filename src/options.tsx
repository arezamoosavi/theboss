import { useEffect, useRef, useState } from 'react'
import {
  BellRing,
  BookOpen,
  Crosshair,
  Timer,
  Trees,
  CalendarDays,
  ChevronRight,
  Download,
  LockKeyhole,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { current, dateKey, duration, shortDate, weekday, weekdays, type Data, type Usage } from './model'
import { buildId, calendar, closeNotice, download, showNotice } from './device'
import {
  beforeUpdateKey,
  history,
  modernKey,
  patternKey,
  libraryKey,
  plannerKey,
  key,
  previousKey,
  protectedKey,
  recoverPlan,
  restore,
  withPlanLock,
} from './storage'
import { useCountdown, useWidgetExport } from './lockscreen/preferences'
import { encode } from './compat'
import { restoreSchedule } from './commands'
import { appHistory, appNameKey, weekSummary } from './insights'
import { Modal, Toggle, SmartphoneOff } from './shared'
type SettingsProps = { data: Data; update: (d: Partial<Data>) => void; close: () => void }
export function Settings({
  data,
  update,
  close,
  replace,
  reminders,
  offlineStatus,
  clear,
}: SettingsProps & {
  clear: () => void
  replace: (d: Data, selective?: boolean) => Promise<boolean>
  reminders: () => void
  offlineStatus: string
}) {
  return (
    <Modal title="Settings" close={close}>
      <div className="stack">
        <button className="row link-row" onClick={reminders}>
          Banner & reminders
          <ChevronRight size={18} />
        </button>
        <Toggle label="Larger text" checked={data.large} change={(large) => update({ large })} />
        <Toggle
          label="Use system font"
          checked={data.systemFont}
          change={(systemFont) => update({ systemFont })}
        />
        <div className="rule-line" />
        <h3>Install on iPhone</h3>
        {offlineStatus && <p className="hint">{offlineStatus}</p>}
        <p>
          In Safari, tap Share, choose Add to Home Screen, leave Open as Web App on and tap Add. Plan
          from the installed app so your data stays in one place.
        </p>
        <h3 className="flex">
          <LockKeyhole size={18} /> Your data
        </h3>
        <p>
          Your plan stays in this browser or installed app. Clearing its data or deleting it can erase
          your plan. Save a backup to On My iPhone to keep a private copy.
        </p>
        <Backups present={data} raw={encode(data)} replace={replace} close={close} />
        <button className="text-button danger" onClick={clear}>
          <Trash2 size={16} /> Clear all schedules
        </button>
        <p className="hint">Build {buildId() ?? 'development'}</p>
      </div>
    </Modal>
  )
}
function readCopy(name: string) {
  try {
    return localStorage.getItem(name)
  } catch {
    return null
  }
}

function Backups({
  raw,
  present,
  mirrors,
  replace,
  close,
}: {
  raw: string | null
  present?: Data
  mirrors?: { legacy: string | null; modern: string | null }
  replace: (d: Data, selective?: boolean) => Promise<boolean>
  close: () => void
}) {
  const [copies] = useState(() => [
    {
      label: 'Before last update',
      action: 'Use pre-update copy',
      name: 'before-update',
      raw: readCopy(beforeUpdateKey),
    },
    {
      label: 'Previous plan',
      action: 'Use previous copy',
      name: 'previous',
      raw: readCopy(previousKey),
    },
  ])
  const [scope, setScope] = useState('all')
  const [fallback] = useState(() => {
    if (!mirrors) return null
    for (const raw of [mirrors.modern, mirrors.legacy]) {
      if (!raw) continue
      try {
        restore(raw)
        return raw
      } catch {}
    }
    return null
  })
  const [edits] = useState(() => {
    try {
      return history(localStorage).filter((e) => e.raw !== copies[1].raw)
    } catch {
      return []
    }
  })
  const [protectedCopy] = useState(() => readCopy(protectedKey))
  const [busy, setBusy] = useState(false)
  const [backup, setBackup] = useState<{ data: Data; label: string }>()
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const confirmation = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (backup || error) confirmation.current?.scrollIntoView({ block: 'nearest' })
  }, [backup, error])
  async function load(f?: File, label = f?.name ?? 'Backup') {
    if (!f) return
    setBackup(undefined)
    setScope('all')
    try {
      if (f.size > 10000000) throw Error()
      setBackup({ data: restore(await f.text()), label })
      setError('')
    } catch {
      setError('Choose a valid Daymark JSON backup under 10 MB. Your plan hasn’t changed.')
    }
  }
  return (
    <>
      <div className="pair">
        <button
          className="outline"
          disabled={raw === null}
          onClick={() => download('Daymark-' + dateKey(new Date()) + '.json', raw!, 'application/json')}
        >
          <Download size={17} />
          Back up
        </button>
        <button className="outline" onClick={() => file.current?.click()}>
          <Upload size={17} />
          Restore
        </button>
      </div>
      <input
        hidden
        ref={file}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          load(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {fallback && (
        <button
          className="outline"
          onClick={() => load(new File([fallback], 'saved-plan.json'), 'Readable local copy')}
        >
          Review readable local copy
        </button>
      )}
      {copies.map(
        (copy) =>
          copy.raw !== null && (
            <details key={copy.name}>
              <summary>{copy.label}</summary>
              <p>
                {copy.name === 'previous'
                  ? 'Saved before your last schedule edit or restore.'
                  : 'Saved when this device first opened the latest build.'}{' '}
                This copy stays on this device.
              </p>
              <div className="pair">
                <button
                  className="outline"
                  onClick={() =>
                    download('Daymark-' + copy.name + '.json', copy.raw!, 'application/json')
                  }
                >
                  Download copy
                </button>
                <button
                  className="outline"
                  onClick={() => load(new File([copy.raw!], copy.name + '.json'), copy.label)}
                >
                  {copy.action}
                </button>
              </div>
            </details>
          ),
      )}
      {edits.length > 0 && (
        <details>
          <summary>Earlier plans · {edits.length}</summary>
          <p>Choose a copy to preview. Up to five recent changes stay on this device.</p>
          {edits.map(({ raw, at }, i) => {
            const label = new Date(at).toLocaleString(undefined, {
              dateStyle: 'medium',
              timeStyle: 'medium',
            })
            return (
              <button
                key={i}
                className="row link-row"
                onClick={() => load(new File([raw], 'plan.json'), label)}
              >
                {label}
                <ChevronRight size={16} />
              </button>
            )
          })}
        </details>
      )}
      {protectedCopy !== null && (
        <button
          className="text-button"
          onClick={() => download('Daymark-original.json', protectedCopy, 'application/json')}
        >
          Download protected original
        </button>
      )}
      {(backup || error) && (
        <div ref={confirmation} className="stack">
          {error && <p role="alert">{error}</p>}
          {backup && (
            <>
              <p className="hint">
                <strong>{backup.label}</strong>
                <br />
                {backup.data.routine.flat().length} weekly blocks ·{' '}
                {Object.keys(backup.data.dates).length} custom dates · {backup.data.library?.length ?? 0}{' '}
                saved activities
              </p>
              {present && (
                <label>
                  What to restore
                  <select value={scope} disabled={busy} onChange={(e) => setScope(e.target.value)}>
                    <option value="all">Everything</option>
                    <option value="library">Activity library only</option>
                    <option value="schedule">Schedule from today onward</option>
                    <option value="today">Today only</option>
                    {weekdays.map((day, i) => (
                      <option key={day} value={i}>
                        {day} routine only
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p>
                {scope === 'all'
                  ? 'This replaces your plan, saved activities, settings and Insights on this device. Device alerts will turn off.'
                  : scope === 'library'
                    ? 'Replace your saved activities with this copy. Your schedule and the built-in activities stay the same.'
                    : scope === 'schedule'
                      ? 'Replace upcoming dates, routines, hours and phone rules. Keep settings, checkmarks and Insights.'
                      : scope === 'today'
                        ? 'Restore today’s activities and hours. Keep your routine, phone rules and Insights.'
                        : 'Restore only the repeating routine. Date-specific changes, phone rules and Insights stay as they are.'}
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  const selective = !!present && scope !== 'all'
                  const ok = await replace(
                    selective
                      ? restoreSchedule(present, backup.data, dateKey(new Date()), scope)
                      : backup.data,
                    selective,
                  )
                  setBusy(false)
                  if (ok) close()
                  else
                    setError(
                      'Couldn’t save the backup. Your plan hasn’t changed. Check device storage and try again.',
                    )
                }}
              >
                {error
                  ? 'Retry restore'
                  : scope === 'all'
                    ? 'Replace with backup'
                    : scope === 'library'
                      ? 'Restore activity library'
                      : 'Restore selected schedule'}
              </button>
            </>
          )}
        </div>
      )}
    </>
  )
}

export function Recovery() {
  const [original] = useState(() => readCopy(key))
  const [modern] = useState(() => readCopy(modernKey))
  const [patterns] = useState(() => readCopy(patternKey))
  const [library] = useState(() => readCopy(libraryKey))
  const [planner] = useState(() => readCopy(plannerKey))
  const reload = () => window.location.reload()
  return (
    <main className="container">
      <div className="page-title row">
        <h1>Daymark</h1>
      </div>
      <section className="panel stack recovery">
        <h2>Check your saved plan</h2>
        <p role="alert">
          This version can’t open your plan. Automatic saving is off. Your stored data hasn’t been
          replaced.
        </p>
        <p>
          Reopen the latest version on the same device. If needed, download the original first, then
          choose a backup to restore.
        </p>
        <button className="primary" onClick={reload}>
          Try again
        </button>
        <Backups
          raw={
            modern === null && patterns === null && library === null && planner === null
              ? original
              : JSON.stringify({
                  legacy: original,
                  modern,
                  patterns,
                  library,
                  ...(planner !== null && { planner }),
                })
          }
          mirrors={{ legacy: original, modern }}
          close={reload}
          replace={async (backup) => {
            try {
              await withPlanLock(() =>
                recoverPlan(localStorage, original, backup, modern, patterns, library, planner),
              )
              return true
            } catch {
              return false
            }
          }}
        />
      </section>
    </main>
  )
}

export function Reminders({
  data,
  update,
  close,
  widget,
}: SettingsProps & { widget: (alerts?: boolean) => void }) {
  const last = useWidgetExport()
  const countdown = useCountdown()
  const [msg, message] = useState('')
  const [all, setAll] = useState(false)
  const [pending, setPending] = useState(false)
  async function enable() {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      message(
        'Notifications are unavailable here. On iPhone, install Daymark from Safari and open the Home Screen icon.',
      )
      return
    }
    setPending(true)
    try {
      const permission =
        Notification.permission === 'default'
          ? await Notification.requestPermission()
          : Notification.permission
      if (permission !== 'granted') {
        message(
          'Notifications are off. Allow Daymark in Settings → Notifications, or use Calendar below.',
        )
        return
      }
      await showNotice(current(data, new Date()))
      update({ notices: true, banner: true })
      message('Test sent. Timing and how long it stays visible depend on your phone.')
    } catch {
      message('Couldn’t send a notification. Open the installed app and check notification permissions.')
    } finally {
      setPending(false)
    }
  }
  return (
    <Modal title="Banner & reminders" close={close}>
      <div className="stack">
        <button className="widget-link" onClick={() => widget(true)} aria-label="iPhone alerts">
          <BellRing size={19} />
          <span>
            iPhone alerts
            <small>
              {last?.changed || last?.expired
                ? 'Refresh your plan in Scriptable'
                : 'Get reminders even when Daymark is closed'}
            </small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button className="widget-link" onClick={() => widget()} aria-label="Lock Screen widget">
          <LockKeyhole size={19} />
          <span>
            Lock Screen widget
            <small>
              {last?.changed
                ? 'Plan changed · Send a fresh copy'
                : last?.expired
                  ? 'Refresh your iPhone plan'
                  : 'Show activity and phone-free countdown'}
            </small>
          </span>
          <ChevronRight size={17} />
        </button>
        <Toggle
          label="Live banner"
          detail="Show the current activity inside Daymark."
          checked={data.banner}
          change={(banner) => {
            update(banner ? { banner } : { banner, notices: false })
            if (!banner) void closeNotice().catch(() => {})
          }}
        />
        <Toggle
          label="Phone-free countdown"
          detail="Show the time left beside No phone on Today."
          checked={countdown.enabled}
          change={(on) => {
            try {
              countdown.set(on)
            } catch {
              message('Couldn’t save your countdown preference. Check device storage.')
            }
          }}
        />
        <Toggle
          label="Device notifications"
          detail="Send a test now and alert me when tasks and phone-free windows start while Daymark is running."
          checked={data.notices}
          change={(v) => {
            if (v) {
              if (!pending) void enable()
            } else {
              update({ notices: false })
              message('')
              void closeNotice().catch(() => {})
            }
          }}
        />
        {msg && (
          <p role="status" className="hint">
            {msg}
          </p>
        )}
        <p>
          iPhone can suspend the app. It can’t pin a banner over other apps or alert at every unlock.
        </p>
        <div className="rule-line" />
        <h3>Calendar reminders</h3>
        <p>
          Export the next seven calendar days of walks, focus sprints, phone-free windows and bedtime,
          starting today. Import the .ics file into Calendar and check that event alerts are on.
        </p>
        <Toggle label="Include all activities" checked={all} change={setAll} />
        <button
          className="primary"
          onClick={() =>
            download(
              'Daymark-reminders.ics',
              calendar(data, new Date(), all),
              'text/calendar;charset=utf-8',
            )
          }
        >
          <CalendarDays size={18} />
          Export calendar reminders
        </button>
        <p>
          This is a one-time copy. Changes here won’t update imported events. Use a device-only calendar
          for privacy. A synced calendar can upload your events.
        </p>
        <details>
          <summary>Show upcoming events on the Lock Screen</summary>
          <p>
            After import, touch and hold the Lock Screen, tap Customize and add the Calendar widget. This
            shows upcoming events. Your iPhone controls what appears and when.
          </p>
        </details>
        <details>
          <summary>Interrupt scrolling on iPhone</summary>
          <p>
            In Shortcuts, create a personal automation. Choose App, select the apps you want to
            interrupt, then choose Is Opened and Run Immediately. Add Show Notification with “Phone down.
            Look out the window.” Save and test by opening one of those apps.
          </p>
        </details>
      </div>
    </Modal>
  )
}

export function Insights({
  today,
  data,
  log,
}: {
  today: string
  data: Data
  log: (day: string) => void
}) {
  const stats = weekSummary(data, today)
  const { days, trend } = stats
  const apps = appHistory(data, days)
  const max = Math.max(60, ...days.map((d) => data.usage[d]?.total ?? 0))
  const visible = data.visible[today] || 0
  return (
    <>
      <div className="page-title row">
        <h1>Insights</h1>
        <button className="primary" onClick={() => log(today)}>
          <Plus size={18} />
          Log time
        </button>
      </div>
      <div className="week-grid">
        <section className="panel stack outcomes">
          <h2>Life offline · Last 7 days</h2>
          <div className="outdoors">
            <div className="row">
              <strong className="big-count">
                {stats.outside == null ? '—' : duration(stats.outside)}
              </strong>
              <Trees size={38} strokeWidth={1.5} />
            </div>
            <span>
              {stats.entries
                ? 'Outside · ' + stats.entries + ' ' + (stats.entries === 1 ? 'day' : 'days') + ' logged'
                : 'Outside · Add time in Log time'}
            </span>
            <div className="walk-days">
              {days.map((day) => (
                <div
                  key={day}
                  aria-label={
                    shortDate(day) + (stats.walkDays.has(day) ? ', walk completed' : ', no walk logged')
                  }
                  role="img"
                >
                  {weekdays[weekday(day)]}
                  <i className={stats.walkDays.has(day) ? 'walked' : ''} />
                </div>
              ))}
            </div>
            <b>
              {stats.walks
                ? stats.walks +
                  ' ' +
                  (stats.walks === 1 ? 'walk' : 'walks') +
                  ' across ' +
                  stats.walkDays.size +
                  ' ' +
                  (stats.walkDays.size === 1 ? 'day' : 'days')
                : 'No walks checked off yet'}
            </b>
          </div>
          <ul className="totals">
            <li>
              <Crosshair />
              Focus blocks <b>{stats.focus}</b>
            </li>
            <li>
              <Timer />
              Finished focus timers <b>{stats.timers}</b>
            </li>
            <li>
              <SmartphoneOff />
              Phone-free blocks <b>{stats.offline}</b>
            </li>
            <li>
              <BookOpen />
              Reading sessions <b>{stats.reading}</b>
            </li>
          </ul>
          <p>
            Blocks and walks come from your checkmarks. Phone-free means the block had a no-phone rule.
            Timers count separately when they run to the end.
          </p>
        </section>
        <section className="stack panel">
          <h2>Logged screen time · Last 7 days</h2>
          <p>
            {trend
              ? (trend.change === 0
                  ? 'Unchanged'
                  : duration(Math.abs(trend.change)) + (trend.change > 0 ? ' more' : ' less')) +
                ' on ' +
                shortDate(trend.last) +
                ' than ' +
                shortDate(trend.previous) +
                '. '
              : 'From your entries. '}
            Tap a day to update your entries.
          </p>
          <div>
            {days.map((day) => {
              const u = data.usage[day]
              return (
                <button className="usage-row" key={day} onClick={() => log(day)}>
                  <span>{today === day ? 'Today' : weekdays[weekday(day)]}</span>
                  <span className="usage-bar">
                    <i style={{ width: (100 * (u?.total ?? 0)) / max + '%' }} />
                  </span>
                  <b>{u ? duration(u.total) : 'Log'}</b>
                  {data.outside?.[day] != null && <small>Outside · {duration(data.outside[day])}</small>}
                  {u && u.apps.length > 0 && (
                    <small>
                      {u.apps.map((a) => a.name + ' · ' + duration(a.minutes)).join('  /  ')}
                    </small>
                  )}
                </button>
              )
            })}
          </div>
          {!!apps.length && (
            <details className="compact-help">
              <summary>App usage over seven days</summary>
              {apps.map(({ name, readings }) => {
                const last = readings.at(-1)!
                const previous = readings.at(-2)
                const difference = previous ? last.minutes - previous.minutes : undefined
                return (
                  <div key={appNameKey(name)} className="usage-app-trend">
                    <strong>{name}</strong>
                    <span>
                      {readings
                        .map((item) => shortDate(item.day) + ' · ' + duration(item.minutes))
                        .join('  /  ')}
                    </span>
                    {difference !== undefined && (
                      <small>
                        {difference === 0
                          ? 'Unchanged'
                          : duration(Math.abs(difference)) + (difference > 0 ? ' more' : ' less')}{' '}
                        since {shortDate(previous!.day)}
                      </small>
                    )}
                  </div>
                )
              })}
            </details>
          )}
          <p>
            Daymark visible today (estimate) ·{' '}
            {visible < 60000 ? 'Under 1 min' : duration(Math.round(visible / 60000))}
          </p>
          <details className="compact-help">
            <summary>Where to find screen time</summary>
            <p>
              On iPhone, go to Settings → Screen Time → See All App &amp; Website Activity. Daymark can’t
              read it automatically.
            </p>
          </details>
        </section>
      </div>
    </>
  )
}
export function UsageLog({
  day,
  value,
  outside,
  recentApps = [],
  save,
  close,
}: {
  day: string
  value?: Usage
  outside?: number
  recentApps?: string[]
  save: (usage?: Usage, outside?: number) => void
  close: () => void
}) {
  const [hours, setHours] = useState(
    value && value.total >= 60 ? String(Math.floor(value.total / 60)) : '',
  )
  const [minutes, setMinutes] = useState(value ? String(value.total % 60) : '')
  const total = hours || minutes ? 60 * Number(hours) + Number(minutes) : undefined
  const [apps, setApps] = useState(() =>
    (value?.apps ?? []).map((app) => ({ ...app, minutes: String(app.minutes) })),
  )
  const [outdoor, setOutdoor] = useState(outside == null ? '' : String(outside))
  const over = total !== undefined && apps.reduce((sum, app) => sum + Number(app.minutes), 0) > total
  const names = apps.map((app) => appNameKey(app.name)).filter(Boolean)
  const duplicate = new Set(names).size !== names.length
  const invalid =
    over ||
    duplicate ||
    (total === undefined && (!outdoor || !!apps.length)) ||
    (total !== undefined && (total < 0 || total > 1440)) ||
    apps.some((app) => !app.name.trim() || app.minutes === '')
  const availableApps = recentApps.filter((name) => !names.includes(appNameKey(name))).slice(0, 5)
  return (
    <Modal close={close} title={'Log time · ' + shortDate(day)}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!invalid)
            save(
              total === undefined
                ? undefined
                : {
                    total,
                    apps: apps.map((app) => ({ name: app.name.trim(), minutes: Number(app.minutes) })),
                  },
              outdoor ? Number(outdoor) : undefined,
            )
        }}
      >
        <label>
          Time outside in minutes
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max="1440"
            placeholder="Optional"
            value={outdoor}
            onChange={(e) => setOutdoor(e.target.value)}
          />
        </label>
        <fieldset className="pair screen-time-pair">
          <legend>Total screen time</legend>
          <label>
            Hours
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max="24"
              placeholder="0"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </label>
          <label>
            Minutes
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max="59"
              placeholder="0"
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </label>
        </fieldset>
        {!!availableApps.length && (
          <div className="chips" role="group" aria-label="Recent app names">
            {availableApps.map((name) => (
              <button key={name} type="button" onClick={() => setApps([...apps, { name, minutes: '' }])}>
                {name}
              </button>
            ))}
          </div>
        )}
        {apps.map((app, i) => (
          <div className="row app-time" key={i}>
            <label>
              App name
              <input
                value={app.name}
                maxLength={50}
                required
                onChange={(e) =>
                  setApps(apps.map((a, j) => (j === i ? { ...a, name: e.target.value } : a)))
                }
              />
            </label>
            <label>
              App minutes
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="1440"
                value={app.minutes}
                required
                onChange={(e) =>
                  setApps(apps.map((a, j) => (j === i ? { ...a, minutes: e.target.value } : a)))
                }
              />
            </label>
            <button
              type="button"
              className="icon-btn"
              aria-label="Remove app"
              onClick={() => setApps(apps.filter((_, j) => i !== j))}
            >
              <X size={18} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="text-button"
          onClick={() => setApps([...apps, { name: '', minutes: '' }])}
        >
          <Plus size={17} />
          Add an app
        </button>
        {duplicate && <p role="alert">Enter each app once.</p>}
        {total !== undefined && total > 1440 && <p role="alert">Enter up to 24 hours.</p>}
        {over && (
          <p role="alert">
            App minutes add up to more than your screen time. Check for overlapping entries.
          </p>
        )}
        <div className="row">
          {(value || outside != null) && (
            <button type="button" className="text-button danger" onClick={() => save()}>
              <Trash2 size={16} />
              Delete entry
            </button>
          )}
          <button disabled={invalid} className="primary push">
            Save entry
          </button>
        </div>
      </form>
    </Modal>
  )
}
