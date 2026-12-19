import type { ReactNode } from "react"

export function Spinner({ size = 28 }: { size?: number }) {
  return (
    <div
      className="spin rounded-full border-2 border-tv-border border-t-tv-blue"
      style={{ width: size, height: size }}
      role="status"
      aria-label="Loading"
    />
  )
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
      {icon && <div className="text-tv-dim">{icon}</div>}
      <div className="text-[14px] font-medium text-tv-text">{title}</div>
      {text && <div className="max-w-[280px] text-[12px] text-tv-muted">{text}</div>}
      {action}
    </div>
  )
}
