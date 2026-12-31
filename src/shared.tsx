import { useEffect, useRef, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowUp,
  BicepsFlexed,
  BookOpen,
  BriefcaseBusiness,
  Check,
  Clapperboard,
  Coffee,
  Feather,
  Footprints,
  GripVertical,
  Heart,
  Leaf,
  ListChecks,
  Moon,
  Pin,
  Plus,
  Sun,
  Target,
  Utensils,
  X,
} from 'lucide-react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { ideas } from './ideas'
import { CSS } from '@dnd-kit/utilities'
import { clock, minutes, parseTime, duration, move, weekdays, type Block, type Kind } from './model'

export const icons = {
  focus: Target,
  walk: Footprints,
  read: BookOpen,
  break: Coffee,
  gym: BicepsFlexed,
  meal: Utensils,
  cafe: Coffee,
  work: BriefcaseBusiness,
  movie: Clapperboard,
  reflect: Sun,
  bed: Moon,
  free: Leaf,
  custom: Feather,
}
export function ActivityIcon({ kind, title }: { kind: Kind; title?: string }) {
  const idea = ideas.find(([label, , , type]) => type === kind && label === title)
  const Icon = idea?.[2] ?? icons[kind] ?? Heart
  return (
    <span className={'activity-icon ' + (idea?.[1] ?? kind)}>
      <Icon size={22} strokeWidth={1.85} />
    </span>
  )
}
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-content">
        <div className="row modal-title">
          <h2>{title}</h2>
          <button className="icon-btn soft" aria-label="Close dialog" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Toggle({
  label,
  checked,
  change,
  detail,
}: {
  label: string
  checked: boolean
  change: (v: boolean) => void
  detail?: string
}) {
  return (
    <label className="row toggle">
      <span>
        {label}
        {detail && <small>{detail}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => change(e.target.checked)}
      />
    </label>
  )
}
export function Times({
  a,
  b,
  start,
  end,
  change,
}: {
  a: string
  b: string
  start: number
  end: number
  change: (s: number, e: number) => void
}) {
  return (
    <div className="pair">
      <label>
        {a}
        <input
          required
          type="time"
          value={clock(start)}
          onChange={(e) => {
            if (e.target.value) change(parseTime(e.target.value), end)
          }}
        />
      </label>
      <label>
        {b}
        <input
          required
          type="time"
          value={clock(end)}
          onChange={(e) => {
            if (e.target.value) change(start, parseTime(e.target.value))
          }}
        />
      </label>
    </div>
  )
}
export function DayPicker({ values, select }: { values: number[]; select: (i: number) => void }) {
  return (
    <div className="day-selector">
      {weekdays.map((name, i) => (
        <button type="button" key={name} onClick={() => select(i)} aria-pressed={values.includes(i)}>
          {name}
        </button>
      ))}
    </div>
  )
}
export function Add({ action, label = 'Add block' }: { action: () => void; label?: string }) {
  return (
    <button className="text-button" onClick={action}>
      <Plus size={18} />
      {label}
    </button>
  )
}
export function SelectTasksButton({ open }: { open: () => void }) {
  return (
    <button className="text-button select-tasks" aria-label="Select tasks" onClick={open}>
      <ListChecks size={18} /> Select
    </button>
  )
}
export function LiveTiming({
  start,
  end,
  left,
  progress,
}: {
  start: Date
  end: Date
  left: number
  progress: number
}) {
  const minute = minutes(new Date(+start + Math.round((+end - +start) * progress)))
  return (
    <div className="live-timing">
      <svg viewBox="0 0 42 42" width="42" height="42" fill="none" aria-hidden="true">
        <circle cx="21" cy="21" r="18" stroke="#ffffff42" strokeWidth="3" />
        <circle
          cx="21"
          cy="21"
          r="18"
          pathLength="100"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={Math.max(1, progress * 100) + ' 100'}
          transform="rotate(-90 21 21)"
        />
        <g stroke="white" strokeWidth="2" strokeLinecap="round">
          <path d="M21 21V10" transform={'rotate(' + minute * 6 + ' 21 21)'} />
          <path d="M21 21V14" transform={'rotate(' + minute / 2 + ' 21 21)'} />
        </g>
      </svg>
      <div>
        <strong>{duration(left)} left</strong>
        <span>
          {clock(minutes(start))} – {clock(minutes(end))}
        </span>
      </div>
    </div>
  )
}
type ListProps = {
  blocks: Block[]
  edit: (b: Block) => void
  canEdit?: (b: Block) => boolean
  reorder?: (bs: Block[]) => void
  done?: string[]
  toggle?: (id: string) => void
  currentId?: string
  resumeAt?: number
}
function Item({
  block,
  edit,
  canEdit,
  done,
  toggle,
  reorder,
  currentId,
  resumeAt,
}: { block: Block } & Omit<ListProps, 'blocks'>) {
  const start = Math.max(block.start, resumeAt ?? 0)
  const checked = done?.includes(block.id)
  const Row = canEdit?.(block) === false ? 'div' : 'button'
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
    disabled: !reorder || !!block.pinned,
  })
  return (
    <li
      ref={setNodeRef}
      className={'block-item' + (checked ? ' checked' : '') + (isDragging ? ' dragging' : '')}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      {reorder && !block.pinned && (
        <button
          className="grip icon-btn"
          {...attributes}
          {...listeners}
          aria-label={'Reorder ' + block.title}
        >
          <GripVertical size={18} />
        </button>
      )}
      <Row
        className="block-main"
        onClick={Row === 'button' ? () => edit(block) : undefined}
        title={Row === 'button' ? 'Edit ' + block.title : undefined}
      >
        <span className="when">{clock(start)}</span>
        <ActivityIcon kind={block.kind} title={block.title} />
        <span className="block-copy">
          <span className="block-name">
            {block.title}
            {block.pinned && <Pin size={15} role="img" aria-label="Pinned" />}
            {block.offline && <SmartphoneOff size={15} aria-label="No phone" />}
            {block.id === currentId && !checked && <small className="now-tag">Now</small>}
          </span>
          <span className="subtle">
            {start > block.start && 'Resume · '}
            {duration(block.end - start)}
          </span>
        </span>
      </Row>
      {toggle && (
        <button
          onClick={() => toggle(block.id)}
          aria-label={(checked ? 'Undo completion of ' : 'Complete ') + block.title}
          className="icon-btn check-button"
        >
          <span>{checked && <Check size={15} strokeWidth={3} />}</span>
        </button>
      )}
    </li>
  )
}
export function BlockList(props: ListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const { blocks, reorder } = props
  if (!blocks.length) return <p className="empty">The day is open. Add a block when you’re ready.</p>
  const list = (
    <ul className={'blocks' + (reorder ? ' sortable' : '')}>
      {blocks.map((b) => (
        <Item {...props} key={b.id} block={b} />
      ))}
    </ul>
  )
  if (!reorder) return list
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || over.id === active.id) return
        const moved = move(
          blocks,
          blocks.findIndex((b) => b.id === active.id),
          blocks.findIndex((b) => b.id === over.id),
        )
        if (moved !== blocks) reorder(moved)
      }}
    >
      <SortableContext items={blocks} strategy={verticalListSortingStrategy}>
        {list}
      </SortableContext>
    </DndContext>
  )
}
export function MoveControls({
  index,
  blocks,
  change,
}: {
  index: number
  blocks: Block[]
  change: (i: number) => void
}) {
  return (
    <div className="row">
      <span>Move block</span>
      <div className="flex">
        <button
          type="button"
          className="outline icon-btn"
          aria-label="Move earlier"
          disabled={!index || blocks[index - 1].pinned}
          onClick={() => change(index - 1)}
        >
          <ArrowUp size={18} />
        </button>
        <button
          type="button"
          className="outline icon-btn"
          aria-label="Move later"
          disabled={index >= blocks.length - 1 || blocks[index + 1].pinned}
          onClick={() => change(index + 1)}
        >
          <ArrowDown size={18} />
        </button>
      </div>
    </div>
  )
}
export function SmartphoneOff({ size = 18, ...rest }: { size?: number; 'aria-label'?: string }) {
  return (
    <svg
      {...rest}
      className="lucide"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 8v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2M6 3a2 2 0 0 1 1-1h10a2 2 0 0 1 2 2v11M12 18h.01M2 2l20 20" />
    </svg>
  )
}
