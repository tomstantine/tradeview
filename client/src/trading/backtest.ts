import type { Bar } from '../types'
import * as C from '../indicators/calc'
import { runScript } from '../script/engine'

export type StrategyId = 'ma_cross' | 'rsi' | 'macd' | 'supertrend' | 'bb' | 'script'

export interface StrategyParam {
  key: string
  label: string
  default: number | string
  options?: string[]
}

export const STRATEGIES: { id: StrategyId; name: string; params: StrategyParam[]; describe: string }[] = [
  {
    id: 'ma_cross', name: 'Moving average crossover', describe: 'Long when the fast average crosses above the slow one; exit or reverse on the opposite cross.',
    params: [
      { key: 'fast', label: 'Fast length', default: 9 },
      { key: 'slow', label: 'Slow length', default: 21 },
      { key: 'type', label: 'Average', default: 'EMA', options: ['EMA', 'SMA'] },
    ],
  },
  {
    id: 'rsi', name: 'RSI reversal', describe: 'Long when RSI crosses back above the oversold level; exit or short when it crosses back below overbought.',
    params: [
      { key: 'length', label: 'RSI length', default: 14 },
      { key: 'os', label: 'Oversold', default: 30 },
      { key: 'ob', label: 'Overbought', default: 70 },
    ],
  },
  {
    id: 'macd', name: 'MACD signal cross', describe: 'Long when MACD crosses above its signal line; exit or short on the cross below.',
    params: [
      { key: 'fast', label: 'Fast', default: 12 },
      { key: 'slow', label: 'Slow', default: 26 },
      { key: 'signal', label: 'Signal', default: 9 },
    ],
  },
  {
    id: 'supertrend', name: 'Supertrend flip', describe: 'Follows Supertrend direction changes.',
    params: [
      { key: 'period', label: 'ATR length', default: 10 },
      { key: 'mult', label: 'Factor', default: 3 },
    ],
  },
  {
    id: 'bb', name: 'Bollinger mean reversion', describe: 'Long when price closes back inside the lower band; exit at the basis (or short from the upper band).',
    params: [
      { key: 'length', label: 'Length', default: 20 },
      { key: 'mult', label: 'StdDev', default: 2 },
    ],
  },
  {
    id: 'script', name: 'Script signals', describe: 'Uses signal(long, short) from the code in the Script Editor tab.',
    params: [],
  },
]

export interface BacktestOptions {
  capital: number
  sizePct: number
  commissionPct: number
  allowShort: boolean
}

export interface Trade {
  dir: 1 | -1
  entryTime: number
  entryPrice: number
  exitTime: number
  exitPrice: number
  qty: number
  pnl: number
  pnlPct: number
  bars: number
  open: boolean
}

export interface BacktestResult {
  trades: Trade[]
  equity: { time: number; value: number }[]
  netProfit: number
  netPct: number
  grossProfit: number
  grossLoss: number
  profitFactor: number
  winRate: number
  maxDrawdown: number
  maxDrawdownPct: number
  buyHoldPct: number
  avgTrade: number
  largestWin: number
  largestLoss: number
  avgBars: number
  sharpe: number
}

function signals(id: StrategyId, bars: Bar[], p: Record<string, number | string>, script: string): { long: boolean[]; short: boolean[] } {
  const close = bars.map((b) => b.close)
  const n = bars.length
  const long = new Array<boolean>(n).fill(false)
  const short = new Array<boolean>(n).fill(false)
  const num = (k: string) => Number(p[k])
  switch (id) {
    case 'ma_cross': {
      const f = p.type === 'SMA' ? C.sma(close, num('fast')) : C.ema(close, num('fast'))
      const s = p.type === 'SMA' ? C.sma(close, num('slow')) : C.ema(close, num('slow'))
      for (let i = 1; i < n; i++) {
        const c = C.crossAt(f, s, i)
        long[i] = c === 1
        short[i] = c === -1
      }
      break
    }
    case 'rsi': {
      const r = C.rsi(close, num('length'))
      const os = new Array(n).fill(num('os'))
      const ob = new Array(n).fill(num('ob'))
      for (let i = 1; i < n; i++) {
        long[i] = C.crossAt(r, os, i) === 1
        short[i] = C.crossAt(r, ob, i) === -1
      }
      break
    }
    case 'macd': {
      const m = C.macd(close, num('fast'), num('slow'), num('signal'))
      for (let i = 1; i < n; i++) {
        const c = C.crossAt(m.macd, m.signal, i)
        long[i] = c === 1
        short[i] = c === -1
      }
      break
    }
    case 'supertrend': {
      const s = C.supertrend(bars, num('period'), num('mult'))
      for (let i = 1; i < n; i++) {
        long[i] = s.dir[i] === 1 && s.dir[i - 1] === -1
        short[i] = s.dir[i] === -1 && s.dir[i - 1] === 1
      }
      break
    }
    case 'bb': {
      const b = C.bollinger(close, num('length'), num('mult'))
      for (let i = 1; i < n; i++) {
        long[i] = C.crossAt(close, b.lower, i) === 1
        short[i] = C.crossAt(close, b.upper, i) === -1
      }
      break
    }
    case 'script': {
      const r = runScript(script, bars)
      if (!r.longSignals) throw new Error('The script did not call signal(long, short).')
      for (let i = 0; i < n; i++) {
        long[i] = !!r.longSignals[i]
        short[i] = !!r.shortSignals?.[i]
      }
      break
    }
  }
  return { long, short }
}

