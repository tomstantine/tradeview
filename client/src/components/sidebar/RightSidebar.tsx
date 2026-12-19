import type { ReactNode } from 'react'
import { AlarmClock, Info, List, Newspaper, Globe } from 'lucide-react'
import { useApp, type RightPanel } from '../../store/app'
import { WatchlistPanel } from './WatchlistPanel'
import { AlertsPanel } from './AlertsPanel'
import { SymbolDetails } from './SymbolDetails'
import { MarketOverview } from './MarketOverview'
import { NewsPanel } from './NewsPanel'

const ITEMS: { id: Exclude<RightPanel, null>; label: string; icon: ReactNode }[] = [
  { id: 'watchlist', label: 'Watchlist', icon: <List size={20} strokeWidth={1.4} /> },
  { id: 'alerts', label: 'Alerts', icon: <AlarmClock size={20} strokeWidth={1.4} /> },
  { id: 'details', label: 'Symbol details', icon: <Info size={20} strokeWidth={1.4} /> },
  { id: 'overview', label: 'Market overview', icon: <Globe size={20} strokeWidth={1.4} /> },
  { id: 'news', label: 'News', icon: <Newspaper size={20} strokeWidth={1.4} /> },
]

export function RightSidebar() {
  const panel = useApp((s) => s.rightPanel)
  const setPanel = useApp((s) => s.setRightPanel)
  return (
    <>
      {panel && (
        <aside className="absolute inset-y-0 right-[46px] z-30 flex w-[300px] shrink-0 flex-col border-l border-tv-border bg-tv-bg shadow-2xl md:static md:shadow-none">
          {panel === 'watchlist' && <WatchlistPanel />}
          {panel === 'alerts' && <AlertsPanel />}
          {panel === 'details' && <SymbolDetails standalone />}
          {panel === 'overview' && <MarketOverview />}
          {panel === 'news' && <NewsPanel />}
        </aside>
      )}
      <nav className="flex w-[46px] shrink-0 flex-col items-center gap-1 border-l border-tv-border bg-tv-bg py-2" aria-label="Widgets">
        {ITEMS.map((it) => (
          <button
            key={it.id}
            data-tip={it.label}
            data-tip-side="right"
            aria-label={it.label}
            aria-pressed={panel === it.id}
            onClick={() => setPanel(it.id)}
            className={`flex h-10 w-10 items-center justify-center rounded transition-colors ${panel === it.id ? 'bg-tv-blue/15 text-[#5b8cff]' : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'}`}
          >
            {it.icon}
          </button>
        ))}
      </nav>
    </>
  )
}

export function PanelHeader({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex h-[38px] shrink-0 items-center justify-between border-b border-tv-border px-3">
      <div className="min-w-0 truncate text-[14px] font-semibold">{title}</div>
      <div className="flex items-center gap-0.5">{children}</div>
    </div>
  )
}

export function HeaderBtn({ children, tip, onClick, active }: { children: ReactNode; tip: string; onClick: () => void; active?: boolean }) {
  return (
    <button data-tip={tip} aria-label={tip} onClick={onClick} className={`flex h-7 w-7 items-center justify-center rounded ${active ? 'text-[#5b8cff]' : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'}`}>
      {children}
    </button>
  )
}
