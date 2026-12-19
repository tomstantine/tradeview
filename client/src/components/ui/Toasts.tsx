import { Bell, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useToasts } from '../../store/toast'

export function Toasts() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="fixed bottom-12 right-3 z-[70] flex w-[340px] max-w-[calc(100vw-24px)] flex-col gap-2 sm:right-14">
      {toasts.map((t) => (
        <div key={t.id} className="flex items-start gap-3 rounded-md border border-tv-border bg-tv-panel px-3 py-2.5 shadow-xl">
          <span className="mt-0.5">
            {t.kind === 'success' ? <CheckCircle2 size={16} className="text-tv-up" /> : t.kind === 'error' ? <XCircle size={16} className="text-tv-down" /> : t.kind === 'alert' ? <Bell size={16} className="text-tv-orange" /> : <Info size={16} className="text-tv-blue" />}
          </span>
          <div className="flex-1 whitespace-pre-line text-[13px] leading-snug">{t.text}</div>
          {t.action && (
            <button
              className="text-[13px] font-semibold text-[#5b8cff] hover:underline"
              onClick={() => {
                t.action?.run()
                dismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
          <button className="text-tv-muted hover:text-tv-text" onClick={() => dismiss(t.id)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}
