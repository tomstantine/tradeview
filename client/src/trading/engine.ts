import { useEffect } from 'react'
import { useTrading } from '../store/trading'
import { priceBus, publishPrice } from '../services/prices'
import { acquireTickerFeed, tickerStore } from '../services/market'
import { parseKey } from '../lib/symbols'
import { fmtPrice } from '../lib/format'
import { toast } from '../store/toast'
import type { ExchangeId } from '../types'

/** Matches paper orders and brackets against live (or demo) prices. */
export function useTradingEngine() {
  const keysStr = useTrading((s) =>
    [...new Set([...s.orders.filter((o) => o.status === 'open').map((o) => o.key), ...s.positions.map((p) => p.key)])].sort().join(','),
  )

  useEffect(() => {
    if (!keysStr) return
    const keys = new Set(keysStr.split(','))
    const exchanges = new Set([...keys].map((k) => parseKey(k).exchange as ExchangeId))
    const releases = [...exchanges].map((ex) => acquireTickerFeed(ex))
    const offTicker = tickerStore.subscribe(() => {
      for (const k of keys) {
        const t = tickerStore.get(k)
        if (t) publishPrice(k, t.last)
      }
    })
    const offPrice = priceBus.on(({ key, price }) => {
      if (!keys.has(key)) return
      const fills = useTrading.getState().processPrice(key, price)
      for (const f of fills) {
        toast(`${f.side === 'buy' ? 'Bought' : 'Sold'} ${f.qty} ${parseKey(f.key).symbol} @ ${fmtPrice(f.price)}${f.realizedPnl ? `\nRealized P&L ${f.realizedPnl >= 0 ? '+' : ''}${f.realizedPnl.toFixed(2)}` : ''}`, 'success')
      }
    })
    return () => {
      offTicker()
      offPrice()
      releases.forEach((r) => r())
    }
  }, [keysStr])
}
