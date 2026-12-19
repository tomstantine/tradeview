import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  anchor: HTMLElement | null
  open: boolean
  onClose: () => void
  children: ReactNode
  placement?: 'bottom-start' | 'bottom-end' | 'right-start' | 'top-start'
  className?: string
}

/** Floating menu anchored to an element; closes on outside click or Escape. */
export function Popover({ anchor, open, onClose, children, placement = 'bottom-start', className = '' }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: -9999, top: -9999 })

  useLayoutEffect(() => {
    if (!open || !anchor || !ref.current) return
    const a = anchor.getBoundingClientRect()
    const m = ref.current.getBoundingClientRect()
    let left = placement === 'bottom-end' ? a.right - m.width : placement === 'right-start' ? a.right + 4 : a.left
    let top = placement === 'right-start' ? a.top : placement === 'top-start' ? a.top - m.height - 4 : a.bottom + 4
    left = Math.max(4, Math.min(window.innerWidth - m.width - 4, left))
    top = Math.max(4, Math.min(window.innerHeight - m.height - 4, top))
    setPos({ left, top })
  }, [open, anchor, placement])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (ref.current?.contains(t) || anchor?.contains(t)) return
      onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, anchor, onClose])

  if (!open) return null
  return createPortal(
    <div
      ref={ref}
      className={`fixed z-50 min-w-[180px] rounded-md border border-tv-border bg-tv-panel py-1 shadow-[0_4px_24px_rgba(0,0,0,0.5)] ${className}`}
      style={pos}
    >
      {children}
    </div>,
    document.body,
  )
}

export function MenuItem({ icon, label, hint, onClick, active, danger, disabled }: {
  icon?: ReactNode; label: ReactNode; hint?: ReactNode; onClick?: () => void; active?: boolean; danger?: boolean; disabled?: boolean
}) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={`flex h-8 w-full items-center gap-3 px-3 text-left text-[13px] disabled:opacity-40 ${
        active ? 'bg-tv-blue/15 text-[#5b8cff]' : danger ? 'text-tv-down hover:bg-tv-hover' : 'text-tv-text hover:bg-tv-hover'
      }`}
    >
      {icon && <span className="flex w-5 justify-center text-tv-muted">{icon}</span>}
      <span className="flex-1 truncate">{label}</span>
      {hint && <span className="text-[11px] text-tv-muted">{hint}</span>}
    </button>
  )
}

export function MenuDivider() {
  return <div className="my-1 h-px bg-tv-border" />
}

export function MenuTitle({ children }: { children: ReactNode }) {
  return <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-tv-muted">{children}</div>
}
