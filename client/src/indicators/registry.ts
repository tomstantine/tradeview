import type { Bar, IndicatorInstance, PlotStyle } from '../types'
import { uid } from '../lib/id'
import * as C from './calc'
import type { Series, SourceId } from './calc'
import * as A from '../analysis'
import type { Shape } from '../analysis'

export type InputValue = number | string | boolean
export interface InputDef {
  key: string
  label: string
  type: 'int' | 'float' | 'source' | 'select' | 'bool'
  default: InputValue
  min?: number
  max?: number
  step?: number
  options?: string[]
}

export interface PlotDef {
  key: string
  label: string
  color: string
  lineWidth?: number
  kind?: 'line' | 'histogram' | 'points' | 'step'
  /** Bars to shift the plot by (positive = into the future). */
  offset?: (inputs: Record<string, InputValue>) => number
  /** Only a colour slot for analysis overlays; no series is drawn. */
  styleOnly?: boolean
}

export type Category = 'Trend' | 'Momentum' | 'Volume' | 'Price action'

export interface IndicatorDef {
  type: string
  name: string
  short: string
  category: Category
  description: string
  /** overlay = main price pane; separate = new pane; volume = main pane, volume scale. */
  pane: 'overlay' | 'separate' | 'volume'
  inputs: InputDef[]
  plots: PlotDef[]
  levels?: (inputs: Record<string, InputValue>) => { value: number; color: string }[]
  fills?: { a: string; b: string; color: string }[]
  calc?: (bars: Bar[], inp: Record<string, InputValue>) => Record<string, Series>
  /** Per-point colour, e.g. histogram up/down. */
  pointColor?: (plot: string, value: number, i: number, out: Record<string, Series>, styles: Record<string, PlotStyle>, bars: Bar[]) => string | undefined
  analyze?: (bars: Bar[], inp: Record<string, InputValue>, styles: Record<string, PlotStyle>) => Shape[]
}

const n = (v: InputValue) => Number(v)
const src = (v: InputValue) => String(v) as SourceId
const len = (key = 'length', def = 14, label = 'Length'): InputDef => ({ key, label, type: 'int', default: def, min: 1, max: 1000 })
const source: InputDef = { key: 'source', label: 'Source', type: 'source', default: 'close' }

const UP = '#089981'
const DOWN = '#f23645'

