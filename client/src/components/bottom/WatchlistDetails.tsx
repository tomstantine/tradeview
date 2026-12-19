import { useApp } from '../../store/app'
import { isLiveKey, tickerStore } from '../../services/market'
import { useTickers } from '../../services/market/hooks'
import { fmtChange, fmtPct, fmtPrice, fmtVolume } from '../../lib/format'
import { EXCHANGE_LABEL, parseKey } from '../../lib/symbols'
import type { ExchangeId } from '../../types'
import { Th, Td } from './BottomPanel'
import { Empty } from '../ui/Spinner'

export function WatchlistDetails() {
  const wl = useApp((s) => s.watchlists.find((w) => w.id === s.activeWatchlist) ?? s.watchlists[0])
  const keys = wl?.keys ?? []
  useTickers(keys.map((k) => parseKey(k).exchange as ExchangeId))
  if (!keys.length) return <Empty title="The watchlist is empty" text="Add symbols from the watchlist panel on the right." />
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr>
            <Th>Symbol</Th>
            <Th>Source</Th>
            <Th right>Last</Th>
            <Th right>Chg</Th>
            <Th right>Chg%</Th>
            <Th right>24h High</Th>
            <Th right>24h Low</Th>
            <Th right>Volume</Th>
            <Th right>Quote volume</Th>
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => {
            const t = tickerStore.get(k)
            const { exchange, symbol } = parseKey(k)
            const c = t ? (t.change >= 0 ? 'text-tv-up' : 'text-tv-down') : ''
            return (
              <tr key={k} className="cursor-pointer border-t border-tv-border hover:bg-tv-hover" onClick={() => useApp.getState().setSymbol(k)}>
                <Td className="font-medium">{symbol}</Td>
                <Td>
                  {EXCHANGE_LABEL[exchange]}{' '}
                  {isLiveKey(k) ? <span className="text-[10px] text-tv-up">LIVE</span> : <span className="text-[10px] font-bold text-tv-orange">DEMO</span>}
                </Td>
                <Td right>{t ? fmtPrice(t.last) : '—'}</Td>
                <Td right className={c}>{t ? fmtChange(t.change) : '—'}</Td>
                <Td right className={c}>{t ? fmtPct(t.changePct) : '—'}</Td>
                <Td right>{t ? fmtPrice(t.high) : '—'}</Td>
                <Td right>{t ? fmtPrice(t.low) : '—'}</Td>
                <Td right>{t ? fmtVolume(t.volume) : '—'}</Td>
                <Td right>{t ? fmtVolume(t.quoteVolume) : '—'}</Td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
