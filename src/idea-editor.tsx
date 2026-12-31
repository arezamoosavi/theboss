import { useState } from 'react'
import { ArrowLeft, Check, Trash2 } from 'lucide-react'
import {
  categories,
  clock,
  duration,
  parseTime,
  uid,
  type Block,
  type Category,
  type Kind,
  type SavedIdea,
} from './model'
import { Modal, Toggle } from './shared'

export type LibraryEdits = {
  items: SavedIdea[]
  store: (items: SavedIdea[]) => Promise<boolean>
}

const kinds: Record<Kind, string> = {
  custom: 'Custom',
  focus: 'Focus sprint',
  walk: 'Walk',
  gym: 'Gym',
  read: 'Reading',
  break: 'Break',
  meal: 'Meal',
  cafe: 'Café',
  work: 'Work',
  movie: 'Movie',
  reflect: 'Reflection',
  bed: 'Bedtime',
  free: 'Free time',
}

export function IdeaEditor({
  items,
  store,
  existing,
  source,
  title = '',
  category,
  back,
  close,
  finish,
}: LibraryEdits & {
  existing?: SavedIdea
  source?: Block
  title?: string
  category?: Category
  back: () => void
  close: () => void
  finish: (message: string, ok: boolean) => void
}) {
  const [draft, set] = useState<SavedIdea>(
    () =>
      existing ?? {
        id: uid(),
        title: source?.title ?? title.slice(0, 50),
        message: source?.message ?? '',
        start: source?.start ?? 1020,
        length: source ? source.end - source.start : 20,
        offline: source?.offline ?? true,
        kind: source?.kind ?? 'custom',
        category: category ?? (source?.kind === 'walk' || source?.kind === 'gym' ? 'Move' : 'Make'),
      },
  )
  const [removing, confirm] = useState(false)
  const [busy, saving] = useState(false)
  const name = draft.title.trim()
  const duplicate = items.some(
    (item) => item.id !== draft.id && item.title.toLowerCase() === name.toLowerCase(),
  )
  const end = draft.start + draft.length
  const validLength = Number.isInteger(draft.length) && draft.length > 0 && end <= 1440
  const valid = name && !duplicate && validLength
  async function commit(remove: boolean) {
    if (busy || (!remove && !valid)) return
    saving(true)
    const rest = items.filter((item) => item.id !== draft.id)
    const ok = await store(
      remove ? rest : [{ ...draft, title: name, message: draft.message.trim() }, ...rest],
    )
    finish(
      remove ? 'Removed from your library.' : existing ? 'Activity updated.' : 'Saved to your library.',
      ok,
    )
  }
  if (removing && existing)
    return (
      <Modal title="Remove activity?" close={close} key="remove">
        <div className="stack">
          <p>
            Remove <strong>{existing.title}</strong> from your library? Anything already scheduled stays
            in your plan.
          </p>
          <div className="row">
            <button className="text-button" disabled={busy} onClick={() => confirm(false)}>
              Cancel
            </button>
            <button className="primary delete-confirm" disabled={busy} onClick={() => commit(true)}>
              <Trash2 size={16} /> Remove
            </button>
          </div>
        </div>
      </Modal>
    )
  return (
    <Modal
      title={existing ? 'Edit saved activity' : source ? 'Save a copy' : 'New activity'}
      close={close}
    >
      <form
        className="stack idea-editor"
        onSubmit={(event) => {
          event.preventDefault()
          void commit(false)
        }}
      >
        <label>
          Activity name
          <input
            required
            maxLength={50}
            value={draft.title}
            placeholder="Evening bike ride"
            onChange={(e) => set({ ...draft, title: e.target.value })}
          />
        </label>
        {duplicate && <p role="alert">You already saved this name. Choose a different one.</p>}
        <div className="pair">
          <label>
            Category
            <select
              value={draft.category}
              onChange={(e) => set({ ...draft, category: e.target.value as Category })}
            >
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <label>
            Activity type
            <select value={draft.kind} onChange={(e) => set({ ...draft, kind: e.target.value as Kind })}>
              {Object.entries(kinds).map(([kind, label]) => (
                <option key={kind} value={kind}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="pair">
          <label>
            Start time
            <input
              type="time"
              required
              value={clock(draft.start)}
              onChange={(e) => {
                if (e.target.value) set({ ...draft, start: parseTime(e.target.value) })
              }}
            />
          </label>
          <label>
            Minutes
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max={1440 - draft.start}
              required
              value={draft.length || ''}
              onChange={(e) => set({ ...draft, length: Number(e.target.value) })}
            />
          </label>
        </div>
        {validLength ? (
          <p className="idea-duration">
            {clock(draft.start)} – {clock(end)} · {duration(draft.length)}
          </p>
        ) : (
          <p role="alert">Choose at least one minute and finish by midnight.</p>
        )}
        <label>
          Banner message
          <textarea
            maxLength={120}
            rows={2}
            placeholder="What will help you get started?"
            value={draft.message}
            onChange={(e) => set({ ...draft, message: e.target.value })}
          />
        </label>
        <Toggle
          label="No phone"
          checked={draft.offline}
          change={(offline) => set({ ...draft, offline })}
        />
        <p className="hint">
          {existing
            ? 'Changes apply the next time you schedule this activity.'
            : 'Save it now and choose when to schedule it later.'}
        </p>
        {existing && (
          <button
            className="text-button danger"
            type="button"
            disabled={busy}
            onClick={() => confirm(true)}
          >
            <Trash2 size={16} /> Remove from library
          </button>
        )}
        <div className="row modal-actions">
          <button type="button" className="text-button" disabled={busy} onClick={back}>
            <ArrowLeft size={16} /> Back
          </button>
          <button className="primary" disabled={!valid || busy}>
            <Check size={16} /> {existing ? 'Save changes' : 'Save to library'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