export const INDICATORS: IndicatorDef[] = [
  // ---- Trend --------------------------------------------------------------
  {
    type: 'sma', name: 'Moving Average', short: 'MA', category: 'Trend', pane: 'overlay',
    description: 'Simple moving average of the chosen source.',
    inputs: [len('length', 20), source],
    plots: [{ key: 'ma', label: 'MA', color: '#2962ff', lineWidth: 2 }],
    calc: (b, i) => ({ ma: C.sma(C.source(b, src(i.source)), n(i.length)) }),
  },
  {
    type: 'ema', name: 'Moving Average Exponential', short: 'EMA', category: 'Trend', pane: 'overlay',
    description: 'Exponential moving average of the chosen source.',
    inputs: [len('length', 50), source],
    plots: [{ key: 'ema', label: 'EMA', color: '#ff9800', lineWidth: 2 }],
    calc: (b, i) => ({ ema: C.ema(C.source(b, src(i.source)), n(i.length)) }),
  },
  {
    type: 'bb', name: 'Bollinger Bands', short: 'BB', category: 'Trend', pane: 'overlay',
    description: 'SMA basis with bands at ±k standard deviations.',
    inputs: [len('length', 20), source, { key: 'mult', label: 'StdDev', type: 'float', default: 2, min: 0.1, max: 10, step: 0.1 }],
    plots: [
      { key: 'basis', label: 'Basis', color: '#2962ff', lineWidth: 1 },
      { key: 'upper', label: 'Upper', color: '#f23645', lineWidth: 1 },
      { key: 'lower', label: 'Lower', color: '#089981', lineWidth: 1 },
    ],
    fills: [{ a: 'upper', b: 'lower', color: 'rgba(33,150,243,0.07)' }],
    calc: (b, i) => C.bollinger(C.source(b, src(i.source)), n(i.length), n(i.mult)),
  },
  {
    type: 'supertrend', name: 'Supertrend', short: 'Supertrend', category: 'Trend', pane: 'overlay',
    description: 'ATR-based trailing stop that flips with the trend.',
    inputs: [len('period', 10, 'ATR Length'), { key: 'mult', label: 'Factor', type: 'float', default: 3, min: 0.1, max: 20, step: 0.1 }],
    plots: [
      { key: 'up', label: 'Up Trend', color: UP, lineWidth: 2, kind: 'step' },
      { key: 'down', label: 'Down Trend', color: DOWN, lineWidth: 2, kind: 'step' },
    ],
    calc: (b, i) => {
      const s = C.supertrend(b, n(i.period), n(i.mult))
      return { up: s.up, down: s.down }
    },
  },
  {
    type: 'ichimoku', name: 'Ichimoku Cloud', short: 'Ichimoku', category: 'Trend', pane: 'overlay',
    description: 'Conversion, base, leading spans (cloud) and lagging span.',
    inputs: [len('conv', 9, 'Conversion Line Length'), len('base', 26, 'Base Line Length'), len('spanB', 52, 'Leading Span B Length'), len('disp', 26, 'Displacement')],
    plots: [
      { key: 'tenkan', label: 'Conversion Line', color: '#2962ff', lineWidth: 1 },
      { key: 'kijun', label: 'Base Line', color: '#b71c1c', lineWidth: 1 },
      { key: 'chikou', label: 'Lagging Span', color: '#43a047', lineWidth: 1, offset: (i) => -(n(i.disp) - 1) },
      { key: 'spanA', label: 'Leading Span A', color: '#a5d6a7', lineWidth: 1, offset: (i) => n(i.disp) - 1 },
      { key: 'spanB', label: 'Leading Span B', color: '#ef9a9a', lineWidth: 1, offset: (i) => n(i.disp) - 1 },
    ],
    fills: [{ a: 'spanA', b: 'spanB', color: 'rgba(67,160,71,0.10)' }],
    calc: (b, i) => C.ichimoku(b, n(i.conv), n(i.base), n(i.spanB)),
  },
  {
    type: 'psar', name: 'Parabolic SAR', short: 'SAR', category: 'Trend', pane: 'overlay',
    description: 'Stop-and-reverse points that trail price.',
    inputs: [
      { key: 'start', label: 'Start', type: 'float', default: 0.02, min: 0.001, max: 1, step: 0.001 },
      { key: 'inc', label: 'Increment', type: 'float', default: 0.02, min: 0.001, max: 1, step: 0.001 },
      { key: 'max', label: 'Max value', type: 'float', default: 0.2, min: 0.01, max: 1, step: 0.01 },
    ],
    plots: [{ key: 'sar', label: 'ParabolicSAR', color: '#2962ff', lineWidth: 2, kind: 'points' }],
    calc: (b, i) => ({ sar: C.parabolicSar(b, n(i.start), n(i.inc), n(i.max)) }),
  },
  // ---- Momentum ---------------------------------------------------------
  {
    type: 'rsi', name: 'Relative Strength Index', short: 'RSI', category: 'Momentum', pane: 'separate',
    description: "Wilder's RSI with overbought/oversold levels.",
    inputs: [len('length', 14), source, { key: 'ob', label: 'Upper band', type: 'int', default: 70, min: 50, max: 100 }, { key: 'os', label: 'Lower band', type: 'int', default: 30, min: 0, max: 50 }],
    plots: [{ key: 'rsi', label: 'RSI', color: '#7e57c2', lineWidth: 2 }],
    levels: (i) => [
      { value: n(i.ob), color: '#787b86' },
      { value: 50, color: 'rgba(120,123,134,0.5)' },
      { value: n(i.os), color: '#787b86' },
    ],
    calc: (b, i) => ({ rsi: C.rsi(C.source(b, src(i.source)), n(i.length)) }),
  },
  {
    type: 'macd', name: 'MACD', short: 'MACD', category: 'Momentum', pane: 'separate',
    description: 'Moving average convergence/divergence with signal line and histogram.',
    inputs: [len('fast', 12, 'Fast Length'), len('slow', 26, 'Slow Length'), len('signal', 9, 'Signal Smoothing'), source],
    plots: [
      { key: 'hist', label: 'Histogram', color: '#26a69a', kind: 'histogram' },
      { key: 'macd', label: 'MACD', color: '#2962ff', lineWidth: 2 },
      { key: 'signal', label: 'Signal', color: '#ff6d00', lineWidth: 2 },
    ],
    levels: () => [{ value: 0, color: 'rgba(120,123,134,0.5)' }],
    calc: (b, i) => C.macd(C.source(b, src(i.source)), n(i.fast), n(i.slow), n(i.signal)),
    pointColor: (plot, v, i, out) => {
      if (plot !== 'hist') return undefined
      const prev = out.hist[i - 1]
      const rising = prev == null || v >= prev
      return v >= 0 ? (rising ? '#26a69a' : '#b2dfdb') : rising ? '#ffcdd2' : '#ff5252'
    },
  },
  {
    type: 'stoch', name: 'Stochastic', short: 'Stoch', category: 'Momentum', pane: 'separate',
    description: '%K and %D stochastic oscillator.',
    inputs: [len('k', 14, '%K Length'), len('smooth', 1, '%K Smoothing'), len('d', 3, '%D Smoothing')],
    plots: [
      { key: 'k', label: '%K', color: '#2962ff', lineWidth: 2 },
      { key: 'd', label: '%D', color: '#ff6d00', lineWidth: 2 },
    ],
    levels: () => [
      { value: 80, color: '#787b86' },
      { value: 20, color: '#787b86' },
    ],
    calc: (b, i) => C.stochastic(b, n(i.k), n(i.smooth), n(i.d)),
  },
  {
    type: 'cci', name: 'Commodity Channel Index', short: 'CCI', category: 'Momentum', pane: 'separate',
    description: 'Deviation of typical price from its average.',
    inputs: [len('length', 20)],
    plots: [{ key: 'cci', label: 'CCI', color: '#2962ff', lineWidth: 2 }],
    levels: () => [
      { value: 100, color: '#787b86' },
      { value: 0, color: 'rgba(120,123,134,0.5)' },
      { value: -100, color: '#787b86' },
    ],
    calc: (b, i) => ({ cci: C.cci(b, n(i.length)) }),
  },
  {
    type: 'willr', name: 'Williams %R', short: '%R', category: 'Momentum', pane: 'separate',
    description: 'Close relative to the high-low range, 0 to -100.',
    inputs: [len('length', 14)],
    plots: [{ key: 'r', label: '%R', color: '#7e57c2', lineWidth: 2 }],
    levels: () => [
      { value: -20, color: '#787b86' },
      { value: -50, color: 'rgba(120,123,134,0.5)' },
      { value: -80, color: '#787b86' },
    ],
    calc: (b, i) => ({ r: C.williamsR(b, n(i.length)) }),
  },
  // ---- Volume -------------------------------------------------------------
  {
    type: 'volume', name: 'Volume', short: 'Vol', category: 'Volume', pane: 'separate',
    description: 'Volume histogram with moving average.',
    inputs: [len('ma', 20, 'MA Length')],
    plots: [
      { key: 'vol', label: 'Volume', color: '#26a69a', kind: 'histogram' },
      { key: 'ma', label: 'Volume MA', color: '#2962ff', lineWidth: 1 },
    ],
    calc: (b, i) => {
      const v = b.map((x) => x.volume)
      return { vol: v, ma: C.sma(v, n(i.ma)) }
    },
    pointColor: (plot, _v, i, _o, _s, bars) =>
      plot === 'vol' ? (bars[i].close >= bars[i].open ? 'rgba(8,153,129,0.6)' : 'rgba(242,54,69,0.6)') : undefined,
  },
  {
    type: 'vsma', name: 'Volume SMA', short: 'Vol SMA', category: 'Volume', pane: 'volume',
    description: 'Moving average drawn over the main chart volume bars.',
    inputs: [len('length', 20)],
    plots: [{ key: 'ma', label: 'Volume SMA', color: '#ff9800', lineWidth: 2 }],
    calc: (b, i) => ({ ma: C.sma(b.map((x) => x.volume), n(i.length)) }),
  },
  {
    type: 'obv', name: 'On Balance Volume', short: 'OBV', category: 'Volume', pane: 'separate',
    description: 'Cumulative volume signed by close direction.',
    inputs: [len('ma', 20, 'Smoothing Length')],
    plots: [
      { key: 'obv', label: 'OBV', color: '#2962ff', lineWidth: 2 },
      { key: 'ma', label: 'Smoothing', color: '#ff9800', lineWidth: 1 },
    ],
    calc: (b, i) => {
      const o = C.obv(b)
      return { obv: o, ma: C.sma(o, n(i.ma)) }
    },
  },
  {
    type: 'vwap', name: 'VWAP', short: 'VWAP', category: 'Volume', pane: 'overlay',
    description: 'Volume-weighted average price, anchored per session.',
    inputs: [{ key: 'anchor', label: 'Anchor Period', type: 'select', default: 'day', options: ['day', 'week', 'month'] }, { ...source, default: 'hlc3' }, { key: 'bands', label: 'Show ±1σ bands', type: 'bool', default: false }],
    plots: [
      { key: 'vwap', label: 'VWAP', color: '#2962ff', lineWidth: 2 },
      { key: 'upper', label: 'Upper Band', color: '#4caf50', lineWidth: 1 },
      { key: 'lower', label: 'Lower Band', color: '#4caf50', lineWidth: 1 },
    ],
    calc: (b, i) => {
      const r = C.vwap(b, String(i.anchor) as 'day', src(i.source))
      const empty = b.map(() => null)
      return { vwap: r.vwap, upper: i.bands ? r.upper : empty, lower: i.bands ? r.lower : empty }
    },
  },
  // ---- Price action (rendered by the overlay primitive) ---------------------
  {
    type: 'structure', name: 'Market Structure (HH/HL, BOS, CHoCH)', short: 'Structure', category: 'Price action', pane: 'overlay',
    description: 'Swing labels, break of structure and change of character.',
    inputs: [
      len('swing', 5, 'Swing length'),
      { key: 'swings', label: 'Show HH/HL/LH/LL', type: 'bool', default: true },
      { key: 'bos', label: 'Show BOS', type: 'bool', default: true },
      { key: 'choch', label: 'Show CHoCH', type: 'bool', default: true },
    ],
    plots: [
      { key: 'bull', label: 'Bullish', color: UP, styleOnly: true },
      { key: 'bear', label: 'Bearish', color: DOWN, styleOnly: true },
    ],
    analyze: (b, i, s) => A.structureShapes(b, { swing: n(i.swing), showSwings: !!i.swings, showBos: !!i.bos, showChoch: !!i.choch, bullColor: s.bull.color, bearColor: s.bear.color }),
  },
  {
    type: 'ob', name: 'Order Blocks', short: 'OB', category: 'Price action', pane: 'overlay',
    description: 'Last opposing candle before a structure break, until mitigated.',
    inputs: [len('swing', 5, 'Swing length'), len('max', 6, 'Max blocks'), { key: 'hide', label: 'Hide mitigated', type: 'bool', default: false }],
    plots: [
      { key: 'bull', label: 'Bullish', color: '#2962ff', styleOnly: true },
      { key: 'bear', label: 'Bearish', color: '#e91e63', styleOnly: true },
    ],
    analyze: (b, i, s) => A.orderBlocks(b, { swing: n(i.swing), maxZones: n(i.max), hideMitigated: !!i.hide, bullColor: s.bull.color, bearColor: s.bear.color }),
  },
  {
    type: 'fvg', name: 'Fair Value Gaps', short: 'FVG', category: 'Price action', pane: 'overlay',
    description: 'Three-candle imbalances, until filled.',
    inputs: [{ key: 'min', label: 'Min gap %', type: 'float', default: 0.05, min: 0, max: 10, step: 0.01 }, len('max', 12, 'Max gaps'), { key: 'hide', label: 'Hide filled', type: 'bool', default: true }],
    plots: [
      { key: 'bull', label: 'Bullish', color: UP, styleOnly: true },
      { key: 'bear', label: 'Bearish', color: DOWN, styleOnly: true },
    ],
    analyze: (b, i, s) => A.fairValueGaps(b, { minPct: n(i.min), maxZones: n(i.max), hideFilled: !!i.hide, bullColor: s.bull.color, bearColor: s.bear.color }),
  },
  {
    type: 'sd', name: 'Supply & Demand Zones', short: 'S/D', category: 'Price action', pane: 'overlay',
    description: 'Bases followed by impulsive candles.',
    inputs: [{ key: 'impulse', label: 'Impulse (× ATR)', type: 'float', default: 1.8, min: 0.5, max: 10, step: 0.1 }, len('max', 6, 'Max zones'), { key: 'hide', label: 'Hide mitigated', type: 'bool', default: true }],
    plots: [
      { key: 'bull', label: 'Demand', color: '#00bcd4', styleOnly: true },
      { key: 'bear', label: 'Supply', color: '#ff9800', styleOnly: true },
    ],
    analyze: (b, i, s) => A.supplyDemand(b, { impulse: n(i.impulse), maxZones: n(i.max), hideMitigated: !!i.hide, bullColor: s.bull.color, bearColor: s.bear.color }),
  },
  {
    type: 'sr', name: 'Support & Resistance', short: 'S/R', category: 'Price action', pane: 'overlay',
    description: 'Levels where several swing points cluster.',
    inputs: [len('swing', 8, 'Swing length'), len('touches', 2, 'Min touches'), len('max', 6, 'Max levels')],
    plots: [
      { key: 'sup', label: 'Support', color: UP, styleOnly: true },
      { key: 'res', label: 'Resistance', color: DOWN, styleOnly: true },
    ],
    analyze: (b, i, s) => A.supportResistance(b, { swing: n(i.swing), minTouches: n(i.touches), maxLevels: n(i.max), supColor: s.sup.color, resColor: s.res.color }),
  },
  {
    type: 'trendlines', name: 'Auto Trendlines', short: 'Trendlines', category: 'Price action', pane: 'overlay',
    description: 'Detects the latest valid rising and falling trendlines.',
    inputs: [len('swing', 6, 'Swing length')],
    plots: [
      { key: 'sup', label: 'Support', color: UP, styleOnly: true },
      { key: 'res', label: 'Resistance', color: DOWN, styleOnly: true },
    ],
    analyze: (b, i, s) => A.autoTrendlines(b, { swing: n(i.swing), supColor: s.sup.color, resColor: s.res.color }),
  },
  {
    type: 'autofib', name: 'Auto Fib Retracement', short: 'Auto Fib', category: 'Price action', pane: 'overlay',
    description: 'Fibonacci levels of the recent high/low swing.',
    inputs: [len('lookback', 150, 'Lookback bars')],
    plots: [{ key: 'line', label: 'Levels', color: '#ff9800', styleOnly: true }],
    analyze: (b, i, s) => A.autoFib(b, { lookback: n(i.lookback), color: s.line.color }),
  },
  {
    type: 'vprofile', name: 'Volume Profile (Visible Range)', short: 'VPVR', category: 'Volume', pane: 'overlay',
    description: 'Volume by price for the bars on screen, with POC and value area.',
    inputs: [len('rows', 24, 'Row count'), { key: 'width', label: 'Width %', type: 'int', default: 30, min: 5, max: 80 }, { key: 'va', label: 'Value area %', type: 'int', default: 70, min: 10, max: 100 }],
    plots: [
      { key: 'up', label: 'Up volume', color: 'rgba(8,153,129,0.45)', styleOnly: true },
      { key: 'down', label: 'Down volume', color: 'rgba(242,54,69,0.45)', styleOnly: true },
      { key: 'poc', label: 'POC', color: '#ffeb3b', styleOnly: true },
    ],
    analyze: (_b, i, s) => [{ kind: 'profile', rows: n(i.rows), width: n(i.width), vaPct: n(i.va), upColor: s.up.color, downColor: s.down.color, pocColor: s.poc.color }],
  },
]

