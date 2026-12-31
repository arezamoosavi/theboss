import { useState } from 'react'
import { Check, Copy, Download, LockKeyhole, Share, Smartphone } from 'lucide-react'
import { Modal, Toggle } from '../shared'
import { current, type Data } from '../model'
import { usePlayerLabel, useWidgetExport, recordExport, forgetExport } from './preferences'
import { widgetFile, widgetLabel } from './schedule'
import script from './Daymark.js?raw'
import './widget.css'

export function WidgetSetup({ data, close }: { data: Data; close: () => void }) {
  const last = useWidgetExport()
  const player = usePlayerLabel()
  const [cues, setCues] = useState(false)
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)
  const label = widgetLabel(current(data, new Date()), cues)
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
      const file = widgetFile(data, cues)
      if (share) {
        if (!navigator.canShare({ files: [file] })) {
          setResult('File sharing is unavailable here. Save the file and open it in Scriptable.')
          return
        }
        await navigator.share({ files: [file] })
        setResult('Check the preview in Scriptable. Your iPhone chooses when to refresh the widget.')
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
      recordExport(at)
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
  return (
    <Modal title="Lock Screen widget" close={close}>
      <div className="stack widget-setup">
        <section className="widget-preview" aria-label="Lock Screen preview">
          <span>
            <LockKeyhole size={14} /> iPhone preview
          </span>
          <div>
            <strong>{label.title}</strong>
            <b>
              {label.phone && !label.phoneUntil && label.title !== 'No phone' ? 'No phone · ' : ''}Until{' '}
              {label.until}
            </b>
            {label.phoneUntil ? (
              <small>No phone until {label.phoneUntil}</small>
            ) : (
              label.cue && <small>{label.cue}</small>
            )}
          </div>
        </section>
        <p>
          Scriptable follows a local copy while Daymark is closed. Resend it after changes. iOS can
          refresh late, so check the end time.
        </p>
        {last && (
          <p className="hint">
            {last.changed
              ? 'Plan changed. Send a fresh copy.'
              : last.expired
                ? 'Your file now follows the weekly routine. Resend it for custom dates.'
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
              . Copy the widget code below. It contains no personal data.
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
              Come back here and share the widget plan. Choose Scriptable’s <b>Run Script</b>, then{' '}
              <b>Daymark</b>. Or save the file to On My iPhone and run Daymark in Scriptable to import
              it.
            </li>
            <li>
              Hold your Lock Screen, tap Customize, then add Scriptable’s rectangular widget below the
              clock. Tap the widget, select Daymark and tap Done.
            </li>
          </ol>
        </details>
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
            Share widget plan
          </button>
        )}
        <button
          className={canShare ? 'text-button' : 'primary'}
          onClick={() => send(false)}
          disabled={busy}
        >
          <Download size={17} />
          Save widget file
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
            seven dates, the weekly routine continues. Scriptable can’t read changes in Daymark
            automatically.
          </p>
          <p>
            Hiding the banner here leaves the widget in place. To clear its copy, run Daymark in
            Scriptable and choose Remove plan. Remove the widget in Lock Screen customization to hide it
            immediately.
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
