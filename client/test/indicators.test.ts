import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as C from '../src/indicators/calc.ts'
import type { Bar } from '../src/types/index.ts'

const near = (a: number | null, b: number, eps = 1e-6) => assert.ok(a != null && Math.abs(a - b) <= eps, `${a} ≈ ${b}`)
const bars = (closes: number[]): Bar[] => closes.map((c, i) => ({ time: i * 60, open: c, high: c + 1, low: c - 1, close: c, volume: 100 + i }))

test('SMA', () => {
  assert.deepEqual(C.sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4])
})

test('EMA is seeded with the SMA and uses alpha 2/(n+1)', () => {
  const e = C.ema([1, 2, 3, 4, 5], 3)
  assert.deepEqual(e.slice(0, 3), [null, null, 2])
  near(e[3], 0.5 * 4 + 0.5 * 2)
  near(e[4], 0.5 * 5 + 0.5 * 3)
})

// StockCharts' published table rounds the averages (70.53, 66.32, 57.97); exact maths gives ~0.07 lower.
test("RSI matches Wilder's reference example (StockCharts)", () => {
  const closes = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.0, 46.03, 46.41, 46.22, 45.64]
  const r = C.rsi(closes, 14)
  assert.equal(r[13], null)
  near(r[14], 70.53, 0.1)
  near(r[15], 66.32, 0.15)
  near(r[19], 57.97, 0.15)
})

test('RSI is 100 on a rising series', () => {
  const r = C.rsi([1, 2, 3, 4, 5, 6, 7, 8], 3)
  near(r[7], 100)
})

test('Bollinger bands collapse on a flat series', () => {
  const b = C.bollinger([5, 5, 5, 5, 5], 3, 2)
  near(b.upper[4], 5)
  near(b.lower[4], 5)
})

test('MACD is zero on a flat series', () => {
  const m = C.macd(new Array(60).fill(10), 12, 26, 9)
  near(m.macd[59], 0)
  near(m.hist[59], 0)
})

test('Stochastic and Williams %R at range extremes', () => {
  const b = bars([1, 2, 3, 4, 5, 6])
  // close = high - 1, so %K is (c-ll)/(hh-ll) over the window
  const s = C.stochastic(b, 3, 1, 1)
  near(s.k[5], ((6 - 3) / (7 - 3)) * 100)
  const w = C.williamsR(b, 3)
  near(w[5], ((7 - 6) / (7 - 3)) * -100)
})

test('CCI is zero when price sits on its mean', () => {
  const c = C.cci(bars([5, 5, 5, 5, 5]), 3)
  near(c[4], 0)
})

test('OBV adds volume on up closes and subtracts on down closes', () => {
  const b = bars([1, 2, 1, 1])
  assert.deepEqual(C.obv(b), [0, 101, 101 - 102, 101 - 102])
})

test('VWAP resets each UTC day', () => {
  const b: Bar[] = [
    { time: 0, open: 10, high: 10, low: 10, close: 10, volume: 1 },
    { time: 60, open: 20, high: 20, low: 20, close: 20, volume: 3 },
    { time: 86400, open: 30, high: 30, low: 30, close: 30, volume: 1 },
  ]
  const v = C.vwap(b).vwap
  near(v[1], (10 + 60) / 4)
  near(v[2], 30)
})

test('Supertrend flips direction when price breaks the band', () => {
  const up = Array.from({ length: 30 }, (_, i) => 100 + i)
  const down = Array.from({ length: 30 }, (_, i) => 129 - i * 3)
  const s = C.supertrend(bars([...up, ...down]), 10, 3)
  assert.equal(s.dir[29], 1)
  assert.equal(s.dir[59], -1)
})

test('Parabolic SAR stays below price in an uptrend', () => {
  const b = bars(Array.from({ length: 20 }, (_, i) => 100 + i * 2))
  const sar = C.parabolicSar(b, 0.02, 0.02, 0.2)
  for (let i = 2; i < 20; i++) assert.ok((sar[i] as number) < b[i].low)
})

test('Heikin Ashi open is the midpoint of the previous HA candle', () => {
  const ha = C.heikinAshi(bars([10, 12, 11]))
  near(ha[1].open, (ha[0].open + ha[0].close) / 2)
  near(ha[1].close, (12 + 13 + 11 + 12) / 4)
})

test('crossAt detects crosses in both directions', () => {
  assert.equal(C.crossAt([1, 3], [2, 2], 1), 1)
  assert.equal(C.crossAt([3, 1], [2, 2], 1), -1)
  assert.equal(C.crossAt([3, 3], [2, 2], 1), 0)
})
