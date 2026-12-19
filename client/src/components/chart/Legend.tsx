import { useEffect, useState, type ReactNode } from 'react'
import { Eye, EyeOff, Settings2, X, ArrowUp } from 'lucide-react'
import type { LegendData } from '../../chart/ChartController'
import type { Emitter } from '../../lib/emitter'
import type { ChartSlot } from '../../types'
import { fmtPrice, fmtVolume, pricePrecision } from '../../lib/format'
import { EXCHANGE_LABEL, parseKey } from '../../lib/symbols'
import { TF_BY_ID } from '../../lib/timeframes'
import { useApp } from '../../store/app'
import { useUi } from '../../store/ui'
import { useTrading } from '../../store/trading'
import { indicatorLabel } from '../../indicators/defs'
import { latestPrice } from '../../services/prices'
import { toast } from '../../store/toast'

interface Props {
  index: number
  slot: ChartSlot
  bus: Emitter<LegendData>
  live: boolean
  exchangeOk: boolean
}

export function Legend({ index, slot, bus, live, exchangeOk }: Props) {
  const [d, setD] = useState<LegendData | null>(null)
  useEffect(() => bus.on(setD), [bus])
  const { exchange, symbol } = parseKey(slot.key)
  const bar = d?.bar
  const prec = bar ? pricePrecision(bar.close) : 2
  const up = bar ? bar.close >= bar.open : true
  const chg = bar && d?.prevClose != null ? bar.close - d.prevClose : null
  const chgPct = chg != null && d?.prevClose ? (chg / d.prevClose) * 100 : null
  const valColor = up ? 'text-tv-up' : 'text-tv-down'
  const open = useUi((s) => s.open)
  const quickQty = useTrading((s) => s.quickQty)
  const setQuickQty = useTrading((s) => s.setQuickQty)

  const trade = (side: 'buy' | 'sell') => {
    const price = latestPrice(slot.key) ?? bar?.close
    if (!price) return
    useTrading.getState().placeOrder({ key: slot.key, side, type: 'market', qty: quickQty }, price)
    toast(`Paper ${side === 'buy' ? 'buy' : 'sell'}: ${quickQty} ${symbol} @ ${fmtPrice(price)}`, 'success')
  }

  return (
    <div className="pointer-events-none absolute left-2 top-1.5 z-[4] flex max-w-[calc(100%-90px)] flex-col gap-0.5 text-[13px]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <button
          className="pointer-events-auto flex items-center gap-1.5 rounded px-1 py-0.5 text-[14px] text-tv-text hover:bg-tv-hover"
          onClick={() => open({ kind: 'symbol', mode: 'chart' })}
          data-tip="Change symbol"
        >
          <span className="font-medium">{symbol}</span>
          <span className="text-tv-muted">·</span>
          <span>{TF_BY_ID[slot.timeframe].label}</span>
          <span className="text-tv-muted">·</span>
          <span className="text-tv-muted">{EXCHANGE_LABEL[exchange]}</span>
        </button>
        {live ? (
          <span
            className={`rounded px-1.5 py-px text-[10px] font-bold tracking-wide ${exchangeOk ? 'bg-tv-up/15 text-tv-up' : 'bg-tv-down/15 text-tv-down'}`}
            data-tip={exchangeOk ? 'Real-time data streamed from the exchange' : 'Exchange unreachable'}
          >
            {exchangeOk ? '● LIVE' : 'OFFLINE'}
          </span>
        ) : (
          <span className="rounded bg-tv-orange/20 px-1.5 py-px text-[10px] font-bold tracking-wide text-tv-orange" data-tip="Synthetic prices generated in the browser. Not real market data.">
            DEMO DATA
          </span>
        )}
        {bar && (
          <span className="tabular flex flex-wrap gap-x-2 text-[12px]">
            <span>
              <span className="text-tv-muted">O</span> <span className={valColor}>{fmtPrice(bar.open, prec)}</span>
            </span>
            <span>
              <span className="text-tv-muted">H</span> <span className={valColor}>{fmtPrice(bar.high, prec)}</span>
            </span>
            <span>
              <span className="text-tv-muted">L</span> <span className={valColor}>{fmtPrice(bar.low, prec)}</span>
            </span>
            <span>
              <span className="text-tv-muted">C</span> <span className={valColor}>{fmtPrice(bar.close, prec)}</span>
            </span>
            {chg != null && (
              <span className={chg >= 0 ? 'text-tv-up' : 'text-tv-down'}>
                {chg >= 0 ? '+' : ''}
                {fmtPrice(chg, prec)} ({chgPct != null ? `${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}%` : ''})
              </span>
            )}
            <span>
              <span className="text-tv-muted">Vol</span> <span className={valColor}>{fmtVolume(bar.volume)}</span>
            </span>
          </span>
        )}
      </div>

      <div className="pointer-events-auto flex w-fit items-stretch overflow-hidden rounded text-[11px] font-medium">
        <button className="flex flex-col items-start bg-tv-down/90 px-2 py-0.5 text-white hover:bg-tv-down" onClick={() => trade('sell')} data-tip="Paper trade: market sell">
          <span className="text-[10px] opacity-80">SELL</span>
          <span className="tabular">{bar ? fmtPrice(bar.close, prec) : '—'}</span>
        </button>
        <input
          className="tabular w-14 border-y border-tv-border bg-tv-panel px-1 text-center text-[12px] outline-none"
          type="number"
          min={0}
          step="any"
          value={quickQty}
          onChange={(e) => setQuickQty(Math.max(0, Number(e.target.value)))}
          aria-label="Quick trade quantity"
          data-tip="Quantity for quick paper trades"
        />
        <button className="flex flex-col items-end bg-tv-blue/90 px-2 py-0.5 text-white hover:bg-tv-blue" onClick={() => trade('buy')} data-tip="Paper trade: market buy">
          <span className="text-[10px] opacity-80">BUY</span>
          <span className="tabular">{bar ? fmtPrice(bar.close, prec) : '—'}</span>
        </button>
      </div>

      {slot.indicators.map((inst, k) => {
        const vals = d?.indicators.find((x) => x.id === inst.id)?.values ?? []
        return (
          <div key={inst.id} className="group pointer-events-auto flex w-fit items-center gap-1.5 rounded px-1 py-px hover:bg-tv-panel/80">
            <span className={inst.visible ? 'text-tv-text' : 'text-tv-dim'}>{indicatorLabel(inst)}</span>
            <span className="tabular flex gap-1.5 text-[12px]">
              {inst.visible &&
                vals.map((v, i) => (
                  <span key={i} style={{ color: v.color }}>
                    {v.value == null ? '∅' : Math.abs(v.value) >= 1e5 ? fmtVolume(v.value) : fmtPrice(v.value, Math.max(2, prec))}
                  </span>
                ))}
            </span>
            <span className="ml-1 hidden items-center gap-0.5 group-hover:flex">
              <IconBtn tip={inst.visible ? 'Hide' : 'Show'} onClick={() => useApp.getState().updateIndicator(inst.id, { visible: !inst.visible }, index)}>
                {inst.visible ? <Eye size={14} /> : <EyeOff size={14} />}
              </IconBtn>
              <IconBtn tip="Settings" onClick={() => open({ kind: 'indicatorSettings', id: inst.id, slot: index })}>
                <Settings2 size={14} />
              </IconBtn>
              <IconBtn tip="Remove" onClick={() => useApp.getState().removeIndicator(inst.id, index)}>
                <X size={14} />
              </IconBtn>
              {k > 0 && (
                <IconBtn
                  tip="Move up"
                  onClick={() => {
                    const list = [...slot.indicators]
                    ;[list[k - 1], list[k]] = [list[k], list[k - 1]]
                    useApp.getState().setIndicators(list, index)
                  }}
                >
                  <ArrowUp size={14} />
                </IconBtn>
              )}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function IconBtn({ children, tip, onClick }: { children: ReactNode; tip: string; onClick: () => void }) {
  return (
    <button data-tip={tip} onClick={onClick} className="flex h-5 w-5 items-center justify-center rounded text-tv-muted hover:bg-tv-hover hover:text-tv-text">
      {children}
    </button>
  )
}
