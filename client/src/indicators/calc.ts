// Pure indicator math on OHLCV arrays. Every function returns an array aligned with
// its input, with `null` where the value is not yet defined (warm-up period).

import type { Bar } from '../types'

export type Series = (number | null)[]

export type SourceId = 'close' | 'open' | 'high' | 'low' | 'hl2' | 'hlc3' | 'ohlc4'

export function source(bars: Bar[], src: SourceId | string): number[] {
  switch (src) {
    case 'open': return bars.map((b) => b.open)
    case 'high': return bars.map((b) => b.high)
    case 'low': return bars.map((b) => b.low)
    case 'hl2': return bars.map((b) => (b.high + b.low) / 2)
    case 'hlc3': return bars.map((b) => (b.high + b.low + b.close) / 3)
    case 'ohlc4': return bars.map((b) => (b.open + b.high + b.low + b.close) / 4)
    default: return bars.map((b) => b.close)
  }
}

export function sma(src: Series, n: number): Series {
  const out: Series = new Array(src.length).fill(null)
  let sum = 0
  let count = 0
  for (let i = 0; i < src.length; i++) {
    const v = src[i]
    if (v == null) {
      sum = 0
      count = 0
      continue
    }
    sum += v
    count++
    if (count > n) {
      sum -= src[i - n] as number
      count = n
    }
    if (count === n) out[i] = sum / n
  }
  return out
}

/** Exponential moving average seeded with the SMA of the first `n` values. */
export function ema(src: Series, n: number): Series {
  return expAvg(src, n, 2 / (n + 1))
}

/** Wilder's smoothing (RMA), used by RSI and ATR. */
export function rma(src: Series, n: number): Series {
  return expAvg(src, n, 1 / n)
}

function expAvg(src: Series, n: number, alpha: number): Series {
  const out: Series = new Array(src.length).fill(null)
  let prev: number | null = null
  let seedSum = 0
  let seedCount = 0
  for (let i = 0; i < src.length; i++) {
    const v = src[i]
    if (v == null) continue
    if (prev == null) {
      seedSum += v
      seedCount++
      if (seedCount === n) {
        prev = seedSum / n
        out[i] = prev
      }
    } else {
      prev = alpha * v + (1 - alpha) * prev
      out[i] = prev
    }
  }
  return out
}

export function stdev(src: Series, n: number): Series {
  const mean = sma(src, n)
  return src.map((_, i) => {
    const m = mean[i]
    if (m == null) return null
    let s = 0
    for (let j = i - n + 1; j <= i; j++) s += ((src[j] as number) - m) ** 2
    return Math.sqrt(s / n)
  })
}

export function highest(src: number[], n: number, i: number): number {
  let h = -Infinity
  for (let j = Math.max(0, i - n + 1); j <= i; j++) h = Math.max(h, src[j])
  return h
}

export function lowest(src: number[], n: number, i: number): number {
  let l = Infinity
  for (let j = Math.max(0, i - n + 1); j <= i; j++) l = Math.min(l, src[j])
  return l
}

export function trueRange(bars: Bar[]): number[] {
  return bars.map((b, i) =>
    i === 0 ? b.high - b.low : Math.max(b.high - b.low, Math.abs(b.high - bars[i - 1].close), Math.abs(b.low - bars[i - 1].close)),
  )
}

export function atr(bars: Bar[], n: number): Series {
  return rma(trueRange(bars), n)
}

export function bollinger(src: Series, n: number, mult: number) {
  const basis = sma(src, n)
  const dev = stdev(src, n)
  return {
    basis,
    upper: basis.map((b, i) => (b == null || dev[i] == null ? null : b + mult * (dev[i] as number))),
    lower: basis.map((b, i) => (b == null || dev[i] == null ? null : b - mult * (dev[i] as number))),
  }
}

