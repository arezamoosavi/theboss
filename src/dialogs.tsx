import { useState } from 'react'
import { Check, EyeOff, Pencil, Play, Settings2 } from 'lucide-react'
import {
  clock,
  duration,
  getDay,
  habits,
  minutes,
  pinLimit,
  shortDate,
  weekdays,
  type Block,
  type Data,
  type Kind,
  type WindowRule,
  type current,
} from './model'
import { closeNotice, type useDevice } from './device'
import { Modal, SmartphoneOff, Toggle } from './shared'
import { SoundPanel, type Mixer } from './sound/player'
import { hasAudio, mixName } from './sound/catalog'
import { BlockEditor, WindowEditor, type EditTarget } from './planning'
import { isMentorAction } from './mentor'
import { Planner } from './week-planner'
import { Reminders, Settings, UsageLog } from './options'
import { ActivityLibrary } from './library'
import type { LibraryEdits } from './idea-editor'
import { ClearSchedules, DeleteActivity, SelectTasks } from './delete'
import { addActivity, clearSchedules, deleteActivity, removeSelected, type TaskDay } from './recurrence'
import { recentAppNames } from './insights'
import { WidgetSetup } from './lockscreen/WidgetSetup'

export type Dialog =
  | { name: 'mentor' }
  | { name: 'decide' }
  | { name: 'widget'; alerts?: boolean }
  | { name: 'planner' | 'settings' | 'reminders' | 'status' | 'expand' | 'sound' | 'clear' }
  | { name: 'select-tasks'; day: TaskDay }
  | { name: 'window'; entry?: WindowRule }
  | { name: 'log'; day: string }
  | { name: 'block' | 'library'; target: EditTarget }
  | { name: 'delete'; target: EditTarget; seriesOnly?: boolean }
  | { name: 'quick'; kind: Kind; length: number }

function Start({
  data,
  kind,
  length,
  close,
  start,
  active,
  mixer,
}: {
  data: Data
  mixer: Mixer
  kind: Kind
  length: number
  close: () => void
  start: (n: number, sound: boolean) => void
  active: boolean
}) {
  const [n, set] = useState(length)
  const now = new Date()
  const requested = +now + n * 60000
  const stop = pinLimit(data, now, requested)
  const conflict = stop < requested
  const blocked = stop <= +now
  const [withSound, setSound] = useState(mixer.mix.withSprints && hasAudio(mixer.mix))
  return (
    <Modal title={habits[kind][0]} close={close}>
      <div className="stack">
        <p>{habits[kind][1]}</p>
        <div className="chips">
          {Array.from(new Set([10, length, 25, 45, 60]))
            .sort((a, b) => a - b)
            .map((m) => (
              <button key={m} aria-pressed={m === n} onClick={() => set(m)}>
                {m} min
              </button>
            ))}
        </div>
        <p className="hint">
          {blocked ? (
            'A pinned activity is happening now. Start a timer after it ends.'
          ) : (
            <>
              {active ? 'This will replace your current quick session. ' : ''}
              {conflict
                ? 'Your timer will end at ' +
                  clock(minutes(new Date(stop))) +
                  ' for your next pinned activity.'
                : 'Your regular plan resumes automatically when the timer ends.'}
            </>
          )}
        </p>
        {kind === 'focus' && hasAudio(mixer.mix) && (
          <div className="sprint-sound">
            <Toggle
              label="Play focus sounds"
              detail={mixName(mixer.mix) + ' · Fades out with this sprint'}
              checked={withSound}
              change={setSound}
            />
          </div>
        )}
        <button className="primary" disabled={blocked} onClick={() => start(n, withSound)}>
          <Play size={15} fill="currentColor" />
          {blocked
            ? 'Time protected'
            : 'Start ' + duration(Math.ceil((stop - +now) / 60000)) + ' session'}
        </button>
      </div>
    </Modal>
  )
}

