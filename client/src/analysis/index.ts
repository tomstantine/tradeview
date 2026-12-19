// Price-action analysis: swings, market structure (HH/HL/LH/LL, BOS, CHoCH),
// order blocks, fair value gaps, supply/demand, support/resistance and auto trendlines.
// Each function returns drawable shapes in time/price space for the overlay primitive.

import type { Bar } from '../types'
import { atr } from '../indicators/calc'

export type Shape =
  | { kind: 'box'; t1: number; t2: number | null; p1: number; p2: number; fill: string; stroke?: string; label?: string; labelColor?: string }
  | { kind: 'line'; t1: number; p1: number; t2: number | null; p2: number; color: string; width: number; dash?: boolean; label?: string; extend?: boolean }
  | { kind: 'label'; t: number; p: number; text: string; color: string; pos: 'above' | 'below' }
  | { kind: 'profile'; rows: number; width: number; upColor: string; downColor: string; pocColor: string; vaPct: number }

export interface Pivot {
  i: number
  price: number
  type: 'high' | 'low'
}

export function findPivots(bars: Bar[], left: number, right = left): Pivot[] {
  const out: Pivot[] = []
  for (let i = left; i < bars.length - right; i++) {
    let isHigh = true
    let isLow = true
    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue
      if (bars[j].high >= bars[i].high && (j > i || bars[j].high > bars[i].high)) isHigh = false
      if (bars[j].low <= bars[i].low && (j > i || bars[j].low < bars[i].low)) isLow = false
      if (!isHigh && !isLow) break
    }
    if (isHigh) out.push({ i, price: bars[i].high, type: 'high' })
    if (isLow) out.push({ i, price: bars[i].low, type: 'low' })
  }
  return out
}

export interface StructureOptions {
  swing: number
  showSwings: boolean
  showBos: boolean
  showChoch: boolean
  bullColor: string
  bearColor: string
}

export interface StructureBreak {
  kind: 'BOS' | 'CHoCH'
  dir: 1 | -1
  pivot: Pivot
  breakIndex: number
}

export function marketStructure(bars: Bar[], swing: number) {
  const pivots = findPivots(bars, swing)
  const labels: { p: Pivot; text: 'HH' | 'LH' | 'HL' | 'LL' }[] = []
  let lastHigh: Pivot | null = null
  let lastLow: Pivot | null = null
  for (const p of pivots) {
    if (p.type === 'high') {
      if (lastHigh) labels.push({ p, text: p.price > lastHigh.price ? 'HH' : 'LH' })
      lastHigh = p
    } else {
      if (lastLow) labels.push({ p, text: p.price > lastLow.price ? 'HL' : 'LL' })
      lastLow = p
    }
  }

  // Break detection: a pivot becomes "known" `swing` bars after it forms.
  const breaks: StructureBreak[] = []
  let trend = 0
  let activeHigh: Pivot | null = null
  let activeLow: Pivot | null = null
  let pi = 0
  for (let i = 0; i < bars.length; i++) {
    while (pi < pivots.length && pivots[pi].i + swing <= i) {
      const p = pivots[pi++]
      if (p.type === 'high') activeHigh = p
      else activeLow = p
    }
    const c = bars[i].close
    if (activeHigh && c > activeHigh.price) {
      breaks.push({ kind: trend === -1 ? 'CHoCH' : 'BOS', dir: 1, pivot: activeHigh, breakIndex: i })
      trend = 1
      activeHigh = null
    } else if (activeLow && c < activeLow.price) {
      breaks.push({ kind: trend === 1 ? 'CHoCH' : 'BOS', dir: -1, pivot: activeLow, breakIndex: i })
      trend = -1
      activeLow = null
    }
  }
  return { pivots, labels, breaks, trend }
}

export function structureShapes(bars: Bar[], o: StructureOptions): Shape[] {
  if (bars.length < o.swing * 2 + 2) return []
  const { labels, breaks } = marketStructure(bars, o.swing)
  const shapes: Shape[] = []
  if (o.showSwings) {
    for (const l of labels) {
      const bull = l.text === 'HH' || l.text === 'HL'
      shapes.push({
        kind: 'label',
        t: bars[l.p.i].time,
        p: l.p.price,
        text: l.text,
        color: bull ? o.bullColor : o.bearColor,
        pos: l.p.type === 'high' ? 'above' : 'below',
      })
    }
  }
  for (const b of breaks) {
    if (b.kind === 'BOS' && !o.showBos) continue
    if (b.kind === 'CHoCH' && !o.showChoch) continue
    shapes.push({
      kind: 'line',
      t1: bars[b.pivot.i].time,
      p1: b.pivot.price,
      t2: bars[b.breakIndex].time,
      p2: b.pivot.price,
      color: b.dir === 1 ? o.bullColor : o.bearColor,
      width: 1,
      dash: b.kind === 'BOS',
      label: b.kind,
    })
  }
  return shapes
}