export function rsi(src: Series, n: number): Series {
  const gains: Series = src.map((v, i) => (i === 0 || v == null || src[i - 1] == null ? null : Math.max(0, v - (src[i - 1] as number))))
  const losses: Series = src.map((v, i) => (i === 0 || v == null || src[i - 1] == null ? null : Math.max(0, (src[i - 1] as number) - v)))
  const ag = rma(gains, n)
  const al = rma(losses, n)
  return ag.map((g, i) => {
    const l = al[i]
    if (g == null || l == null) return null
    if (l === 0) return g === 0 ? 50 : 100
    return 100 - 100 / (1 + g / l)
  })
}

export function macd(src: Series, fast: number, slow: number, signal: number) {
  const f = ema(src, fast)
  const s = ema(src, slow)
  const line: Series = f.map((v, i) => (v == null || s[i] == null ? null : v - (s[i] as number)))
  const sig = ema(line, signal)
  const hist: Series = line.map((v, i) => (v == null || sig[i] == null ? null : v - (sig[i] as number)))
  return { macd: line, signal: sig, hist }
}

export function stochastic(bars: Bar[], kLen: number, kSmooth: number, dLen: number) {
  const highs = bars.map((b) => b.high)
  const lows = bars.map((b) => b.low)
  const raw: Series = bars.map((b, i) => {
    if (i < kLen - 1) return null
    const hh = highest(highs, kLen, i)
    const ll = lowest(lows, kLen, i)
    return hh === ll ? 50 : ((b.close - ll) / (hh - ll)) * 100
  })
  const k = sma(raw, kSmooth)
  const d = sma(k, dLen)
  return { k, d }
}

export function cci(bars: Bar[], n: number): Series {
  const tp = source(bars, 'hlc3')
  const m = sma(tp, n)
  return tp.map((v, i) => {
    const mean = m[i]
    if (mean == null) return null
    let md = 0
    for (let j = i - n + 1; j <= i; j++) md += Math.abs(tp[j] - mean)
    md /= n
    return md === 0 ? 0 : (v - mean) / (0.015 * md)
  })
}

export function williamsR(bars: Bar[], n: number): Series {
  const highs = bars.map((b) => b.high)
  const lows = bars.map((b) => b.low)
  return bars.map((b, i) => {
    if (i < n - 1) return null
    const hh = highest(highs, n, i)
    const ll = lowest(lows, n, i)
    return hh === ll ? -50 : ((hh - b.close) / (hh - ll)) * -100
  })
}

export function supertrend(bars: Bar[], period: number, mult: number) {
  const a = atr(bars, period)
  const up: Series = new Array(bars.length).fill(null)
  const down: Series = new Array(bars.length).fill(null)
  const dirArr: number[] = new Array(bars.length).fill(1)
  let prevUpper = 0
  let prevLower = 0
  let dir = 1
  for (let i = 0; i < bars.length; i++) {
    const at = a[i]
    if (at == null) continue
    const hl2 = (bars[i].high + bars[i].low) / 2
    let upper = hl2 + mult * at
    let lower = hl2 - mult * at
    const prevClose = i > 0 ? bars[i - 1].close : bars[i].close
    const first = a[i - 1] == null
    if (!first) {
      lower = lower > prevLower || prevClose < prevLower ? lower : prevLower
      upper = upper < prevUpper || prevClose > prevUpper ? upper : prevUpper
      if (dir === -1 && bars[i].close > prevUpper) dir = 1
      else if (dir === 1 && bars[i].close < prevLower) dir = -1
    }
    prevUpper = upper
    prevLower = lower
    dirArr[i] = dir
    if (dir === 1) up[i] = lower
    else down[i] = upper
  }
  return { up, down, dir: dirArr }
}

