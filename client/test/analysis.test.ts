import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fairValueGaps, marketStructure, findPivots } from '../src/analysis/index.ts'
import { backtest } from '../src/trading/backtest.ts'
import { runScript, SCRIPT_EXAMPLE } from '../src/script/engine.ts'
import { loadBars } from '../src/services/market/index.ts'
import type { Bar } from '../src/types/index.ts'

const mk = (rows: [number, number, number, number][]): Bar[] => rows.map(([o, h, l, c], i) => ({ time: i * 3600, open: o, high: h, low: l, close: c, volume: 1 }))

test('detects a bullish fair value gap and its fill', () => {
  const b = mk([
    [10, 11, 9, 10.5],
    [10.5, 14, 10.4, 13.8],
    [13.8, 15, 12, 14.5], // low 12 > high 11 of bar 0: gap 11..12
    [14.5, 15, 14, 14.2],
    [14.2, 14.3, 10.8, 11], // trades back through 11: filled
  ])
  const all = fairValueGaps(b, { minPct: 0, maxZones: 10, bullColor: '#0f0', bearColor: '#f00', hideFilled: false })
  assert.equal(all.length, 1)
  const g = all[0] as { p1: number; p2: number; t2: number | null }
  assert.equal(g.p1, 12)
  assert.equal(g.p2, 11)
  assert.equal(g.t2, b[4].time)
  assert.equal(fairValueGaps(b, { minPct: 0, maxZones: 10, bullColor: '', bearColor: '', hideFilled: true }).length, 0)
})

test('pivots and break of structure', () => {
  // up, pullback, then a close above the swing high
  const closes = [10, 11, 12, 13, 14, 13, 12, 11, 12, 13, 14, 15, 16]
  const b = mk(closes.map((c) => [c, c + 0.2, c - 0.2, c]))
  const piv = findPivots(b, 2)
  assert.ok(piv.some((p) => p.type === 'high' && p.i === 4))
  const ms = marketStructure(b, 2)
  const bos = ms.breaks.find((x) => x.dir === 1)
  assert.ok(bos, 'expected a bullish break')
  assert.equal(bos.pivot.i, 4)
  assert.equal(b[bos.breakIndex].close > 14.2, true)
})

test('backtest fills at the next bar open (no look-ahead)', () => {
  const closes = Array.from({ length: 80 }, (_, i) => 100 + Math.sin(i / 5) * 10)
  const b = closes.map((c, i) => ({ time: i * 60, open: c - 0.5, high: c + 1, low: c - 1, close: c, volume: 1 }))
  const r = backtest(b, 'ma_cross', { fast: 3, slow: 8, type: 'SMA' }, { capital: 1000, sizePct: 100, commissionPct: 0, allowShort: false })
  assert.ok(r.trades.length > 0)
  for (const t of r.trades) {
    const i = b.findIndex((x) => x.time === t.entryTime)
    assert.equal(t.entryPrice, b[i].open)
  }
  assert.equal(r.equity.length, b.length)
})

test('example script compiles to two plots and signals', () => {
  const b = mk(Array.from({ length: 100 }, (_, i) => { const c = 100 + Math.sin(i / 7) * 5; return [c, c + 1, c - 1, c] }))
  const r = runScript(SCRIPT_EXAMPLE, b)
  assert.equal(r.plots.length, 2)
  assert.ok(r.longSignals && r.longSignals.some(Boolean))
  assert.equal(r.overlay, true)
})

test('45m bars are aggregated from 15m bars on 45-minute boundaries', async () => {
  const bars = await loadBars('demo:BTCUSDT', '45m', 50)
  assert.ok(bars.length >= 45)
  for (const x of bars) assert.equal(x.time % 2700, 0)
  for (let i = 1; i < bars.length; i++) assert.equal(bars[i].time - bars[i - 1].time, 2700)
})

test('demo data is deterministic across requests', async () => {
  const a = await loadBars('demo:ETHUSDT', '1d', 30)
  const b2 = await loadBars('demo:ETHUSDT', '1d', 30, a[a.length - 1].time)
  assert.deepEqual(a.slice(0, -1).map((x) => x.close), b2.slice(-(a.length - 1)).map((x) => x.close))
})
