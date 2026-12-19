import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Fill, Order, OrderType, Position, Side, SymbolKey } from '../types'
import { uid } from '../lib/id'

export const STARTING_BALANCE = 100_000

interface NewOrder {
  key: SymbolKey
  side: Side
  type: OrderType
  qty: number
  price?: number
  takeProfit?: number
  stopLoss?: number
}

interface TradingState {
  balance: number
  orders: Order[]
  positions: Position[]
  fills: Fill[]
  quickQty: number
  setQuickQty: (q: number) => void
  placeOrder: (o: NewOrder, marketPrice?: number) => Order
  cancelOrder: (id: string) => void
  closePosition: (key: SymbolKey, price: number) => void
  setBrackets: (key: SymbolKey, tp?: number, sl?: number) => void
  /** Matches orders and brackets against a new price. Returns fills made. */
  processPrice: (key: SymbolKey, price: number) => Fill[]
  reset: () => void
}

function applyFill(positions: Position[], key: SymbolKey, side: Side, qty: number, price: number): { positions: Position[]; realized: number } {
  const delta = side === 'buy' ? qty : -qty
  const pos = positions.find((p) => p.key === key)
  if (!pos) {
    return { positions: [...positions, { key, qty: delta, avgPrice: price, openedAt: Date.now() }], realized: 0 }
  }
  const sameDir = Math.sign(pos.qty) === Math.sign(delta)
  if (sameDir) {
    const total = Math.abs(pos.qty) + qty
    const avgPrice = (pos.avgPrice * Math.abs(pos.qty) + price * qty) / total
    return { positions: positions.map((p) => (p.key === key ? { ...p, qty: pos.qty + delta, avgPrice } : p)), realized: 0 }
  }
  const closing = Math.min(Math.abs(pos.qty), qty)
  const realized = (price - pos.avgPrice) * closing * Math.sign(pos.qty)
  const remaining = pos.qty + delta
  if (Math.abs(remaining) < 1e-12) return { positions: positions.filter((p) => p.key !== key), realized }
  if (Math.sign(remaining) === Math.sign(pos.qty)) {
    return { positions: positions.map((p) => (p.key === key ? { ...p, qty: remaining } : p)), realized }
  }
  // Flipped: the rest opens a new position at the fill price.
  return {
    positions: positions.map((p) => (p.key === key ? { key, qty: remaining, avgPrice: price, openedAt: Date.now() } : p)),
    realized,
  }
}

export const useTrading = create<TradingState>()(
  persist(
    (set, get) => {
      const fill = (order: Order, price: number): Fill => {
        const { positions, realized } = applyFill(get().positions, order.key, order.side, order.qty, price)
        const f: Fill = { id: uid('f_'), orderId: order.id, key: order.key, side: order.side, qty: order.qty, price, time: Date.now(), realizedPnl: realized }
        const withBrackets =
          order.takeProfit || order.stopLoss
            ? positions.map((p) => (p.key === order.key ? { ...p, takeProfit: order.takeProfit, stopLoss: order.stopLoss } : p))
            : positions
        set((s) => ({
          positions: withBrackets,
          balance: s.balance + realized,
          fills: [f, ...s.fills].slice(0, 500),
          orders: s.orders.map((o) => (o.id === order.id ? { ...o, status: 'filled', filledAt: f.time, fillPrice: price } : o)),
        }))
        return f
      }

      return {
        balance: STARTING_BALANCE,
        orders: [],
        positions: [],
        fills: [],
        quickQty: 1,
        setQuickQty: (quickQty) => set({ quickQty }),
        placeOrder: (o, marketPrice) => {
          const order: Order = { ...o, id: uid('o_'), status: 'open', createdAt: Date.now() }
          set((s) => ({ orders: [order, ...s.orders].slice(0, 500) }))
          if (o.type === 'market' && marketPrice) fill(order, marketPrice)
          return order
        },
        cancelOrder: (id) => set((s) => ({ orders: s.orders.map((o) => (o.id === id && o.status === 'open' ? { ...o, status: 'cancelled' } : o)) })),
        closePosition: (key, price) => {
          const pos = get().positions.find((p) => p.key === key)
          if (!pos) return
          const order: Order = { id: uid('o_'), key, side: pos.qty > 0 ? 'sell' : 'buy', type: 'market', qty: Math.abs(pos.qty), status: 'open', createdAt: Date.now() }
          set((s) => ({ orders: [order, ...s.orders] }))
          fill(order, price)
        },
        setBrackets: (key, takeProfit, stopLoss) =>
          set((s) => ({ positions: s.positions.map((p) => (p.key === key ? { ...p, takeProfit, stopLoss } : p)) })),
        processPrice: (key, price) => {
          const made: Fill[] = []
          for (const o of get().orders) {
            if (o.key !== key || o.status !== 'open') continue
            const hit =
              o.type === 'market' ||
              (o.type === 'limit' && o.price != null && (o.side === 'buy' ? price <= o.price : price >= o.price)) ||
              (o.type === 'stop' && o.price != null && (o.side === 'buy' ? price >= o.price : price <= o.price))
            if (hit) made.push(fill(o, o.type === 'limit' && o.price != null ? o.price : price))
          }
          const pos = get().positions.find((p) => p.key === key)
          if (pos) {
            const long = pos.qty > 0
            const tpHit = pos.takeProfit != null && (long ? price >= pos.takeProfit : price <= pos.takeProfit)
            const slHit = pos.stopLoss != null && (long ? price <= pos.stopLoss : price >= pos.stopLoss)
            if (tpHit || slHit) {
              get().closePosition(key, price)
              const f = get().fills[0]
              if (f) made.push(f)
            }
          }
          return made
        },
        reset: () => set({ balance: STARTING_BALANCE, orders: [], positions: [], fills: [] }),
      }
    },
    { name: 'tickframe-paper', version: 1 },
  ),
)

export function unrealized(p: Position, price: number | undefined): number {
  if (price == null) return 0
  return (price - p.avgPrice) * p.qty
}