type Device = ReturnType<typeof useDevice>
type DialogProps = {
  dialog: Dialog
  liveData: Data
  show: (d: Dialog) => void
  close: () => void
  data: Data
  setData: Device['setData']
  replace: Device['replace']
  update: (d: Partial<Data>) => void
  offlineStatus: string
  mixer: Mixer
  flash: (text: string) => void
  status: ReturnType<typeof current>
  today: string
  openWeek: (day: string) => void
  save: (t: EditTarget, blocks: Block[] | null) => void
  toggle: (day: string, id: string) => void
  edit: (target: EditTarget) => void
  windowChange: (w?: WindowRule, old?: WindowRule) => void
  startSession: (kind: Kind, n: number, sound: boolean) => void
  end: () => void
}
export function Dialogs({
  dialog,
  liveData,
  show,
  close,
  data,
  setData,
  replace,
  update,
  offlineStatus,
  mixer,
  flash,
  status,
  today,
  openWeek,
  save,
  toggle,
  edit,
  windowChange,
  startSession,
  end,
}: DialogProps) {
  const settingsProps = { data, update, close }
  const store: LibraryEdits['store'] = (library) => setData((d) => ({ ...d, library }))
  const reminders = () => show({ name: 'reminders' })
  async function remove(change: (data: Data) => Data, message: string) {
    const ok = await setData(change)
    close()
    flash(ok ? message : 'Change is temporary. Back up in Settings.')
  }
  return (
    <>
      {dialog.name === 'settings' && (
        <Settings
          {...settingsProps}
          clear={() => show({ name: 'clear' })}
          offlineStatus={offlineStatus}
          replace={async (d, selective) => {
            if (!(await replace(d, selective))) return false
            if (!selective) mixer.stop()
            flash('Backup restored')
            return true
          }}
          reminders={reminders}
        />
      )}
      {dialog.name === 'sound' && <SoundPanel mixer={mixer} scene={status.scene} close={close} />}
      {dialog.name === 'reminders' && (
        <Reminders
          {...settingsProps}
          data={liveData}
          widget={(alerts) => show({ name: 'widget', alerts })}
        />
      )}
      {dialog.name === 'widget' && (
        <WidgetSetup data={liveData} close={close} alertsFirst={dialog.alerts} />
      )}
      {dialog.name === 'planner' && (
        <Planner
          data={data}
          today={today}
          close={close}
          apply={async (d, start) => {
            void navigator.storage?.persist?.().catch(() => false)
            const ok = await setData(d)
            openWeek(start)
            flash(ok ? 'Your week is planned' : 'Week is temporary. Back up in Settings.')
          }}
        />
      )}
      {dialog.name === 'library' && (
        <ActivityLibrary
          {...{ data, today, close, store }}
          target={dialog.target}
          apply={async (choice) => {
            const ok = await setData((d) => addActivity(d, today, choice))
            close()
            flash(
              ok
                ? choice.block.title +
                    ' added' +
                    (choice.pattern === 'weekly'
                      ? ' to your routine'
                      : choice.pattern === 'monthly'
                        ? ' monthly'
                        : '')
                : 'Change is temporary. Back up in Settings.',
            )
          }}
        />
      )}
      {dialog.name === 'select-tasks' && (
        <SelectTasks
          {...{ data, close }}
          start={dialog.day}
          confirm={(selection) =>
            remove((d) => removeSelected(d, today, selection), 'Selected tasks removed')
          }
        />
      )}
      {dialog.name === 'clear' && (
        <ClearSchedules
          {...{ data, close }}
          confirm={(windows) => remove((d) => clearSchedules(d, windows), 'Schedules cleared')}
        />
      )}
      {dialog.name === 'delete' && (
        <DeleteActivity
          {...{ data, today, close }}
          target={dialog.target}
          seriesOnly={dialog.seriesOnly}
          cancel={() => (dialog.seriesOnly ? close() : edit(dialog.target))}
          confirm={(range) =>
            remove((d) => deleteActivity(d, today, dialog.target, range).data, 'Activity removed')
          }
        />
      )}
      {dialog.name === 'block' && (
        <BlockEditor
          items={data.library ?? []}
          store={store}
          library={() => show({ name: 'library', target: dialog.target })}
          onDelete={() => show({ name: 'delete', target: dialog.target })}
          scope={
            dialog.target.date
              ? shortDate(dialog.target.date) + ' only'
              : 'Weekly routine · ' + weekdays[dialog.target.repeat!]
          }
          block={dialog.target.block}
          blocks={
            dialog.target.date ? getDay(data, dialog.target.date) : data.routine[dialog.target.repeat!]
          }
          save={(bs) => save(dialog.target, bs)}
          close={close}
        />
      )}
      {dialog.name === 'window' && (
        <WindowEditor entry={dialog.entry} save={(w) => windowChange(w, dialog.entry)} close={close} />
      )}
      {dialog.name === 'log' && (
        <UsageLog
          day={dialog.day}
          value={data.usage[dialog.day]}
          outside={data.outside?.[dialog.day]}
          recentApps={recentAppNames(data)}
          save={(u, minutesOutside) => {
            const usage = { ...data.usage }
            const outside = { ...data.outside }
            if (minutesOutside !== undefined) outside[dialog.day] = minutesOutside
            else delete outside[dialog.day]
            if (u) usage[dialog.day] = u
            else delete usage[dialog.day]
            update({ usage, outside })
            close()
          }}
          close={close}
        />
      )}
      {dialog.name === 'quick' && (
        <Start
          {...dialog}
          data={data}
          active={!!status.session}
          close={close}
          mixer={mixer}
          start={(n, sound) => startSession(dialog.kind, n, sound)}
        />
      )}
      {dialog.name === 'status' && (
        <Modal title={status.title} close={close}>
          <div className="stack">
            <p>
              {clock(minutes(status.start))} – {clock(minutes(status.end))} · {duration(status.left)}{' '}
              left
            </p>
            {status.offline && (
              <p className="hint">
                <SmartphoneOff size={16} /> No phone ·{' '}
                {status.activeWindows.map((w) => w.title).join(', ') || 'For this activity'}
                {status.phoneEnd && ' · Until ' + clock(minutes(status.phoneEnd))}
              </p>
            )}
            {status.session ? (
              <button className="outline" onClick={end}>
                End session
              </button>
            ) : (
              status.scheduled && (
                <>
                  {!isMentorAction(status.scheduled) && (
                    <button
                      className="outline"
                      onClick={() => edit({ date: today, block: status.scheduled })}
                    >
                      <Pencil size={17} />
                      Edit block
                    </button>
                  )}
                  <button
                    className="outline"
                    onClick={() => {
                      toggle(today, status.scheduled!.id)
                      close()
                    }}
                  >
                    <Check size={18} />
                    {data.done[today]?.includes(status.scheduled.id)
                      ? 'Undo completion'
                      : 'Mark as done'}
                  </button>
                </>
              )
            )}
            <button className="outline" onClick={reminders}>
              <Settings2 size={17} />
              Banner & reminders
            </button>
            <button
              className="text-button"
              onClick={() => {
                update({ banner: false, notices: false })
                void closeNotice().catch(() => {})
                close()
              }}
            >
              <EyeOff size={18} />
              Hide banner and silence alerts
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