export interface ZoneOptions {
  swing: number
  maxZones: number
  bullColor: string
  bearColor: string
  hideMitigated: boolean
}

function mitigation(bars: Bar[], from: number, dir: 1 | -1, top: number, bottom: number): number | null {
  for (let j = from; j < bars.length; j++) {
    if (dir === 1 && bars[j].close < bottom) return j
    if (dir === -1 && bars[j].close > top) return j
  }
  return null
}

function withAlpha(color: string, alpha: number): string {
  if (color.startsWith('#') && color.length === 7) {
    const n = parseInt(color.slice(1), 16)
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`
  }
  return color
}

/** Order blocks: the extreme opposing candle before each structure break. */
export function orderBlocks(bars: Bar[], o: ZoneOptions): Shape[] {
  if (bars.length < o.swing * 2 + 2) return []
  const { breaks } = marketStructure(bars, o.swing)
  const zones: { start: number; end: number | null; top: number; bottom: number; dir: 1 | -1 }[] = []
  for (const b of breaks) {
    let best = -1
    for (let j = b.breakIndex - 1; j >= b.pivot.i && j >= 0; j--) {
      const bar = bars[j]
      if (b.dir === 1 && bar.close < bar.open && (best < 0 || bar.low < bars[best].low)) best = j
      if (b.dir === -1 && bar.close > bar.open && (best < 0 || bar.high > bars[best].high)) best = j
    }
    if (best < 0) continue
    const top = bars[best].high
    const bottom = bars[best].low
    const end = mitigation(bars, b.breakIndex + 1, b.dir, top, bottom)
    if (end != null && o.hideMitigated) continue
    zones.push({ start: best, end, top, bottom, dir: b.dir })
  }
  return zones.slice(-o.maxZones).map((z) => ({
    kind: 'box' as const,
    t1: bars[z.start].time,
    t2: z.end == null ? null : bars[z.end].time,
    p1: z.top,
    p2: z.bottom,
    fill: withAlpha(z.dir === 1 ? o.bullColor : o.bearColor, 0.18),
    stroke: withAlpha(z.dir === 1 ? o.bullColor : o.bearColor, 0.6),
    label: z.dir === 1 ? 'Bull OB' : 'Bear OB',
    labelColor: z.dir === 1 ? o.bullColor : o.bearColor,
  }))
}

export interface FvgOptions {
  minPct: number
  maxZones: number
  bullColor: string
  bearColor: string
  hideFilled: boolean
}

/** Three-candle fair value gaps. A gap ends when price trades back through it. */
export function fairValueGaps(bars: Bar[], o: FvgOptions): Shape[] {
  const gaps: { start: number; end: number | null; top: number; bottom: number; dir: 1 | -1 }[] = []
  for (let i = 2; i < bars.length; i++) {
    const a = bars[i - 2]
    const c = bars[i]
    if (c.low > a.high && ((c.low - a.high) / a.high) * 100 >= o.minPct) {
      let end: number | null = null
      for (let j = i + 1; j < bars.length; j++) if (bars[j].low <= a.high) { end = j; break }
      gaps.push({ start: i - 2, end, top: c.low, bottom: a.high, dir: 1 })
    } else if (c.high < a.low && ((a.low - c.high) / a.low) * 100 >= o.minPct) {
      let end: number | null = null
      for (let j = i + 1; j < bars.length; j++) if (bars[j].high >= a.low) { end = j; break }
      gaps.push({ start: i - 2, end, top: a.low, bottom: c.high, dir: -1 })
    }
  }
  return gaps
    .filter((g) => !(o.hideFilled && g.end != null))
    .slice(-o.maxZones)
    .map((g) => ({
      kind: 'box' as const,
      t1: bars[g.start].time,
      t2: g.end == null ? null : bars[g.end].time,
      p1: g.top,
      p2: g.bottom,
      fill: withAlpha(g.dir === 1 ? o.bullColor : o.bearColor, 0.2),
      label: g.dir === 1 ? 'FVG+' : 'FVG−',
      labelColor: g.dir === 1 ? o.bullColor : o.bearColor,
    }))
}

/** Supply and demand: a tight base (1–3 small candles) followed by an impulse candle. */
export function supplyDemand(bars: Bar[], o: { impulse: number; maxZones: number; bullColor: string; bearColor: string; hideMitigated: boolean }): Shape[] {
  const a = atr(bars, 14)
  const zones: { start: number; end: number | null; top: number; bottom: number; dir: 1 | -1 }[] = []
  for (let i = 3; i < bars.length; i++) {
    const at = a[i]
    if (at == null) continue
    const b = bars[i]
    const body = Math.abs(b.close - b.open)
    if (body < o.impulse * at) continue
    let baseStart = i
    for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
      const range = bars[j].high - bars[j].low
      if (range <= at * 0.8) baseStart = j
      else break
    }
    if (baseStart === i) continue
    let top = -Infinity
    let bottom = Infinity
    for (let j = baseStart; j < i; j++) {
      top = Math.max(top, bars[j].high)
      bottom = Math.min(bottom, bars[j].low)
    }
    const dir: 1 | -1 = b.close > b.open ? 1 : -1
    const end = mitigation(bars, i + 1, dir, top, bottom)
    if (end != null && o.hideMitigated) continue
    zones.push({ start: baseStart, end, top, bottom, dir })
  }
  return zones.slice(-o.maxZones).map((z) => ({
    kind: 'box' as const,
    t1: bars[z.start].time,
    t2: z.end == null ? null : bars[z.end].time,
    p1: z.top,
    p2: z.bottom,
    fill: withAlpha(z.dir === 1 ? o.bullColor : o.bearColor, 0.14),
    stroke: withAlpha(z.dir === 1 ? o.bullColor : o.bearColor, 0.5),
    label: z.dir === 1 ? 'Demand' : 'Supply',
    labelColor: z.dir === 1 ? o.bullColor : o.bearColor,
  }))
}

/** Horizontal levels where several swing points cluster. */
export function supportResistance(bars: Bar[], o: { swing: number; minTouches: number; maxLevels: number; supColor: string; resColor: string }): Shape[] {
  if (bars.length < 30) return []
  const pivots = findPivots(bars, o.swing)
  const a = atr(bars, 14)
  const tol = ((a[a.length - 1] as number) ?? 0) * 0.6
  const clusters: { price: number; touches: number; first: number }[] = []
  for (const p of pivots) {
    const c = clusters.find((cl) => Math.abs(cl.price - p.price) <= tol)
    if (c) {
      c.price = (c.price * c.touches + p.price) / (c.touches + 1)
      c.touches++
      c.first = Math.min(c.first, p.i)
    } else {
      clusters.push({ price: p.price, touches: 1, first: p.i })
    }
  }
  const last = bars[bars.length - 1].close
  return clusters
    .filter((c) => c.touches >= o.minTouches)
    .sort((x, y) => Math.abs(x.price - last) - Math.abs(y.price - last))
    .slice(0, o.maxLevels)
    .map((c) => ({
      kind: 'line' as const,
      t1: bars[c.first].time,
      p1: c.price,
      t2: null,
      p2: c.price,
      color: c.price < last ? o.supColor : o.resColor,
      width: Math.min(4, c.touches),
      label: `${c.price < last ? 'S' : 'R'} ×${c.touches}`,
      extend: true,
    }))
}

/** Trendlines through the two most recent swing highs (falling) and lows (rising). */
export function autoTrendlines(bars: Bar[], o: { swing: number; supColor: string; resColor: string }): Shape[] {
  const pivots = findPivots(bars, o.swing)
  const highs = pivots.filter((p) => p.type === 'high')
  const lows = pivots.filter((p) => p.type === 'low')
  const shapes: Shape[] = []
  const tryLine = (list: Pivot[], wantFalling: boolean, color: string) => {
    for (let k = list.length - 1; k >= 1; k--) {
      const b = list[k]
      for (let m = k - 1; m >= Math.max(0, k - 4); m--) {
        const a = list[m]
        const slope = (b.price - a.price) / (b.i - a.i)
        if (wantFalling ? slope >= 0 : slope <= 0) continue
        // The line must not be violated by closes between the two anchors.
        let ok = true
        for (let j = a.i + 1; j < b.i && ok; j++) {
          const lv = a.price + slope * (j - a.i)
          if (wantFalling ? bars[j].close > lv : bars[j].close < lv) ok = false
        }
        if (!ok) continue
        shapes.push({ kind: 'line', t1: bars[a.i].time, p1: a.price, t2: bars[b.i].time, p2: b.price, color, width: 2, extend: true })
        return
      }
    }
  }
  tryLine(highs, true, o.resColor)
  tryLine(lows, false, o.supColor)
  return shapes
}

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]

/** Fibonacci retracement between the highest high and lowest low of the lookback window. */
export function autoFib(bars: Bar[], o: { lookback: number; color: string }): Shape[] {
  if (bars.length < 5) return []
  const from = Math.max(0, bars.length - o.lookback)
  let hi = from
  let lo = from
  for (let i = from; i < bars.length; i++) {
    if (bars[i].high > bars[hi].high) hi = i
    if (bars[i].low < bars[lo].low) lo = i
  }
  const up = lo < hi // swing up: retrace measured from high down
  const top = bars[hi].high
  const bottom = bars[lo].low
  const start = Math.min(hi, lo)
  return FIB_LEVELS.map((lvl) => {
    const price = up ? top - (top - bottom) * lvl : bottom + (top - bottom) * lvl
    return {
      kind: 'line' as const,
      t1: bars[start].time,
      p1: price,
      t2: null,
      p2: price,
      color: o.color,
      width: 1,
      dash: lvl !== 0 && lvl !== 1,
      label: `${lvl} (${price.toPrecision(6)})`,
      extend: true,
    }
  })
}
