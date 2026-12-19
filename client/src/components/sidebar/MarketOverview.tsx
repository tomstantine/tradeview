import { useMemo, useState } from 'react'
import { useApp } from '../../store/app'
import { tickerStore } from '../../services/market'
import { useTickers } from '../../services/market/hooks'
import { fmtPct, fmtPrice, fmtVolume } from '../../lib/format'
import { EXCHANGE_LABEL, parseKey, splitPair } from '../../lib/symbols'
import type { ExchangeId, Ticker } from '../../types'
import { PanelHeader } from './RightSidebar'
import { Empty, Spinner } from '../ui/Spinner'

const STABLE = new Set(['USDT', 'USDC', 'FDUSD', 'USD'])
type Tab = 'gainers' | 'losers' | 'active'

export function MarketOverview() {
  const activeKey = useApp((s) => s.slots[s.active].key)
  const [ex, setEx] = useState<ExchangeId>(parseKey(activeKey).exchange as ExchangeId)
  const [tab, setTab] = useState<Tab>('gainers')
  const version = useTickers([ex])

  const rows = useMemo(() => {
    void version
    const list: Ticker[] = []
    for (const t of tickerStore.all().values()) {
      const { exchange, symbol } = parseKey(t.key)
      if (exchange !== ex) continue
      if (ex !== 'demo' && (!STABLE.has(splitPair(symbol).quote) || t.quoteVolume < 1_000_000)) continue
      list.push(t)
    }
    if (tab === 'gainers') list.sort((a, b) => b.changePct - a.changePct)
    else if (tab === 'losers') list.sort((a, b) => a.changePct - b.changePct)
    else list.sort((a, b) => b.quoteVolume - a.quoteVolume)
    return list.slice(0, 30)
  }, [version, ex, tab])

  const breadth = useMemo(() => {
    void version
    let up = 0
    let down = 0
    for (const t of tickerStore.all().values()) {
      if (parseKey(t.key).exchange !== ex) continue
      if (t.changePct >= 0) up++
      else down++
    }
    return { up, down }
  }, [version, ex])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title="Market overview">
        <select className="h-7 rounded border border-tv-border bg-tv-bg px-1 text-[12px]" value={ex} onChange={(e) => setEx(e.target.value as ExchangeId)} aria-label="Exchange">
          {(['binance', 'binanceus', 'demo'] as ExchangeId[]).map((e) => (
            <option key={e} value={e}>
              {EXCHANGE_LABEL[e]}
            </option>
          ))}
        </select>
      </PanelHeader>
      {ex === 'demo' && <div className="bg-tv-orange/15 px-3 py-1.5 text-[11px] font-semibold text-tv-orange">DEMO DATA: synthetic prices, not real markets</div>}
      {breadth.up + breadth.down > 0 && (
        <div className="px-3 pt-3">
          <div className="mb-1 flex justify-between text-[11px]">
            <span className="text-tv-up">{breadth.up} advancing</span>
            <span className="text-tv-down">{breadth.down} declining</span>
          </div>
          <div className="flex h-1.5 overflow-hidden rounded">
            <div className="bg-tv-up" style={{ width: `${(breadth.up / (breadth.up + breadth.down)) * 100}%` }} />
            <div className="flex-1 bg-tv-down" />
          </div>
        </div>
      )}
      <div className="flex gap-1 px-3 py-2">
        {(
          [
            ['gainers', 'Top gainers'],
            ['losers', 'Top losers'],
            ['active', 'Most active'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`h-7 rounded px-2 text-[12px] ${tab === id ? 'bg-tv-active text-tv-text' : 'text-tv-muted hover:bg-tv-hover'}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {rows.length === 0 ? (
          breadth.up + breadth.down === 0 ? (
            <div className="flex h-32 items-center justify-center">
              <Spinner size={22} />
            </div>
          ) : (
            <Empty title="No symbols match" />
          )
        ) : (
          rows.map((t) => {
            const { symbol } = parseKey(t.key)
            return (
              <button key={t.key} onClick={() => useApp.getState().setSymbol(t.key)} className="grid h-[30px] w-full grid-cols-[1.2fr_1fr_0.8fr_0.8fr] items-center gap-1 px-3 text-left text-[12px] hover:bg-tv-hover">
                <span className="truncate font-medium">{symbol}</span>
                <span className="tabular text-right">{fmtPrice(t.last)}</span>
                <span className={`tabular text-right ${t.changePct >= 0 ? 'text-tv-up' : 'text-tv-down'}`}>{fmtPct(t.changePct)}</span>
                <span className="tabular text-right text-tv-muted">{fmtVolume(t.quoteVolume)}</span>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
