import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface Props {
  title: ReactNode
  onClose: () => void
  children: ReactNode
  width?: number
  footer?: ReactNode
  bodyClass?: string
}

export function Modal({ title, onClose, children, width = 480, footer, bodyClass = 'p-4' }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        className="flex max-h-[86vh] max-w-[96vw] flex-col rounded-md border border-tv-border bg-tv-panel shadow-2xl"
        style={{ width }}
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-tv-border px-4">
          <div className="text-[16px] font-semibold text-tv-text">{title}</div>
          <button className="rounded p-1 text-tv-muted hover:bg-tv-hover hover:text-tv-text" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className={`min-h-0 flex-1 overflow-auto ${bodyClass}`}>{children}</div>
        {footer && <div className="flex shrink-0 justify-end gap-2 border-t border-tv-border px-4 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Button({ children, onClick, primary, disabled, className = '', type = 'button' }: {
  children: ReactNode; onClick?: () => void; primary?: boolean; disabled?: boolean; className?: string; type?: 'button' | 'submit'
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`h-8 rounded px-4 text-[13px] font-medium transition-colors disabled:opacity-40 ${
        primary ? 'bg-tv-blue text-white hover:bg-tv-blue-hover' : 'border border-tv-border text-tv-text hover:bg-tv-hover'
      } ${className}`}
    >
      {children}
    </button>
  )
}
