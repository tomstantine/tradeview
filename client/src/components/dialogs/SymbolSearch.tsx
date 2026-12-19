import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Search, Plus, Check } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { useUi } from '../../store/ui'
import { useApp } from '../../store/app'
import { searchSymbols, useExchangeStatus } from '../../services/market'
import { EXCHANGE_LABEL, makeKey } from '../../lib/symbols'
import type { AssetClass, ExchangeId, SymbolInfo } from '../../types'
import { Spinner } from '../ui/Spinner'
import { toast } from '../../store/toast'

const SOURCES: { id: 'all' | ExchangeId; label: string }[] = [
  { id: 'all', label: 'All sources' },
  { id: 'binance', label: 'Binance' },
  { id: 'binanceus', label: 'Binance.US' },
  { id: 'demo', label: 'Demo' },
]

const CLASSES: { id: 'all' | AssetClass; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'crypto', label: 'Crypto' },
  { id: 'stock', label: 'Stocks' },
  { id: 'forex', label: 'Forex' },
  { id: 'commodity', label: 'Commodities' },
  { id: 'index', label: 'Indices' },
]

export function SymbolSearch({ mode, initial = '' }: { mode: 'chart' | 'watchlist' | 'compare'; initial?: string }) {
  const close = useUi((s) => s.close)
  const [q, setQ] = useState(initial)
  const [source, setSource] = useState<'all' | ExchangeId>('all')
  const [cls, setCls] = useState<'all' | AssetClass>('all')
  const [results, setResults] = useState<SymbolInfo[] | null>(null)
  const [sel, setSel] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const status = useExchangeStatus()
  const wlKeys = useApp((s) => s.watchlists.find((w) => w.id === s.activeWatchlist)?.keys ?? [])

  useEffect(() => {
    let alive = true
    setResults(null)
    const exchanges: ExchangeId[] = source === 'all' ? ['binance', 'binanceus', 'demo'] : [source]
    const t = setTimeout(() => {
      searchSymbols(q, exchanges, 150).then((r) => {
        if (!alive) return
        setResults(cls === 'all' ? r : r.filter((s) => s.assetClass === cls))
        setSel(0)
      })
    }, 120)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [q, source, cls])

  const pick = (s: SymbolInfo) => {
    const key = makeKey(s.exchange, s.symbol)
    if (mode === 'watchlist') {
      useApp.getState().addToWatchlist(key)
      toast(`${s.symbol} added to the watchlist`, 'success')
      return
    }
    useApp.getState().setSymbol(key)
    close()
  }

  const onKey = (e: KeyboardEvent) => {
    if (!results?.length) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSel((i) => Math.min(results.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSel((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      pick(results[sel])
    }
  }

  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  const unreachable = (['binance', 'binanceus'] as ExchangeId[]).filter((e) => status[e].state === 'error' && (source === 'all' || source === e))

  return (
    <Modal title={mode === 'watchlist' ? 'Add symbol' : 'Symbol search'} onClose={close} width={720} bodyClass="flex min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-tv-border px-4 py-2">
        <Search size={18} className="text-tv-muted" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={onKey}
          placeholder="Symbol, e.g. BTCUSDT, ETH, AAPL"
          className="h-9 flex-1 bg-transparent text-[16px] uppercase outline-none placeholder:normal-case placeholder:text-tv-dim"
          aria-label="Search symbols"
        />
      </div>
      <div className="flex flex-wrap gap-1 px-4 py-2">
        {SOURCES.map((s) => (
          <button key={s.id} onClick={() => setSource(s.id)} className={`h-7 rounded-full px-3 text-[12px] ${source === s.id ? 'bg-tv-text text-tv-bg' : 'border border-tv-border text-tv-text hover:bg-tv-hover'}`}>
            {s.label}
          </button>
        ))}
        <span className="mx-1 w-px bg-tv-border" />
        {CLASSES.map((c) => (
          <button key={c.id} onClick={() => setCls(c.id)} className={`h-7 rounded-full px-3 text-[12px] ${cls === c.id ? 'bg-tv-active text-tv-text' : 'text-tv-muted hover:bg-tv-hover'}`}>
            {c.label}
          </button>
        ))}
      </div>
      {unreachable.length > 0 && (
        <div className="mx-4 mb-2 rounded bg-tv-down/10 px-3 py-1.5 text-[12px] text-tv-down">
          {unreachable.map((e) => EXCHANGE_LABEL[e]).join(' and ')} unreachable from this network: {status[unreachable[0]].message}
        </div>
      )}
      <div ref={listRef} className="h-[420px] overflow-y-auto border-t border-tv-border">
        {results == null ? (
          <div className="flex h-full items-center justify-center">
            <Spinner />
          </div>
        ) : results.length === 0 ? (
          <div className="flex h-full items-center justify-center text-tv-muted">No symbols match "{q}"</div>
        ) : (
          results.map((s, i) => {
            const key = makeKey(s.exchange, s.symbol)
            const inList = wlKeys.includes(key)
            return (
              <button
                key={key}
                data-i={i}
                onMouseEnter={() => setSel(i)}
                onClick={() => pick(s)}
                className={`flex h-10 w-full items-center gap-3 px-4 text-left ${sel === i ? 'bg-tv-hover' : ''}`}
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-tv-panel2 text-[9px] font-bold">{s.base.slice(0, 3)}</span>
                <span className="w-[140px] shrink-0 truncate font-semibold">{s.symbol}</span>
                <span className="min-w-0 flex-1 truncate text-tv-muted">{s.description}</span>
                <span className="text-[11px] capitalize text-tv-muted">{s.assetClass}</span>
                <span className={`w-[86px] text-right text-[11px] ${s.exchange === 'demo' ? 'font-bold text-tv-orange' : 'text-tv-text'}`}>
                  {s.exchange === 'demo' ? 'DEMO' : EXCHANGE_LABEL[s.exchange]}
                </span>
                {mode === 'watchlist' && <span className="w-5 text-tv-muted">{inList ? <Check size={15} className="text-tv-up" /> : <Plus size={15} />}</span>}
              </button>
            )
          })
        )}
      </div>
      <div className="border-t border-tv-border px-4 py-2 text-[11px] text-tv-muted">↑ ↓ to move · Enter to select · Esc to close. Demo symbols use synthetic prices.</div>
    </Modal>
  )
}
