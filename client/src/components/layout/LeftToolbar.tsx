import { useRef, useState, type ReactNode, type Ref } from 'react'
import {
  Brush, Circle, Crosshair, Eye, EyeOff, Lock, LockOpen, Magnet, MousePointer2, Pencil, RectangleHorizontal, Ruler, Trash2, Type,
  ZoomIn, ZoomOut,
} from 'lucide-react'
import type { ToolId } from '../../types'
import { useApp } from '../../store/app'
import { Popover } from '../ui/Popover'
import { DRAWING_TOOLS } from '../../chart/drawings/tools'
import { toast } from '../../store/toast'
import { controllers } from '../../chart/registry'

const I = ({ d, children }: { d?: string; children?: ReactNode }) => (
  <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
    {d && <path d={d} />}
    {children}
  </svg>
)

const dot = (x: number, y: number) => <circle cx={x} cy={y} r="1.8" fill="currentColor" stroke="none" />

const ICONS: Record<ToolId, ReactNode> = {
  cross: <Crosshair size={20} strokeWidth={1.3} />,
  cursor: <MousePointer2 size={19} strokeWidth={1.3} />,
  trendline: <I d="M4 18L18 4">{dot(4, 18)}{dot(18, 4)}</I>,
  ray: <I d="M4 18L20 2">{dot(4, 18)}{dot(11, 11)}</I>,
  extended: <I d="M1 21L21 1">{dot(7, 15)}{dot(15, 7)}</I>,
  hline: <I d="M2 11h18">{dot(11, 11)}</I>,
  vline: <I d="M11 2v18">{dot(11, 11)}</I>,
  channel: <I d="M3 14L15 6M7 18L19 10">{dot(3, 14)}{dot(15, 6)}{dot(13, 14)}</I>,
  fib: <I d="M3 4h16M3 9h16M3 13h16M3 18h16"><path d="M5 18L17 4" strokeDasharray="2 2" /></I>,
  fibext: <I d="M3 18l5-12 4 7M12 6h8M12 10h8M12 14h8" />,
  rect: <RectangleHorizontal size={20} strokeWidth={1.3} />,
  ellipse: <Circle size={19} strokeWidth={1.3} />,
  brush: <Brush size={19} strokeWidth={1.3} />,
  text: <Type size={19} strokeWidth={1.3} />,
  pricerange: <I d="M11 3v16M8 6l3-3 3 3M8 16l3 3 3-3M4 3h14M4 19h14" />,
  long: <I d="M3 3h16v8H3zM3 11h16v8H3z"><path d="M3 7h16" opacity=".0" /><path d="M6 9l3-3 3 2 4-4" /></I>,
  short: <I d="M3 3h16v8H3zM3 11h16v8H3z"><path d="M6 13l3 3 3-2 4 4" /></I>,
  measure: <Ruler size={19} strokeWidth={1.3} />,
  highlighter: <I d="M5 19l3-1 9-9-3-3-9 9-1 3zM12 6l4 4M3 21h8" />,
  arrowmarker: <I d="M4 18l9-9-2-2h7v7l-2-2-9 9z" />,
  arrow: <I d="M4 18L17 5M10 5h7v7">{dot(4, 18)}</I>,
  arrowup: <I d="M11 3l7 8h-4v8H8v-8H4z" />,
  arrowdown: <I d="M11 19l7-8h-4V3H8v8H4z" />,
  rotrect: <I d="M11 2l9 9-9 9-9-9z">{dot(11, 2)}{dot(20, 11)}{dot(11, 20)}</I>,
  path: <I d="M3 15l5-5 5 5 6-8M15 7h4v4">{dot(3, 15)}{dot(8, 10)}{dot(13, 15)}</I>,
  circle: <I><circle cx="11" cy="11" r="8" />{dot(11, 11)}{dot(19, 11)}</I>,
  polyline: <I d="M5 6l7-2 6 5-3 8H5z">{dot(5, 6)}{dot(12, 4)}{dot(18, 9)}{dot(15, 17)}{dot(5, 17)}</I>,
  triangle: <I d="M5 4v14h13z">{dot(5, 4)}{dot(5, 18)}{dot(18, 18)}</I>,
  arc: <I d="M4 18C4 9 12 4 18 4L4 18z">{dot(4, 18)}{dot(18, 4)}</I>,
  curve: <I d="M4 18C5 9 10 5 18 4">{dot(4, 18)}{dot(18, 4)}</I>,
  doublecurve: <I d="M4 19C4 12 18 10 18 3">{dot(4, 19)}{dot(18, 3)}</I>,
}

