import type { ReactNode, PointerEvent as RPointerEvent } from 'react'
import { lazy, Suspense, useRef } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useApp, type BottomTab } from '../../store/app'
import { useTrading } from '../../store/trading'
import { useAlerts } from '../../store/alerts'
import { WatchlistDetails } from './WatchlistDetails'
import { OrdersTab, PositionsTab, HistoryTab } from './TradingTabs'
import { AlertList, AlertLog } from '../sidebar/AlertsPanel'
import { Spinner } from '../ui/Spinner'

const StrategyTester = lazy(() => import('./StrategyTester'))
const ScriptEditor = lazy(() => import('./ScriptEditor'))

const TABS: { id: BottomTab; label: string }[] = [
  { id: 'watchlist', label: 'Watchlist Details' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'history', label: 'Trading History' },
  { id: 'orders', label: 'Orders' },
  { id: 'positions', label: 'Positions' },
  { id: 'strategy', label: 'Strategy Tester' },
  { id: 'script', label: 'Script Editor' },
]

export function BottomPanel() {
  const open = useApp((s) => s.bottomOpen)
  const tab = useApp((s) => s.bottomTab)
  const height = useApp((s) => s.bottomHeight)
  const setBottom = useApp((s) => s.setBottom)
  const openOrders = useTrading((s) => s.orders.filter((o) => o.status === 'open').length)
  const positions = useTrading((s) => s.positions.length)
  const activeAlerts = useAlerts((s) => s.rules.filter((r) => r.active).length)
  const dragRef = useRef<{ y: number; h: number } | null>(null)

  const badge: Partial<Record<BottomTab, number>> = { orders: openOrders, positions, alerts: activeAlerts }

  const onDrag = (e: RPointerEvent) => {
    dragRef.current = { y: e.clientY, h: height }
    const move = (ev: PointerEvent) => {
      if (!dragRef.current) return
      const h = Math.max(120, Math.min(window.innerHeight * 0.75, dragRef.current.h + dragRef.current.y - ev.clientY))
      setBottom({ bottomHeight: h, bottomOpen: true })
    }
    const up = () => {
      dragRef.current = null
      window.removeEventListener('pointermove', move)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, { once: true })
  }

  return (
    <section className="flex shrink-0 flex-col border-t border-tv-border bg-tv-bg" style={{ height: open ? height : 34 }} aria-label="Trading panel">
      {open && <div className="-mt-[3px] h-[5px] shrink-0 cursor-row-resize hover:bg-tv-blue/40" onPointerDown={onDrag} role="separator" aria-label="Resize panel" />}
      <div className="flex h-[32px] shrink-0 items-center gap-0.5 overflow-x-auto px-1 [scrollbar-width:none]">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setBottom({ bottomTab: t.id, bottomOpen: !(open && tab === t.id) })}
            className={`flex h-[26px] shrink-0 items-center gap-1.5 rounded px-2.5 text-[13px] ${open && tab === t.id ? 'bg-tv-active text-tv-text' : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'}`}
          >
            {t.label}
            {!!badge[t.id] && <span className="rounded-full bg-tv-blue px-1.5 text-[10px] font-bold text-white">{badge[t.id]}</span>}
          </button>
        ))}
        <div className="flex-1" />
        <button
          data-tip={open ? 'Collapse panel' : 'Open panel'}
          className="flex h-[26px] w-[26px] items-center justify-center rounded text-tv-muted hover:bg-tv-hover hover:text-tv-text"
          onClick={() => setBottom({ bottomOpen: !open })}
        >
          {open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      </div>
      {open && (
        <div className="min-h-0 flex-1 overflow-hidden border-t border-tv-border">
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center">
                <Spinner />
              </div>
            }
          >
            {tab === 'watchlist' && <WatchlistDetails />}
            {tab === 'alerts' && (
              <div className="grid h-full grid-cols-1 md:grid-cols-2">
                <div className="min-h-0 overflow-y-auto border-r border-tv-border">
                  <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-tv-muted">Alerts</div>
                  <AlertList />
                </div>
                <div className="min-h-0 overflow-y-auto">
                  <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-tv-muted">Alert history</div>
                  <AlertLog />
                </div>
              </div>
            )}
            {tab === 'history' && <HistoryTab />}
            {tab === 'orders' && <OrdersTab />}
            {tab === 'positions' && <PositionsTab />}
            {tab === 'strategy' && <StrategyTester />}
            {tab === 'script' && <ScriptEditor />}
          </Suspense>
        </div>
      )}
    </section>
  )
}

export function Th({ children, right }: { children?: ReactNode; right?: boolean }) {
  return <th className={`sticky top-0 z-[1] h-8 bg-tv-bg px-3 font-normal text-tv-muted ${right ? 'text-right' : 'text-left'}`}>{children}</th>
}

export function Td({ children, right, className = '' }: { children?: ReactNode; right?: boolean; className?: string }) {
  return <td className={`h-8 whitespace-nowrap px-3 ${right ? 'tabular text-right' : ''} ${className}`}>{children}</td>
}
