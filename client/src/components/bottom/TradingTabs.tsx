import { useEffect, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { useApp } from '../../store/app'
import { STARTING_BALANCE, unrealized, useTrading } from '../../store/trading'
import { latestPrice, priceBus } from '../../services/prices'
import { fmtPrice } from '../../lib/format'
import { parseKey } from '../../lib/symbols'
import { isLiveKey } from '../../services/market'
import type { OrderType, Side, SymbolKey } from '../../types'
import { Th, Td } from './BottomPanel'
import { Empty } from '../ui/Spinner'
import { toast } from '../../store/toast'

/** Re-renders (at most ~3×/s) when any of the given symbols trades. */
function useLivePrices(keys: SymbolKey[]) {
  const [, setN] = useState(0)
  const sig = keys.join(',')
  useEffect(() => {
    const set = new Set(sig.split(','))
    let pending = false
    return priceBus.on(({ key }) => {
      if (!set.has(key) || pending) return
      pending = true
      setTimeout(() => {
        pending = false
        setN((n) => n + 1)
      }, 300)
    })
  }, [sig])
}

const money = (v: number) => `${v < 0 ? '-' : ''}${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const pnlClass = (v: number) => (v > 0 ? 'text-tv-up' : v < 0 ? 'text-tv-down' : '')

function DemoTag({ k }: { k: SymbolKey }) {
  return isLiveKey(k) ? null : <span className="ml-1 rounded bg-tv-orange/20 px-1 text-[9px] font-bold text-tv-orange">DEMO</span>
}

function OrderTicket() {
  const key = useApp((s) => s.slots[s.active].key)
  useLivePrices([key])
  const last = latestPrice(key)
  const [side, setSide] = useState<Side>('buy')
  const [type, setType] = useState<OrderType>('market')
  const [qty, setQty] = useState('1')
  const [price, setPrice] = useState('')
  const [tp, setTp] = useState('')
  const [sl, setSl] = useState('')
  const num = (s: string) => (s.trim() === '' ? undefined : Number(s))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const q = Number(qty)
    if (!(q > 0)) return toast('Enter a quantity above zero', 'error')
    const p = num(price)
    if (type !== 'market' && !(p && p > 0)) return toast('Enter a price for limit and stop orders', 'error')
    if (type === 'market' && !last) return toast('No price yet for this symbol', 'error')
    const ref = type === 'market' ? (last as number) : (p as number)
    const t = num(tp)
    const s = num(sl)
    if (t != null && (side === 'buy' ? t <= ref : t >= ref)) return toast('Take profit must be beyond the entry price', 'error')
    if (s != null && (side === 'buy' ? s >= ref : s <= ref)) return toast('Stop loss must be on the losing side of the entry', 'error')
    useTrading.getState().placeOrder({ key, side, type, qty: q, price: type === 'market' ? undefined : p, takeProfit: t, stopLoss: s }, last)
    toast(`Paper ${type} ${side} order ${type === 'market' ? 'filled' : 'placed'}: ${q} ${parseKey(key).symbol}`, 'success')
  }

  return (
    <form onSubmit={submit} className="flex w-[260px] shrink-0 flex-col gap-2 border-r border-tv-border p-3 text-[12px]">
      <div className="flex items-center justify-between">
        <span className="font-semibold">
          {parseKey(key).symbol}
          <DemoTag k={key} />
        </span>
        <span className="tabular text-tv-muted">{last ? fmtPrice(last) : '—'}</span>
      </div>
      <div className="grid grid-cols-2 gap-1">
        {(['buy', 'sell'] as Side[]).map((s) => (
          <button key={s} type="button" onClick={() => setSide(s)} className={`h-8 rounded font-semibold ${side === s ? (s === 'buy' ? 'bg-tv-blue text-white' : 'bg-tv-down text-white') : 'border border-tv-border text-tv-muted hover:bg-tv-hover'}`}>
            {s === 'buy' ? 'Buy' : 'Sell'}
          </button>
        ))}
      </div>
      <div className="flex gap-1">
        {(['market', 'limit', 'stop'] as OrderType[]).map((t) => (
          <button key={t} type="button" onClick={() => setType(t)} className={`h-7 flex-1 rounded capitalize ${type === t ? 'bg-tv-active text-tv-text' : 'text-tv-muted hover:bg-tv-hover'}`}>
            {t}
          </button>
        ))}
      </div>
      <label className="flex items-center justify-between gap-2">
        Quantity <input className="tf-input tabular w-[130px] text-right" type="number" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} />
      </label>
      {type !== 'market' && (
        <label className="flex items-center justify-between gap-2">
          {type === 'limit' ? 'Limit price' : 'Stop price'}
          <input className="tf-input tabular w-[130px] text-right" type="number" step="any" placeholder={last ? String(last) : ''} value={price} onChange={(e) => setPrice(e.target.value)} />
        </label>
      )}
      <label className="flex items-center justify-between gap-2">
        Take profit <input className="tf-input tabular w-[130px] text-right" type="number" step="any" placeholder="optional" value={tp} onChange={(e) => setTp(e.target.value)} />
      </label>
      <label className="flex items-center justify-between gap-2">
        Stop loss <input className="tf-input tabular w-[130px] text-right" type="number" step="any" placeholder="optional" value={sl} onChange={(e) => setSl(e.target.value)} />
      </label>
      <button type="submit" className={`mt-1 h-9 rounded font-semibold text-white ${side === 'buy' ? 'bg-tv-blue hover:bg-tv-blue-hover' : 'bg-tv-down hover:brightness-110'}`}>
        {side === 'buy' ? 'Buy' : 'Sell'} {qty || 0} {type === 'market' ? 'at market' : `${type} ${price || ''}`}
      </button>
      <div className="text-[11px] text-tv-muted">Paper trading: simulated fills, no real orders.</div>
    </form>
  )
}

export function OrdersTab() {
  const orders = useTrading((s) => s.orders)
  const cancel = useTrading((s) => s.cancelOrder)
  const [showAll, setShowAll] = useState(false)
  const list = showAll ? orders : orders.filter((o) => o.status === 'open')
  return (
    <div className="flex h-full">
      <OrderTicket />
      <div className="min-w-0 flex-1 overflow-auto">
        <div className="flex items-center gap-2 px-3 py-1.5 text-[12px]">
          <button onClick={() => setShowAll(false)} className={`h-6 rounded px-2 ${!showAll ? 'bg-tv-active' : 'text-tv-muted hover:bg-tv-hover'}`}>Working</button>
          <button onClick={() => setShowAll(true)} className={`h-6 rounded px-2 ${showAll ? 'bg-tv-active' : 'text-tv-muted hover:bg-tv-hover'}`}>All orders</button>
        </div>
        {list.length === 0 ? (
          <Empty title={showAll ? 'No orders yet' : 'No working orders'} text="Place a limit or stop order with the ticket, or right-click the chart." />
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                <Th>Symbol</Th>
                <Th>Side</Th>
                <Th>Type</Th>
                <Th right>Qty</Th>
                <Th right>Price</Th>
                <Th right>TP</Th>
                <Th right>SL</Th>
                <Th>Status</Th>
                <Th>Placed</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {list.map((o) => (
                <tr key={o.id} className="border-t border-tv-border hover:bg-tv-hover">
                  <Td className="font-medium">
                    {parseKey(o.key).symbol}
                    <DemoTag k={o.key} />
                  </Td>
                  <Td className={o.side === 'buy' ? 'text-[#5b8cff]' : 'text-tv-down'}>{o.side.toUpperCase()}</Td>
                  <Td className="capitalize">{o.type}</Td>
                  <Td right>{o.qty}</Td>
                  <Td right>{o.fillPrice != null ? fmtPrice(o.fillPrice) : o.price != null ? fmtPrice(o.price) : 'Market'}</Td>
                  <Td right>{o.takeProfit != null ? fmtPrice(o.takeProfit) : '—'}</Td>
                  <Td right>{o.stopLoss != null ? fmtPrice(o.stopLoss) : '—'}</Td>
                  <Td className={o.status === 'filled' ? 'text-tv-up' : o.status === 'cancelled' ? 'text-tv-muted' : ''}>{o.status}</Td>
                  <Td className="text-tv-muted">{new Date(o.createdAt).toLocaleString()}</Td>
                  <Td>
                    {o.status === 'open' && (
                      <button className="rounded px-2 py-0.5 text-[12px] text-tv-muted hover:bg-tv-active hover:text-tv-text" onClick={() => cancel(o.id)}>
                        Cancel
                      </button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export function PositionsTab() {
  const positions = useTrading((s) => s.positions)
  const balance = useTrading((s) => s.balance)
  const fills = useTrading((s) => s.fills)
  useLivePrices(positions.map((p) => p.key))
  const upnl = positions.reduce((s, p) => s + unrealized(p, latestPrice(p.key)), 0)
  const realized = fills.reduce((s, f) => s + f.realizedPnl, 0)
  const [edit, setEdit] = useState<{ key: SymbolKey; tp: string; sl: string } | null>(null)

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap gap-x-8 gap-y-1 border-b border-tv-border px-3 py-2 text-[12px]">
        <Stat label="Account balance" value={money(balance)} />
        <Stat label="Equity" value={money(balance + upnl)} />
        <Stat label="Unrealized P&L" value={money(upnl)} className={pnlClass(upnl)} />
        <Stat label="Realized P&L" value={money(realized)} className={pnlClass(realized)} />
        <Stat label="Return" value={`${(((balance + upnl) / STARTING_BALANCE - 1) * 100).toFixed(2)}%`} className={pnlClass(balance + upnl - STARTING_BALANCE)} />
        <span className="ml-auto self-center text-[11px] text-tv-muted">Paper account · USD</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {positions.length === 0 ? (
          <Empty title="No open positions" text="Use BUY / SELL on the chart or the order ticket in Orders." />
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                <Th>Symbol</Th>
                <Th>Side</Th>
                <Th right>Qty</Th>
                <Th right>Avg price</Th>
                <Th right>Last</Th>
                <Th right>Unrealized P&L</Th>
                <Th right>P&L %</Th>
                <Th right>TP</Th>
                <Th right>SL</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => {
                const last = latestPrice(p.key)
                const u = unrealized(p, last)
                const pct = last ? ((last - p.avgPrice) / p.avgPrice) * 100 * Math.sign(p.qty) : 0
                const editing = edit?.key === p.key
                return (
                  <tr key={p.key} className="border-t border-tv-border hover:bg-tv-hover">
                    <Td className="cursor-pointer font-medium">
                      <span onClick={() => useApp.getState().setSymbol(p.key)}>{parseKey(p.key).symbol}</span>
                      <DemoTag k={p.key} />
                    </Td>
                    <Td className={p.qty > 0 ? 'text-tv-up' : 'text-tv-down'}>{p.qty > 0 ? 'Long' : 'Short'}</Td>
                    <Td right>{Math.abs(p.qty)}</Td>
                    <Td right>{fmtPrice(p.avgPrice)}</Td>
                    <Td right>{last ? fmtPrice(last) : '—'}</Td>
                    <Td right className={pnlClass(u)}>{money(u)}</Td>
                    <Td right className={pnlClass(u)}>{pct.toFixed(2)}%</Td>
                    <Td right>
                      {editing ? (
                        <input className="tf-input h-6 w-24 text-right" value={edit.tp} onChange={(e) => setEdit({ ...edit, tp: e.target.value })} />
                      ) : p.takeProfit != null ? (
                        fmtPrice(p.takeProfit)
                      ) : (
                        '—'
                      )}
                    </Td>
                    <Td right>
                      {editing ? (
                        <input className="tf-input h-6 w-24 text-right" value={edit.sl} onChange={(e) => setEdit({ ...edit, sl: e.target.value })} />
                      ) : p.stopLoss != null ? (
                        fmtPrice(p.stopLoss)
                      ) : (
                        '—'
                      )}
                    </Td>
                    <Td>
                      <span className="flex gap-1">
                        {editing ? (
                          <button
                            className="rounded bg-tv-blue px-2 py-0.5 text-[12px] text-white"
                            onClick={() => {
                              useTrading.getState().setBrackets(p.key, edit.tp ? Number(edit.tp) : undefined, edit.sl ? Number(edit.sl) : undefined)
                              setEdit(null)
                            }}
                          >
                            Save
                          </button>
                        ) : (
                          <button className="rounded px-2 py-0.5 text-[12px] text-tv-muted hover:bg-tv-active hover:text-tv-text" onClick={() => setEdit({ key: p.key, tp: p.takeProfit?.toString() ?? '', sl: p.stopLoss?.toString() ?? '' })}>
                            TP/SL
                          </button>
                        )}
                        <button
                          className="flex items-center gap-1 rounded px-2 py-0.5 text-[12px] text-tv-muted hover:bg-tv-active hover:text-tv-text disabled:opacity-40"
                          disabled={!last}
                          onClick={() => last && useTrading.getState().closePosition(p.key, last)}
                        >
                          <X size={12} /> Close
                        </button>
                      </span>
                    </Td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function Stat({ label, value, className = '' }: { label: string; value: string; className?: string }) {
  return (
    <div>
      <div className="text-[11px] text-tv-muted">{label}</div>
      <div className={`tabular text-[14px] font-medium ${className}`}>{value}</div>
    </div>
  )
}

export function HistoryTab() {
  const fills = useTrading((s) => s.fills)
  if (!fills.length) return <Empty title="No trades yet" text="Filled paper orders appear here." />
  return (
    <div className="h-full overflow-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr>
            <Th>Time</Th>
            <Th>Symbol</Th>
            <Th>Side</Th>
            <Th right>Qty</Th>
            <Th right>Price</Th>
            <Th right>Value</Th>
            <Th right>Realized P&L</Th>
          </tr>
        </thead>
        <tbody>
          {fills.map((f) => (
            <tr key={f.id} className="border-t border-tv-border hover:bg-tv-hover">
              <Td className="text-tv-muted">{new Date(f.time).toLocaleString()}</Td>
              <Td className="font-medium">
                {parseKey(f.key).symbol}
                <DemoTag k={f.key} />
              </Td>
              <Td className={f.side === 'buy' ? 'text-[#5b8cff]' : 'text-tv-down'}>{f.side.toUpperCase()}</Td>
              <Td right>{f.qty}</Td>
              <Td right>{fmtPrice(f.price)}</Td>
              <Td right>{money(f.qty * f.price)}</Td>
              <Td right className={pnlClass(f.realizedPnl)}>{f.realizedPnl ? money(f.realizedPnl) : '—'}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
