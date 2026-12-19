import { useRef, useState, type ReactNode, type Ref } from 'react'
import { Eye, EyeOff, Lock, LockOpen, Magnet, Pencil, Star, Trash2, ZoomIn, ZoomOut } from 'lucide-react'
import type { ToolId } from '../../types'
import { useApp } from '../../store/app'
import { Popover } from '../ui/Popover'
import { ICONS, NAMES } from './toolIcons'
import { toast } from '../../store/toast'
import { controllers } from '../../chart/registry'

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
  const favs = useApp((s) => s.favoriteTools)
  const toggleFav = useApp((s) => s.toggleFavoriteTool)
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
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="right-start" className="w-[250px]">
        {tools.map((t) => {
          const fav = favs.includes(t)
          return (
            <div key={t} className={`group/row flex h-9 w-full items-center text-[13px] ${tool === t ? 'bg-tv-blue/15 text-[#5b8cff]' : 'hover:bg-tv-hover'}`}>
              <button onClick={() => pick(t)} className="flex h-full min-w-0 flex-1 items-center gap-3 pl-3 text-left">
                <span className="flex w-6 justify-center">{ICONS[t]}</span>
                <span className="truncate">{NAMES[t]}</span>
              </button>
              {t !== 'cross' && t !== 'cursor' && (
                <button
                  aria-label={fav ? `Remove ${NAMES[t]} from favorites` : `Add ${NAMES[t]} to favorites`}
                  aria-pressed={fav}
                  data-tip={fav ? 'Remove from favorites' : 'Add to favorites'}
                  onClick={() => toggleFav(t)}
                  className={`mr-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded hover:bg-tv-active ${fav ? 'text-white' : 'text-tv-muted opacity-40 group-hover/row:opacity-100'}`}
                >
                  <Star size={15} strokeWidth={1.5} fill={fav ? 'currentColor' : 'none'} />
                </button>
              )}
            </div>
          )
        })}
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