export const INDICATOR_BY_TYPE: Record<string, IndicatorDef> = Object.fromEntries(INDICATORS.map((d) => [d.type, d]))

export function createIndicator(type: string): IndicatorInstance {
  const def = INDICATOR_BY_TYPE[type]
  if (!def) throw new Error(`Unknown indicator ${type}`)
  return {
    id: uid('ind_'),
    type,
    inputs: Object.fromEntries(def.inputs.map((i) => [i.key, i.default])),
    plots: Object.fromEntries(def.plots.map((p) => [p.key, { color: p.color, lineWidth: p.lineWidth ?? 1, visible: true }])),
    visible: true,
  }
}

/** Fills in inputs/plots that older saved instances may lack. */
export function normalizeIndicator(inst: IndicatorInstance): IndicatorInstance {
  const def = INDICATOR_BY_TYPE[inst.type]
  if (!def) return inst
  const fresh = createIndicator(inst.type)
  return {
    ...inst,
    inputs: { ...fresh.inputs, ...inst.inputs },
    plots: { ...fresh.plots, ...inst.plots },
  }
}

export function indicatorTitle(inst: IndicatorInstance): string {
  const def = INDICATOR_BY_TYPE[inst.type]
  if (!def) return inst.type
  const args = def.inputs.filter((i) => i.type === 'int' || i.type === 'float').map((i) => inst.inputs[i.key])
  return args.length ? `${def.short} ${args.join(' ')}` : def.short
}
