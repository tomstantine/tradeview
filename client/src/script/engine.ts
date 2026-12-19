// "Tickscript": a small scripting layer for custom indicators and strategy signals.
// Scripts are JavaScript bodies run against whole price series. They run in the
// user's own browser on their own code, like any local tool; nothing is sent anywhere.

import type { Bar } from '../types'
import * as C from '../indicators/calc'
import type { Series } from '../indicators/calc'

export interface ScriptPlot {
  key: string
  title: string
  color: string
  width: number
  style: 'line' | 'histogram' | 'points' | 'step'
  values: Series
}

export interface ScriptResult {
  plots: ScriptPlot[]
  hlines: { value: number; color: string }[]
  longSignals: boolean[] | null
  shortSignals: boolean[] | null
  name: string
  overlay: boolean
}

export const SCRIPT_EXAMPLE = `// Tickscript: JavaScript over whole series.
// Series: open high low close volume hl2 hlc3 time   (arrays, oldest first)
// Functions: sma ema rma wma rsi stdev atr highest lowest change
//            crossover crossunder macd bb plot hline signal study
study({ name: 'EMA Cross + Signals', overlay: true })

const fast = ema(close, 12)
const slow = ema(close, 26)

plot(fast, 'Fast EMA', '#2962ff', 2)
plot(slow, 'Slow EMA', '#ff9800', 2)

// Long when fast crosses above slow; short on the opposite cross.
// The Strategy Tester can backtest these signals.
signal(crossover(fast, slow), crossunder(fast, slow))
`

const toNum = (s: Series) => s.map((v) => (v == null ? NaN : v))

function wma(src: Series, n: number): Series {
  const out: Series = new Array(src.length).fill(null)
  const denom = (n * (n + 1)) / 2
  for (let i = n - 1; i < src.length; i++) {
    let s = 0
    let ok = true
    for (let j = 0; j < n; j++) {
      const v = src[i - j]
      if (v == null) { ok = false; break }
      s += v * (n - j)
    }
    if (ok) out[i] = s / denom
  }
  return out
}

function cross(a: Series | number, b: Series | number, len: number, dir: 1 | -1): boolean[] {
  const A = typeof a === 'number' ? new Array(len).fill(a) : a
  const B = typeof b === 'number' ? new Array(len).fill(b) : b
  return Array.from({ length: len }, (_, i) => C.crossAt(A, B, i) === dir)
}

const compiled = new Map<string, (ctx: Record<string, unknown>) => void>()

const NAMES = [
  'open', 'high', 'low', 'close', 'volume', 'hl2', 'hlc3', 'ohlc4', 'time', 'bar_count',
  'sma', 'ema', 'rma', 'wma', 'rsi', 'stdev', 'atr', 'highest', 'lowest', 'change',
  'crossover', 'crossunder', 'macd', 'bb', 'plot', 'hline', 'signal', 'study', 'nz', 'na',
]

export function compileScript(code: string): (ctx: Record<string, unknown>) => void {
  let fn = compiled.get(code)
  if (!fn) {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    fn = new Function('__ctx', `"use strict";\nconst {${NAMES.join(',')}} = __ctx;\n${code}\n`) as (ctx: Record<string, unknown>) => void
    compiled.set(code, fn)
  }
  return fn
}

export function runScript(code: string, bars: Bar[]): ScriptResult {
  const len = bars.length
  const res: ScriptResult = { plots: [], hlines: [], longSignals: null, shortSignals: null, name: 'Script', overlay: true }
  const close = bars.map((b) => b.close)
  const high = bars.map((b) => b.high)
  const low = bars.map((b) => b.low)
  const ctx: Record<string, unknown> = {
    open: bars.map((b) => b.open),
    high,
    low,
    close,
    volume: bars.map((b) => b.volume),
    hl2: C.source(bars, 'hl2'),
    hlc3: C.source(bars, 'hlc3'),
    ohlc4: C.source(bars, 'ohlc4'),
    time: bars.map((b) => b.time),
    bar_count: len,
    sma: (s: Series, n: number) => C.sma(s, n),
    ema: (s: Series, n: number) => C.ema(s, n),
    rma: (s: Series, n: number) => C.rma(s, n),
    wma: (s: Series, n: number) => wma(s, n),
    rsi: (s: Series, n = 14) => C.rsi(s, n),
    stdev: (s: Series, n: number) => C.stdev(s, n),
    atr: (n = 14) => C.atr(bars, n),
    highest: (s: Series, n: number) => toNum(s).map((_, i) => (i < n - 1 ? null : C.highest(toNum(s), n, i))),
    lowest: (s: Series, n: number) => toNum(s).map((_, i) => (i < n - 1 ? null : C.lowest(toNum(s), n, i))),
    change: (s: Series, n = 1) => s.map((v, i) => (v == null || i < n || s[i - n] == null ? null : v - (s[i - n] as number))),
    crossover: (a: Series | number, b: Series | number) => cross(a, b, len, 1),
    crossunder: (a: Series | number, b: Series | number) => cross(a, b, len, -1),
    macd: (s: Series, f = 12, sl = 26, sig = 9) => C.macd(s, f, sl, sig),
    bb: (s: Series, n = 20, m = 2) => C.bollinger(s, n, m),
    nz: (s: Series, d = 0) => s.map((v) => (v == null || Number.isNaN(v) ? d : v)),
    na: (v: number | null) => v == null || Number.isNaN(v),
    plot: (values: Series | number, title = `Plot ${res.plots.length + 1}`, color = '#2962ff', width = 1, style: ScriptPlot['style'] = 'line') => {
      const arr = typeof values === 'number' ? new Array(len).fill(values) : values
      if (!Array.isArray(arr)) throw new Error(`plot("${title}"): expected a series`)
      res.plots.push({
        key: `p${res.plots.length}`,
        title: String(title),
        color: String(color),
        width: Number(width) || 1,
        style,
        values: arr.map((v) => (v == null || typeof v !== 'number' || !isFinite(v) ? null : v)),
      })
    },
    hline: (value: number, color = '#787b86') => res.hlines.push({ value, color }),
    signal: (longs: boolean[], shorts?: boolean[]) => {
      res.longSignals = longs
      res.shortSignals = shorts ?? null
    },
    study: (o: { name?: string; overlay?: boolean }) => {
      if (o.name) res.name = String(o.name)
      if (o.overlay !== undefined) res.overlay = !!o.overlay
    },
  }
  compileScript(code)(ctx)
  return res
}

/** Runs a script on placeholder bars to learn its plots, name and pane. Throws on errors. */
export function describeScript(code: string): ScriptResult {
  const bars: Bar[] = Array.from({ length: 120 }, (_, i) => {
    const p = 100 + Math.sin(i / 6) * 5
    return { time: i * 60, open: p, high: p + 1, low: p - 1, close: p + 0.5, volume: 10 }
  })
  return runScript(code, bars)
}