const NAMES: Record<ToolId, string> = {
  cross: 'Cross',
  cursor: 'Arrow',
  ...Object.fromEntries(Object.values(DRAWING_TOOLS).map((t) => [t.type, t.label + (t.shortcut ? ` (${t.shortcut})` : '')])),
} as Record<ToolId, string>

const GROUPS: { id: string; tools: ToolId[] }[] = [
  { id: 'cursors', tools: ['cross', 'cursor'] },
  { id: 'lines', tools: ['trendline', 'ray', 'extended', 'hline', 'vline', 'channel'] },
  { id: 'fib', tools: ['fib', 'fibext'] },
  { id: 'brushes', tools: ['brush', 'highlighter'] },
  { id: 'arrows', tools: ['arrowmarker', 'arrow', 'arrowup', 'arrowdown'] },
  { id: 'shapes', tools: ['rect', 'rotrect', 'path', 'circle', 'ellipse', 'polyline', 'triangle', 'arc', 'curve', 'doublecurve'] },
  { id: 'text', tools: ['text'] },
  { id: 'projection', tools: ['long', 'short', 'pricerange'] },
  { id: 'measure', tools: ['measure'] },
]

function ToolButton({ children, tip, active, onClick, btnRef, className = '', onMenu }: {
  children: ReactNode; tip: string; active?: boolean; onClick?: () => void; btnRef?: Ref<HTMLButtonElement>; className?: string
  /** Opens the group's menu: right-click, or press and hold on touch screens. */
  onMenu?: () => void
}) {
  const [hold, setHold] = useState<number | null>(null)
  const held = useRef(false)
  const cancel = () => {
    if (hold != null) clearTimeout(hold)
    setHold(null)
  }
  return (
    <button
      ref={btnRef}
      onContextMenu={onMenu ? (e) => { e.preventDefault(); onMenu() } : undefined}
      onPointerDown={onMenu ? (e) => {
        held.current = false
        if (e.pointerType !== 'mouse') setHold(window.setTimeout(() => { held.current = true; onMenu() }, 450))
      } : undefined}
      onPointerUp={onMenu ? cancel : undefined}
      onPointerLeave={onMenu ? cancel : undefined}
      onClickCapture={(e) => { if (held.current) { held.current = false; e.stopPropagation(); e.preventDefault() } }}
      data-tip={tip}
      data-tip-side="right"
      aria-label={tip}
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-[38px] w-[38px] items-center justify-center rounded transition-colors ${active ? 'bg-tv-blue/15 text-[#5b8cff]' : 'text-tv-text hover:bg-tv-hover'} ${className}`}
    >
      {children}
    </button>
  )
}

function Group({ tools }: { tools: ToolId[] }) {
  const tool = useApp((s) => s.tool)
  const setTool = useApp((s) => s.setTool)
  const [last, setLast] = useState<ToolId>(tools[0])
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null)
  const current = tools.includes(tool) ? tool : last
  const pick = (t: ToolId) => {
    setLast(t)
    setTool(t)
    setOpen(false)
  }
  return (
    <div ref={setAnchor} className="group/tool relative">
      <ToolButton tip={tools.length > 1 ? `${NAMES[current]} · ${tools.length} tools, use the arrow or right-click for more` : NAMES[current]} onMenu={tools.length > 1 ? () => setOpen(true) : undefined} active={tools.includes(tool)} onClick={() => setTool(tool === current && current !== 'cross' && current !== 'cursor' ? 'cross' : current)}>
        {ICONS[current]}
      </ToolButton>
      {tools.length > 1 && (
        <button
          aria-label="More tools"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="absolute -right-[3px] top-0 flex h-full w-[11px] items-center justify-center rounded-r text-tv-muted/70 hover:bg-tv-hover hover:text-tv-text group-hover/tool:text-tv-text"
        >
          <svg width="5" height="8" viewBox="0 0 5 8"><path d="M1 1l3 3-3 3" stroke="currentColor" strokeWidth="1.3" fill="none" /></svg>
        </button>
      )}
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="right-start" className="w-[230px]">
        {tools.map((t) => (
          <button key={t} onClick={() => pick(t)} className={`flex h-9 w-full items-center gap-3 px-3 text-left text-[13px] ${tool === t ? 'bg-tv-blue/15 text-[#5b8cff]' : 'hover:bg-tv-hover'}`}>
            <span className="flex w-6 justify-center">{ICONS[t]}</span>
            {NAMES[t]}
          </button>
        ))}
      </Popover>
    </div>
  )
}

export function LeftToolbar() {
  const magnet = useApp((s) => s.magnet)
  const keep = useApp((s) => s.keepDrawing)
  const locked = useApp((s) => s.drawingsLocked)
  const hidden = useApp((s) => s.drawingsHidden)
  const toggle = useApp((s) => s.toggle)
  const count = useApp((s) => s.drawings[s.slots[s.active].key]?.length ?? 0)

  const removeAll = () => {
    const s = useApp.getState()
    const key = s.slots[s.active].key
    if (!count) {
      toast('There are no drawings on this symbol', 'info')
      return
    }
    s.clearDrawings(key)
    toast(`Removed ${count} drawing${count > 1 ? 's' : ''}`, 'info', { label: 'Undo', run: () => useApp.getState().undo() })
  }

  const zoom = (f: number) => {
    const s = useApp.getState()
    controllers.get(s.active)?.zoom(f)
  }

  return (
    <nav className="flex w-[46px] shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-tv-border bg-tv-bg py-1 [scrollbar-width:none]" aria-label="Drawing tools">
      {GROUPS.map((g) => (
        <Group key={g.id} tools={g.tools} />
      ))}
      <div className="my-1 h-px w-7 bg-tv-border" />
      <ToolButton tip="Zoom in" onClick={() => zoom(0.8)}>
        <ZoomIn size={19} strokeWidth={1.3} />
      </ToolButton>
      <ToolButton tip="Zoom out" onClick={() => zoom(1.25)}>
        <ZoomOut size={19} strokeWidth={1.3} />
      </ToolButton>
      <div className="my-1 h-px w-7 bg-tv-border" />
      <ToolButton tip={magnet ? 'Magnet mode: on (snaps to OHLC). Hold Ctrl for a temporary magnet.' : 'Magnet mode (snaps to OHLC)'} active={magnet} onClick={() => toggle('magnet')}>
        <Magnet size={19} strokeWidth={1.3} />
      </ToolButton>
      <ToolButton tip={keep ? 'Stay in drawing mode: on' : 'Stay in drawing mode'} active={keep} onClick={() => toggle('keepDrawing')}>
        <Pencil size={18} strokeWidth={1.3} />
      </ToolButton>
      <ToolButton tip={locked ? 'Unlock all drawings' : 'Lock all drawings'} active={locked} onClick={() => toggle('drawingsLocked')}>
        {locked ? <Lock size={18} strokeWidth={1.3} /> : <LockOpen size={18} strokeWidth={1.3} />}
      </ToolButton>
      <ToolButton tip={hidden ? 'Show all drawings' : 'Hide all drawings'} active={hidden} onClick={() => toggle('drawingsHidden')}>
        {hidden ? <EyeOff size={18} strokeWidth={1.3} /> : <Eye size={18} strokeWidth={1.3} />}
      </ToolButton>
      <ToolButton tip={`Remove ${count} drawing${count === 1 ? '' : 's'}`} onClick={removeAll}>
        <Trash2 size={18} strokeWidth={1.3} />
      </ToolButton>
    </nav>
  )
}
