import { useState } from 'react'
import { Check, Copy, Download, LockKeyhole, Share, Smartphone } from 'lucide-react'
import { Modal, Toggle } from '../shared'
import { clock, current, minutes, dateKey, shortDate, type Data } from '../model'
import {
  useCompanionOptions,
  usePlayerLabel,
  useWidgetExport,
  recordExport,
  forgetExport,
} from './preferences'
import { Countdown } from './Countdown'
import { iphoneAlerts, type AlertMode } from '../reminders'
import { widgetFile, widgetLabel, type CompanionOptions } from './schedule'
import script from './Daymark.js?raw'
import './widget.css'

function when(at: number) {
  const date = new Date(at)
  return shortDate(dateKey(date)) + ' · ' + clock(minutes(date))
}

export function WidgetSetup({
  data,
  close,
  alertsFirst,
}: {
  data: Data
  close: () => void
  alertsFirst?: boolean
}) {
  const { options, set } = useCompanionOptions()
  const last = useWidgetExport()
  const player = usePlayerLabel()
  const [cues, setCues] = useState(false)
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  const now = new Date()
  const status = current(data, now)
  const label = widgetLabel(status, cues)
  const alerts = iphoneAlerts(data, now, options.alerts)
  function change(patch: Partial<CompanionOptions>) {
    try {
      set(patch)
      setResult('')
    } catch {
      setResult('Couldn’t save your preference. Check device storage.')
    }
  }
  const canShare = typeof navigator.share === 'function' && typeof navigator.canShare === 'function'

  async function copyScript() {
    try {
      // Only public program text goes on the clipboard, never schedule data.
      await navigator.clipboard.writeText(script)
      setCopied(true)
    } catch {
      setManual(true)
    }
  }
  async function send(share: boolean) {
    setBusy(true)
    setResult('')
    try {
      const at = Date.now()
      const file = widgetFile(data, cues, options)
      if (share) {
        if (!navigator.canShare({ files: [file] })) {
          setResult('File sharing is unavailable here. Save the file and open it in Scriptable.')
          return
        }
        await navigator.share({ files: [file] })
        setResult(
          options.alerts === 'off'
            ? 'Check the preview in Scriptable. Your iPhone chooses when to refresh the widget.'
            : 'Confirm the alert count in Scriptable. Sharing alone does not schedule alerts.',
        )
      } else {
        const link = document.createElement('a')
        const url = URL.createObjectURL(file)
        link.href = url
        link.download = file.name
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 60000)
        setResult(
          'Keep Daymark-widget.txt in On My iPhone. Run Daymark in Scriptable and choose the file.',
        )
      }
      recordExport(at, options, alerts.length > 60 ? alerts[59].at : undefined)
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
      setResult(
        share
          ? 'Couldn’t open the share sheet. Try saving the widget file.'
          : 'Couldn’t create the widget file. Your plan is unchanged.',
      )
    } finally {
      setBusy(false)
    }
  }
  const alertSettings = (
    <section className="alert-settings">
      <label>
        {alertsFirst ? 'Remind me about' : 'iPhone alerts'}
        <select
          value={options.alerts}
          onChange={(event) => change({ alerts: event.target.value as AlertMode })}
        >
          <option value="off">Off</option>
          <option value="both">Tasks and phone-free windows</option>
          <option value="windows">Phone-free windows only</option>
          <option value="tasks">Tasks only</option>
        </select>
      </label>
      {options.alerts !== 'off' ? (
        <>
          <div className="alert-list" aria-live="polite">
            <strong>{alerts.length ? 'Coming up' : 'No upcoming starts in the next seven days'}</strong>
            {alerts.slice(0, 3).map((alert) => (
              <div key={alert.at}>
                <span>{alert.title}</span>
                <time dateTime={new Date(alert.at).toISOString()}>{when(alert.at)}</time>
              </div>
            ))}
          </div>
          <p>
            {alerts.length} starts in seven days · Up to 60 alerts at a time. Simultaneous starts share
            one alert.
          </p>
          {alerts.length > 60 && (
            <p>
              For more after {when(alerts[59].at)}, run <b>Schedule next alerts</b> in Scriptable as
              space opens up.
            </p>
          )}
          {data.notices && <p>Device notifications are on too. Turn them off to avoid duplicates.</p>}
        </>
      ) : (
        <p>Choose which starts to include, then import the file in Scriptable.</p>
      )}
    </section>
  )
  return (
    <Modal title={alertsFirst ? 'iPhone alerts' : 'Lock Screen widget'} close={close}>
      <div className="stack widget-setup">
        {alertsFirst ? (
          alertSettings
        ) : (
          <section className="widget-preview" aria-label="Lock Screen preview">
            <span>
              <LockKeyhole size={14} /> iPhone preview
            </span>
            <div>
              <strong>
                {label.title}
                {options.countdown && label.phoneUntil ? ' · ' + label.until : ''}
              </strong>
              <b>
                {label.phone && options.countdown
                  ? 'Phone-free until ' + (label.phoneUntil ?? label.until)
                  : (label.phone && !label.phoneUntil && label.title !== 'No phone'
                      ? 'No phone · '
                      : '') +
                    'Until ' +
                    label.until}
              </b>
              {label.phone && options.countdown ? (
                <small>
                  <Countdown until={status.phoneEnd ?? status.end} />
                </small>
              ) : label.phoneUntil ? (
                <small>No phone until {label.phoneUntil}</small>
              ) : (
                label.cue && <small>{label.cue}</small>
              )}
            </div>
          </section>
        )}
        <p>
          {alertsFirst
            ? 'Scriptable can alert you at each start, even offline with Daymark closed. Allow its notifications when asked. Adding a widget is optional.'
            : 'Scriptable follows a local copy while Daymark is closed. iOS can refresh late, so check the end time.'}{' '}
          Send a fresh copy after edits and every seven days.
        </p>
        {last && (
          <p className="hint">
            {last.changed
              ? 'Plan changed. Send a fresh copy.'
              : last.expired
                ? 'Refresh your iPhone plan for custom dates and alerts.'
                : 'Last file created on this device.'}{' '}
            {last.date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
        )}
        <details className="widget-guide">
          <summary>
            <Smartphone size={17} /> Set up on iPhone
          </summary>
          <ol>
            <li>
              Install{' '}
              <a
                href="https://apps.apple.com/app/scriptable/id1405459188"
                target="_blank"
                rel="noopener noreferrer"
              >
                Scriptable
              </a>
              . Copy the code below. Replace any older Daymark script to get alerts and countdowns.
              <button className="outline" onClick={copyScript}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? 'Code copied' : 'Copy widget code'}
              </button>
              {manual && (
                <label>
                  Copy this code manually
                  <textarea readOnly rows={3} value={script} onFocus={(e) => e.target.select()} />
                </label>
              )}
            </li>
            <li>
              In Scriptable, tap +, paste the code, name it <b>Daymark</b> and save. For sharing, enable{' '}
              <b>File URLs</b> in the script’s share sheet inputs.
            </li>
            <li>
              Come back here and share the plan. Choose Scriptable’s <b>Run Script</b>, then{' '}
              <b>Daymark</b>. Or save the file to On My iPhone and run Daymark in Scriptable to import
              it. Confirm <b>Use this plan</b>. For alerts, allow notifications and check the number
              scheduled.
            </li>
            <li>
              Optional for alerts. Hold your Lock Screen, tap Customize, then add Scriptable’s
              rectangular widget below the clock. Tap the widget, select Daymark and tap Done.
            </li>
          </ol>
        </details>
        {!alertsFirst && alertSettings}
        <Toggle
          label="Lock Screen countdown"
          detail="In the rectangular widget, show a live timer in place of the cue during phone-free time."
          checked={options.countdown}
          change={(countdown) => change({ countdown })}
        />
        <Toggle
          label="Include banner messages"
          detail="Show your personal cue below the title and end time."
          checked={cues}
          change={setCues}
        />
        <p className="widget-note">
          The file includes titles, times and phone rules for your weekly routine, the next seven dates
          and any running timer. Anyone looking at the locked phone can see the current activity.
        </p>
        {canShare && (
          <button className="primary" onClick={() => send(true)} disabled={busy}>
            <Share size={17} />
            {alertsFirst ? 'Share iPhone plan' : 'Share widget plan'}
          </button>
        )}
        <button
          className={canShare ? 'text-button' : 'primary'}
          onClick={() => send(false)}
          disabled={busy}
        >
          <Download size={17} />
          {alertsFirst ? 'Save iPhone file' : 'Save widget file'}
        </button>
        {result && (
          <p className="hint" role="status">
            {result}
          </p>
        )}
        {last && (
          <button
            className="text-button"
            onClick={() => {
              try {
                forgetExport()
              } catch {
                setResult('Couldn’t remove the export reminder. Check storage and try again.')
              }
            }}
          >
            Forget export reminder
          </button>
        )}
        <details className="widget-guide">
          <summary>When to update or remove it</summary>
          <p>
            Send a fresh copy after edits, starting or ending a timer, or checking off a task. After
            seven dates, the weekly widget continues and alerts stop. Scriptable can’t read changes in
            Daymark automatically.
          </p>
          <p>
            To cancel alerts, run Daymark in Scriptable and choose <b>Stop Daymark alerts</b> or import a
            plan with alerts off. Hiding the web banner leaves the widget in place. To clear its copy,
            run Daymark in Scriptable and choose Remove plan. This also stops pending Daymark alerts.
            Remove the widget in Lock Screen customization to hide it immediately.
          </p>
        </details>
        {typeof MediaMetadata !== 'undefined' && navigator.mediaSession && (
          <Toggle
            label="Live activity in audio controls"
            detail="While Daymark plays audio, show the current title, phone rule and end time in supported media controls. Anyone nearby can see them, including on connected displays."
            checked={player.enabled}
            change={(on) => {
              try {
                player.set(on)
              } catch {
                setResult('Couldn’t save the audio display preference. Check storage and try again.')
              }
            }}
          />
        )}
      </div>
    </Modal>
  )
}
