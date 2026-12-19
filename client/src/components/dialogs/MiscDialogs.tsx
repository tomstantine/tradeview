import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Modal, Button } from '../ui/Modal'
import { useUi } from '../../store/ui'
import { useApp } from '../../store/app'
import { parseKey } from '../../lib/symbols'
import { TF_BY_ID, parseTimeframe } from '../../lib/timeframes'
import { toast } from '../../store/toast'

export function LayoutsDialog() {
  const close = useUi((s) => s.close)
  const layouts = useApp((s) => s.savedLayouts)
  const sorted = [...layouts].sort((a, b) => b.savedAt - a.savedAt)
  return (
    <Modal title="Saved layouts" onClose={close} width={520} bodyClass="p-0" footer={<Button onClick={close}>Close</Button>}>
      {sorted.length === 0 ? (
        <div className="p-6 text-center text-tv-muted">No saved layouts yet. Use Save in the top bar.</div>
      ) : (
        sorted.map((l) => (
          <div key={l.id} className="group flex items-center border-b border-tv-border hover:bg-tv-hover">
            <button
              className="min-w-0 flex-1 px-4 py-2.5 text-left"
              onClick={() => {
                useApp.getState().loadLayout(l)
                toast(`Loaded "${l.name}"`, 'success')
                close()
              }}
            >
              <div className="truncate text-[14px]">{l.name}</div>
              <div className="truncate text-[12px] text-tv-muted">
                {l.slots.slice(0, Number(l.layout[0])).map((s) => `${parseKey(s.key).symbol} ${TF_BY_ID[s.timeframe].label}`).join(' · ')} · {new Date(l.savedAt).toLocaleString()}
              </div>
            </button>
            <button className="mr-3 hidden rounded p-1 text-tv-muted hover:text-tv-down group-hover:block" onClick={() => useApp.getState().deleteLayout(l.id)} aria-label={`Delete ${l.name}`}>
              <Trash2 size={15} />
            </button>
          </div>
        ))
      )}
    </Modal>
  )
}

const SHORTCUTS: [string, string][] = [
  ['Type any letter', 'Symbol search'],
  ['Type a number, Enter', 'Change interval (e.g. 5, 15, 1h, D)'],
  ['/', 'Indicators'],
  ['Alt + T', 'Trend line'],
  ['Alt + H', 'Horizontal line'],
  ['Alt + V', 'Vertical line'],
  ['Alt + F', 'Fib retracement'],
  ['Alt + Shift + R', 'Rectangle'],
  ['Alt + A', 'Create alert'],
  ['Alt + R', 'Reset chart view'],
  ['Esc', 'Cancel drawing / back to cursor'],
  ['Delete / Backspace', 'Remove selected drawing'],
  ['Ctrl + Z / Ctrl + Y', 'Undo / Redo'],
  ['Ctrl + S', 'Save layout'],
  ['Shift + F', 'Fullscreen'],
  ['Shift + →', 'Replay: next bar'],
  ['Ctrl (hold) while drawing', 'Temporary magnet'],
  ['Mouse wheel / drag', 'Zoom / scroll the chart'],
  ['Right click', 'Context menu'],
  ['Double click a drawing', 'Drawing settings'],
]

export function ShortcutsDialog() {
  const close = useUi((s) => s.close)
  return (
    <Modal title="Keyboard shortcuts" onClose={close} width={480}>
      <div className="grid grid-cols-[1fr_1.3fr] gap-y-2 text-[13px]">
        {SHORTCUTS.map(([k, v]) => (
          <div key={k} className="contents">
            <span className="font-mono text-[12px] text-[#5b8cff]">{k}</span>
            <span>{v}</span>
          </div>
        ))}
      </div>
    </Modal>
  )
}

export function IntervalDialog({ initial }: { initial: string }) {
  const close = useUi((s) => s.close)
  const [v, setV] = useState(initial)
  const tf = parseTimeframe(v)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onMouseDown={close}>
      <form
        onMouseDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          if (tf) useApp.getState().setTimeframe(tf)
          else toast(`"${v}" is not a supported interval`, 'error')
          close()
        }}
        className="w-[260px] rounded-md border border-tv-border bg-tv-panel p-4 shadow-2xl"
      >
        <div className="mb-2 text-[13px] text-tv-muted">Change interval</div>
        <input
          autoFocus
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && close()}
          className="tf-input w-full text-[18px]"
          aria-label="Interval"
        />
        <div className={`mt-2 text-[12px] ${tf ? 'text-tv-text' : 'text-tv-down'}`}>{tf ? `→ ${TF_BY_ID[tf].label}` : 'Not a valid interval'}</div>
      </form>
    </div>
  )
}
