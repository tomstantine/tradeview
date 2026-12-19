import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useApp } from '../../store/app'
import { ICONS, NAMES } from '../layout/toolIcons'

/**
 * Floating toolbar with the starred drawing tools. Drag it by the grip; its spot is saved.
 * Hidden when no tool is starred (stars live in the left toolbar's group menus).
 */
export function FavoritesBar() {
  const favs = useApp((s) => s.favoriteTools)
  const tool = useApp((s) => s.tool)
  const setTool = useApp((s) => s.setTool)
  const pos = useApp((s) => s.favBarPos)
  const barRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null)

  if (!favs.length) return null
  const shown = drag ?? pos

  const onGripDown = (e: ReactPointerEvent) => {
    const bar = barRef.current
    const parent = bar?.offsetParent as HTMLElement | null
    if (!bar || !parent) return
    e.preventDefault()
    const pr = parent.getBoundingClientRect()
    const br = bar.getBoundingClientRect()
    const dx = e.clientX - br.left
    const dy = e.clientY - br.top
    const at = (ev: PointerEvent) => ({
      x: Math.round(Math.max(0, Math.min(pr.width - br.width, ev.clientX - pr.left - dx))),
      y: Math.round(Math.max(0, Math.min(pr.height - br.height, ev.clientY - pr.top - dy))),
    })
    let last = { x: br.left - pr.left, y: br.top - pr.top }
    const move = (ev: PointerEvent) => {
      last = at(ev)
      setDrag(last)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      useApp.getState().setFavBarPos(last)
      setDrag(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div
      ref={barRef}
      role="toolbar"
      aria-label="Favorite drawing tools"
      className="absolute z-20 flex items-center gap-0.5 rounded-md border border-tv-border bg-tv-panel/95 p-1 shadow-lg shadow-black/40"
      style={
        shown
          ? { left: `clamp(0px, ${shown.x}px, calc(100% - 60px))`, top: `clamp(0px, ${shown.y}px, calc(100% - 44px))` }
          : { left: '50%', top: 8, transform: 'translateX(-50%)' }
      }
    >
      <div
        onPointerDown={onGripDown}
        onDoubleClick={() => useApp.getState().setFavBarPos(null)}
        data-tip="Drag to move · double-click to reset"
        aria-label="Move favorites toolbar"
        className="flex h-[34px] w-4 cursor-grab touch-none items-center justify-center text-tv-dim hover:text-tv-muted active:cursor-grabbing"
      >
        <svg width="6" height="14" viewBox="0 0 6 14" fill="currentColor">
          {[1, 5, 9, 13].map((y) => [<circle key={`a${y}`} cx="1" cy={y - 0.5} r="1" />, <circle key={`b${y}`} cx="5" cy={y - 0.5} r="1" />])}
        </svg>
      </div>
      {favs.map((t) => (
        <button
          key={t}
          aria-label={NAMES[t]}
          aria-pressed={tool === t}
          data-tip={NAMES[t]}
          onClick={() => setTool(tool === t ? 'cross' : t)}
          className={`flex h-[34px] w-[34px] items-center justify-center rounded ${tool === t ? 'bg-tv-blue/20 text-[#5b8cff]' : 'text-tv-text hover:bg-tv-hover'}`}
        >
          {ICONS[t]}
        </button>
      ))}
    </div>
  )
}
