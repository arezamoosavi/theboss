import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronRight, Download, LockKeyhole, Plus, Trash2, Upload, X } from 'lucide-react'
import {
  current,
  dateKey,
  duration,
  everyDay,
  shift,
  shortDate,
  weekday,
  weekdays,
  type Data,
  type Usage,
} from './model'
import { calendar, closeNotice, download, showNotice } from './device'
import {
  beforeUpdateKey,
  key,
  previousKey,
  protectedKey,
  recoverPlan,
  restore,
  withPlanLock,
} from './storage'
import { Modal, Toggle } from './shared'
type SettingsProps = { data: Data; update: (d: Partial<Data>) => void; close: () => void }
export function Settings({
  data,
  update,
  close,
  replace,
  reminders,
  offlineStatus,
}: SettingsProps & {
  replace: (d: Data) => Promise<boolean>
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
        <Backups raw={JSON.stringify(data)} replace={replace} close={close} />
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
  replace,
  close,
}: {
  raw: string | null
  replace: (d: Data) => Promise<boolean>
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
                {Object.keys(backup.data.dates).length} custom dates
                <br />
                This replaces your plan, settings and insights on this device. Device alerts will turn
                off.
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  const ok = await replace(backup.data)
                  setBusy(false)
                  if (ok) close()
                  else
                    setError(
                      'Couldn’t save the backup. Your plan hasn’t changed. Check device storage and try again.',
                    )
                }}
              >
                {error ? 'Retry restore' : 'Replace with backup'}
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
          raw={original}
          close={reload}
          replace={async (backup) => {
            try {
              await withPlanLock(() => recoverPlan(localStorage, original, backup))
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

export function Reminders({ data, update, close }: SettingsProps) {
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
          label="Device notifications"
          detail="Send a test now and alert me at activity changes while Daymark is running."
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
        <h3>Reminders with Daymark closed</h3>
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
  const days = everyDay.map((i) => shift(today, i - 6))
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
        <section className="panel stack">
          <h2>Time in Daymark</h2>
          <strong className="big-count">
            {visible < 60000 ? 'Under 1 min' : duration(Math.round(visible / 60000))}
          </strong>
          <p>Estimated time visible today, counted on this device. A quick glance is enough.</p>
          <div className="rule-line" />
          <h3>Phone usage</h3>
          <p>
            Daymark can’t read your iPhone’s Screen Time report. Copy totals or individual app times from
            Settings → Screen Time → See All App & Website Activity.
          </p>
        </section>
        <section className="stack panel">
          <h2>Screen time · Last 7 days</h2>
          <p>From your entries. Tap a day to add or edit time.</p>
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
                  {u && u.apps.length > 0 && (
                    <small>
                      {u.apps.map((a) => a.name + ' · ' + duration(a.minutes)).join('  /  ')}
                    </small>
                  )}
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </>
  )
}
export function UsageLog({
  day,
  value,
  save,
  close,
}: {
  day: string
  value?: Usage
  save: (usage?: Usage) => void
  close: () => void
}) {
  const [total, setTotal] = useState(value ? String(value.total) : '')
  const [apps, setApps] = useState(value?.apps ?? [])
  const over = apps.some((a) => a.minutes > Number(total))
  return (
    <Modal close={close} title={'Screen time · ' + shortDate(day)}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          save({ total: Number(total), apps })
        }}
      >
        <label>
          Total screen time in minutes
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max="1440"
            required
            value={total}
            onChange={(e) => setTotal(e.target.value)}
          />
        </label>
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
              Minutes
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="1440"
                value={app.minutes || ''}
                required
                onChange={(e) =>
                  setApps(apps.map((a, j) => (j === i ? { ...a, minutes: Number(e.target.value) } : a)))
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
          onClick={() => setApps([...apps, { name: '', minutes: 0 }])}
        >
          <Plus size={17} />
          Add an app
        </button>
        {over && <p role="alert">An app’s minutes can’t exceed your total.</p>}
        <div className="row">
          {value && (
            <button type="button" className="text-button danger" onClick={() => save()}>
              <Trash2 size={16} />
              Delete entry
            </button>
          )}
          <button disabled={over || apps.some((a) => !a.name.trim())} className="primary push">
            Save entry
          </button>
        </div>
      </form>
    </Modal>
  )
}
