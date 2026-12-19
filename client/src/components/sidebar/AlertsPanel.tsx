import { useState } from 'react'
import { AlarmClock, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useAlerts } from '../../store/alerts'
import { useUi } from '../../store/ui'
import { useApp } from '../../store/app'
import { describeAlert } from '../../alerts/engine'
import { fmtPrice } from '../../lib/format'
import { parseKey } from '../../lib/symbols'
import { PanelHeader, HeaderBtn } from './RightSidebar'
import { Empty } from '../ui/Spinner'

export function AlertList({ compact }: { compact?: boolean }) {
  const rules = useAlerts((s) => s.rules)
  const { remove, setActive } = useAlerts.getState()
  const open = useUi((s) => s.open)
  if (!rules.length) {
    return (
      <Empty
        icon={<AlarmClock size={32} />}
        title="No alerts yet"
        text="Get notified when price crosses a level, RSI hits overbought or oversold, or MACD crosses its signal."
        action={
          <button className="mt-2 h-8 rounded bg-tv-blue px-3 text-[13px] font-medium text-white" onClick={() => open({ kind: 'alert', alert: { key: useApp.getState().slots[useApp.getState().active].key } })}>
            Create alert
          </button>
        }
      />
    )
  }
  return (
    <div>
      {rules.map((r) => (
        <div key={r.id} className="group flex items-center gap-2 border-b border-tv-border px-3 py-2 hover:bg-tv-hover">
          <span className={`h-2 w-2 shrink-0 rounded-full ${r.active ? 'bg-tv-up' : 'bg-tv-dim'}`} />
          <button className="min-w-0 flex-1 text-left" onClick={() => useApp.getState().setSymbol(r.key)}>
            <div className="truncate text-[13px]">{describeAlert(r)}</div>
            <div className="truncate text-[11px] text-tv-muted">
              {r.active ? (r.once ? 'Active · once' : 'Active · every time') : r.lastTriggered ? 'Triggered · stopped' : 'Stopped'}
              {r.message && !compact ? ` · ${r.message}` : ''}
            </div>
          </button>
          <span className="flex gap-0.5 opacity-0 group-hover:opacity-100">
            <HeaderBtn tip={r.active ? 'Pause' : 'Restart'} onClick={() => setActive(r.id, !r.active)}>
              {r.active ? <Pause size={14} /> : <Play size={14} />}
            </HeaderBtn>
            <HeaderBtn tip="Edit" onClick={() => open({ kind: 'alert', alert: r })}>
              <Pencil size={14} />
            </HeaderBtn>
            <HeaderBtn tip="Delete" onClick={() => remove(r.id)}>
              <Trash2 size={14} />
            </HeaderBtn>
          </span>
        </div>
      ))}
    </div>
  )
}

export function AlertLog() {
  const events = useAlerts((s) => s.events)
  if (!events.length) return <Empty title="No alerts have fired yet" text="Triggered alerts are listed here." />
  return (
    <div>
      {events.map((e) => (
        <div key={e.id} className="border-b border-tv-border px-3 py-2">
          <div className="flex justify-between text-[11px] text-tv-muted">
            <span>{parseKey(e.key).symbol}</span>
            <span>{new Date(e.time).toLocaleString()}</span>
          </div>
          <div className="whitespace-pre-line text-[13px]">{e.message}</div>
          <div className="tabular text-[11px] text-tv-muted">at {fmtPrice(e.price)}</div>
        </div>
      ))}
    </div>
  )
}

export function AlertsPanel() {
  const [tab, setTab] = useState<'alerts' | 'log'>('alerts')
  const open = useUi((s) => s.open)
  const count = useAlerts((s) => s.events.length)
  const { clearEvents } = useAlerts.getState()
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title="Alerts">
        <HeaderBtn tip="Create alert" onClick={() => open({ kind: 'alert', alert: { key: useApp.getState().slots[useApp.getState().active].key } })}>
          <Plus size={18} />
        </HeaderBtn>
        {tab === 'log' && count > 0 && (
          <HeaderBtn tip="Clear log" onClick={clearEvents}>
            <Trash2 size={15} />
          </HeaderBtn>
        )}
      </PanelHeader>
      <div className="flex gap-1 border-b border-tv-border px-3 py-1.5">
        {(['alerts', 'log'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`h-7 rounded px-2 text-[12px] ${tab === t ? 'bg-tv-active text-tv-text' : 'text-tv-muted hover:bg-tv-hover'}`}>
            {t === 'alerts' ? 'Alerts' : `Log${count ? ` (${count})` : ''}`}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{tab === 'alerts' ? <AlertList compact /> : <AlertLog />}</div>
    </div>
  )
}
