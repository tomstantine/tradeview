import { useEffect, useState } from 'react'
import { useApp } from '../../store/app'
import { isLiveKey, symbolInfo, tickerStore } from '../../services/market'
import { useTickers } from '../../services/market/hooks'
import { fmtChange, fmtPct, fmtPrice, fmtVolume } from '../../lib/format'
import { EXCHANGE_LABEL, parseKey } from '../../lib/symbols'
import type { ExchangeId, SymbolInfo } from '../../types'
import { PanelHeader } from './RightSidebar'

export function SymbolDetails({ standalone }: { standalone?: boolean }) {
  const key = useApp((s) => s.slots[s.active].key)
  const { exchange, symbol } = parseKey(key)
  useTickers([exchange as ExchangeId])
  const [info, setInfo] = useState<SymbolInfo | undefined>()
  useEffect(() => {
    let alive = true
    symbolInfo(key).then((i) => alive && setInfo(i))
    return () => {
      alive = false
    }
  }, [key])
  const t = tickerStore.get(key)
  const live = isLiveKey(key)
  const up = (t?.change ?? 0) >= 0
  const pos = t && t.high > t.low ? ((t.last - t.low) / (t.high - t.low)) * 100 : 50

  const body = (
    <div className="p-3">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-tv-panel2 text-[12px] font-bold">{(info?.base ?? symbol).slice(0, 3)}</div>
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold">{symbol}</div>
          <div className="truncate text-[12px] text-tv-muted">
            {info?.description ?? symbol} · {EXCHANGE_LABEL[exchange]}
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="tabular text-[26px] font-semibold">{t ? fmtPrice(t.last) : '—'}</span>
        <span className="text-[12px] text-tv-muted">{info?.quote}</span>
      </div>
      {t && (
        <div className={`tabular text-[14px] ${up ? 'text-tv-up' : 'text-tv-down'}`}>
          {fmtChange(t.change)} ({fmtPct(t.changePct)}) <span className="text-[11px] text-tv-muted">24h</span>
        </div>
      )}
      <div className="mt-1 text-[11px]">
        {live ? <span className="text-tv-up">● Real-time · {EXCHANGE_LABEL[exchange]}</span> : <span className="font-semibold text-tv-orange">DEMO DATA · synthetic prices, not real</span>}
      </div>
      {t && (
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-[11px] text-tv-muted">
            <span>24h low</span>
            <span>24h high</span>
          </div>
          <div className="relative h-1 rounded bg-tv-border">
            <div className="absolute top-1/2 h-2.5 w-0.5 -translate-y-1/2 bg-tv-text" style={{ left: `${Math.max(0, Math.min(100, pos))}%` }} />
          </div>
          <div className="tabular mt-1 flex justify-between text-[12px]">
            <span>{fmtPrice(t.low)}</span>
            <span>{fmtPrice(t.high)}</span>
          </div>
        </div>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-y-2 text-[12px]">
        <dt className="text-tv-muted">Volume (24h)</dt>
        <dd className="tabular text-right">{t ? `${fmtVolume(t.volume)} ${info?.base ?? ''}` : '—'}</dd>
        <dt className="text-tv-muted">Quote volume</dt>
        <dd className="tabular text-right">{t ? `${fmtVolume(t.quoteVolume)} ${info?.quote ?? ''}` : '—'}</dd>
        <dt className="text-tv-muted">Open (24h)</dt>
        <dd className="tabular text-right">{t ? fmtPrice(t.open) : '—'}</dd>
        <dt className="text-tv-muted">Asset class</dt>
        <dd className="text-right capitalize">{info?.assetClass ?? '—'}</dd>
        <dt className="text-tv-muted">Last update</dt>
        <dd className="tabular text-right">{t ? new Date(t.updated).toLocaleTimeString() : '—'}</dd>
      </dl>
    </div>
  )
  if (!standalone) return body
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title="Symbol details" />
      <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
    </div>
  )
}