/**
 * Bar-close signals, filled at the next bar's open (no look-ahead).
 * Equity is marked to market at every close.
 */
export function backtest(bars: Bar[], id: StrategyId, params: Record<string, number | string>, o: BacktestOptions, script = ''): BacktestResult {
  const { long, short } = signals(id, bars, params, script)
  const fee = o.commissionPct / 100
  let cash = o.capital
  type Pos = { dir: 1 | -1; qty: number; price: number; time: number; index: number }
  let pos = null as Pos | null
  const trades: Trade[] = []
  const equity: { time: number; value: number }[] = []

  const close = (i: number, price: number) => {
    if (!pos) return
    const gross = (price - pos.price) * pos.qty * pos.dir
    const cost = price * pos.qty * fee
    cash += gross - cost + pos.price * pos.qty // release margin
    const pnl = gross - cost - pos.price * pos.qty * fee
    trades.push({
      dir: pos.dir, entryTime: pos.time, entryPrice: pos.price, exitTime: bars[i].time, exitPrice: price, qty: pos.qty,
      pnl, pnlPct: (pnl / (pos.price * pos.qty)) * 100, bars: i - pos.index, open: false,
    })
    pos = null
  }
  const open = (i: number, dir: 1 | -1, price: number) => {
    const eq = cash
    const value = (eq * o.sizePct) / 100
    const qty = value / price
    if (qty <= 0) return
    cash -= value + value * fee
    pos = { dir, qty, price, time: bars[i].time, index: i }
  }

  for (let i = 0; i < bars.length; i++) {
    // Execute the previous bar's signal at this bar's open.
    if (i > 0) {
      const px = bars[i].open
      const cur = pos as Pos | null
      if (long[i - 1]) {
        if (cur?.dir === -1) close(i, px)
        if (!pos) open(i, 1, px)
      } else if (short[i - 1]) {
        if (cur?.dir === 1) close(i, px)
        if (!pos && o.allowShort) open(i, -1, px)
      }
    }
    const p = pos as Pos | null
    const mtm = p ? cash + p.price * p.qty + (bars[i].close - p.price) * p.qty * p.dir : cash
    equity.push({ time: bars[i].time, value: mtm })
  }
  const openPos = pos as Pos | null
  if (openPos) {
    const p = openPos
    const last = bars[bars.length - 1]
    const pnl = (last.close - p.price) * p.qty * p.dir - p.price * p.qty * fee
    trades.push({ dir: p.dir, entryTime: p.time, entryPrice: p.price, exitTime: last.time, exitPrice: last.close, qty: p.qty, pnl, pnlPct: (pnl / (p.price * p.qty)) * 100, bars: bars.length - 1 - p.index, open: true })
  }

  const final = equity.length ? equity[equity.length - 1].value : o.capital
  const wins = trades.filter((t) => t.pnl > 0)
  const losses = trades.filter((t) => t.pnl <= 0)
  const grossProfit = wins.reduce((s, t) => s + t.pnl, 0)
  const grossLoss = -losses.reduce((s, t) => s + t.pnl, 0)
  let peak = -Infinity
  let maxDd = 0
  let maxDdPct = 0
  for (const e of equity) {
    peak = Math.max(peak, e.value)
    maxDd = Math.max(maxDd, peak - e.value)
    maxDdPct = Math.max(maxDdPct, peak > 0 ? ((peak - e.value) / peak) * 100 : 0)
  }
  const rets = equity.slice(1).map((e, i) => e.value / equity[i].value - 1)
  const mean = rets.reduce((s, r) => s + r, 0) / (rets.length || 1)
  const sd = Math.sqrt(rets.reduce((s, r) => s + (r - mean) ** 2, 0) / (rets.length || 1))
  return {
    trades,
    equity,
    netProfit: final - o.capital,
    netPct: (final / o.capital - 1) * 100,
    grossProfit,
    grossLoss,
    profitFactor: grossLoss ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    maxDrawdown: maxDd,
    maxDrawdownPct: maxDdPct,
    buyHoldPct: bars.length ? (bars[bars.length - 1].close / bars[0].open - 1) * 100 : 0,
    avgTrade: trades.length ? trades.reduce((s, t) => s + t.pnl, 0) / trades.length : 0,
    largestWin: wins.length ? Math.max(...wins.map((t) => t.pnl)) : 0,
    largestLoss: losses.length ? Math.min(...losses.map((t) => t.pnl)) : 0,
    avgBars: trades.length ? trades.reduce((s, t) => s + t.bars, 0) / trades.length : 0,
    sharpe: sd ? (mean / sd) * Math.sqrt(rets.length) : 0,
  }
}