export function ichimoku(bars: Bar[], conv: number, base: number, spanB: number) {
  const highs = bars.map((b) => b.high)
  const lows = bars.map((b) => b.low)
  const mid = (n: number, i: number) => (i < n - 1 ? null : (highest(highs, n, i) + lowest(lows, n, i)) / 2)
  const tenkan: Series = bars.map((_, i) => mid(conv, i))
  const kijun: Series = bars.map((_, i) => mid(base, i))
  const spanA: Series = tenkan.map((t, i) => (t == null || kijun[i] == null ? null : (t + (kijun[i] as number)) / 2))
  const spanBArr: Series = bars.map((_, i) => mid(spanB, i))
  const chikou: Series = bars.map((b) => b.close)
  return { tenkan, kijun, spanA, spanB: spanBArr, chikou }
}

export function parabolicSar(bars: Bar[], start: number, inc: number, max: number): Series {
  const out: Series = new Array(bars.length).fill(null)
  if (bars.length < 2) return out
  let long = bars[1].close >= bars[0].close
  let af = start
  let ep = long ? bars[0].high : bars[0].low
  let sar = long ? bars[0].low : bars[0].high
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i]
    sar = sar + af * (ep - sar)
    if (long) {
      sar = Math.min(sar, bars[i - 1].low, i > 1 ? bars[i - 2].low : bars[i - 1].low)
      if (b.low < sar) {
        long = false
        sar = ep
        ep = b.low
        af = start
      } else if (b.high > ep) {
        ep = b.high
        af = Math.min(max, af + inc)
      }
    } else {
      sar = Math.max(sar, bars[i - 1].high, i > 1 ? bars[i - 2].high : bars[i - 1].high)
      if (b.high > sar) {
        long = true
        sar = ep
        ep = b.high
        af = start
      } else if (b.low < ep) {
        ep = b.low
        af = Math.min(max, af + inc)
      }
    }
    out[i] = sar
  }
  return out
}

export function obv(bars: Bar[]): Series {
  let v = 0
  return bars.map((b, i) => {
    if (i > 0) {
      if (b.close > bars[i - 1].close) v += b.volume
      else if (b.close < bars[i - 1].close) v -= b.volume
    }
    return v
  })
}

/** Session VWAP, resetting at each UTC day (or week/month when `anchor` says so). */
export function vwap(bars: Bar[], anchor: 'day' | 'week' | 'month' = 'day', src: SourceId = 'hlc3') {
  const p = source(bars, src)
  const out: Series = []
  const upper: Series = []
  const lower: Series = []
  let pv = 0
  let vol = 0
  let pv2 = 0
  let session = -1
  for (let i = 0; i < bars.length; i++) {
    const d = new Date(bars[i].time * 1000)
    const s =
      anchor === 'month'
        ? d.getUTCFullYear() * 12 + d.getUTCMonth()
        : anchor === 'week'
          ? Math.floor((bars[i].time - 345600) / 604800)
          : Math.floor(bars[i].time / 86400)
    if (s !== session) {
      session = s
      pv = 0
      vol = 0
      pv2 = 0
    }
    const v = bars[i].volume || 0
    pv += p[i] * v
    pv2 += p[i] * p[i] * v
    vol += v
    const vw = vol ? pv / vol : p[i]
    const sd = vol ? Math.sqrt(Math.max(0, pv2 / vol - vw * vw)) : 0
    out.push(vw)
    upper.push(vw + sd)
    lower.push(vw - sd)
  }
  return { vwap: out, upper, lower }
}

/** Index pairs where series a crosses above (1) or below (-1) series b at bar i. */
export function crossAt(a: Series, b: Series, i: number): 0 | 1 | -1 {
  if (i < 1) return 0
  const a0 = a[i - 1], a1 = a[i], b0 = b[i - 1], b1 = b[i]
  if (a0 == null || a1 == null || b0 == null || b1 == null) return 0
  if (a0 <= b0 && a1 > b1) return 1
  if (a0 >= b0 && a1 < b1) return -1
  return 0
}

export function heikinAshi(bars: Bar[]): Bar[] {
  const out: Bar[] = []
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]
    const close = (b.open + b.high + b.low + b.close) / 4
    const open = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2
    out.push({ time: b.time, open, close, high: Math.max(b.high, open, close), low: Math.min(b.low, open, close), volume: b.volume })
  }
  return out
}
