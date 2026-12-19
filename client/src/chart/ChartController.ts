import {
  AreaSeries, BarSeries, CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, LineType,
  PriceScaleMode, createChart, createSeriesMarkers, createTextWatermark,
} from 'lightweight-charts'
import type {
  IChartApi, IPriceLine, ISeriesApi, ISeriesMarkersPluginApi, ITextWatermarkPluginApi, Logical, MouseEventParams, SeriesMarker,
  SeriesType, Time, UTCTimestamp,
} from 'lightweight-charts'
import type { Anchor, Bar, ChartSettings, ChartType, Drawing, DrawingType, IndicatorInstance, ToolId } from '../types'
import { heikinAshi } from '../indicators/calc'
import type { Series } from '../indicators/calc'
import { getIndicatorDef } from '../indicators/defs'
import type { Shape } from '../analysis'
import { CanvasPrimitive } from './primitives/CanvasPrimitive'
import { drawDrawing, handles, hitTest, lineAtFactory, moveHandle, hexAlpha } from './drawings/render'
import type { Conv, Hit } from './drawings/render'
import { DRAWING_TOOLS } from './drawings/tools'
import { defaultStyle } from '../store/app'
import { fmtPrice, pricePrecision } from '../lib/format'
import { uid } from '../lib/id'

export interface LegendIndicator {
  id: string
  values: { color: string; value: number | null }[]
}

export interface LegendData {
  bar: Bar | null
  prevClose: number | null
  indicators: LegendIndicator[]
  hovering: boolean
}

export interface MarkerSpec {
  time: number
  position: 'aboveBar' | 'belowBar'
  color: string
  shape: 'arrowUp' | 'arrowDown' | 'circle'
  text: string
}

export interface PriceLineSpec {
  price: number
  color: string
  title: string
  dashed?: boolean
}

export interface ContextInfo {
  x: number
  y: number
  clientX: number
  clientY: number
  price: number
  time: number
  drawingId: string | null
}

export interface ControllerCallbacks {
  onLegend(d: LegendData): void
  onCrosshair(time: number | null, price: number | null): void
  onNeedHistory(): void
  onDrawingCreate(d: Drawing): void
  onDrawingChange(id: string, points: Anchor[]): void
  onSelect(id: string | null): void
  onEditDrawing(id: string): void
  onToolDone(): void
  onContextMenu(info: ContextInfo): void
  onReplayPick(index: number): void
}

interface IndicatorRuntime {
  inst: IndicatorInstance
  series: Map<string, ISeriesApi<SeriesType>>
  out: Record<string, Series>
  shapes: Shape[]
}

interface DragState {
  id: string
  hit: Hit
  startLogical: number
  startPrice: number
  original: Anchor[]
  moved: boolean
}

interface Draft {
  d: Drawing
  step: number
  downX: number
  downY: number
  dragging: boolean
}

const t = (s: number) => s as UTCTimestamp

function localTime(sec: number, withTime: boolean): string {
  const d = new Date(sec * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  const date = `${p(d.getDate())} ${d.toLocaleString('en-US', { month: 'short' })} '${String(d.getFullYear()).slice(2)}`
  return withTime ? `${date}  ${p(d.getHours())}:${p(d.getMinutes())}` : date
}

export class ChartController {
  readonly chart: IChartApi
  private main!: ISeriesApi<SeriesType>
  private volume: ISeriesApi<'Histogram'>
  private overlay: CanvasPrimitive
  private drawLayer: CanvasPrimitive
  private watermark: ITextWatermarkPluginApi<Time>
  private raw: Bar[] = []
  private display: Bar[] = []
  private chartType: ChartType = 'candles'
  private tfSeconds = 3600
  private intraday = true
  private precision = 2
  private settings: ChartSettings
  private indicators: IndicatorRuntime[] = []
  private indicatorKey = ''
  private priceLines: IPriceLine[] = []
  private markersApi: ISeriesMarkersPluginApi<Time> | null = null
  private markers: MarkerSpec[] = []
  private drawings: Drawing[] = []
  private selected: string | null = null
  private hover: string | null = null
  private drag: DragState | null = null
  private draft: Draft | null = null
  private tool: ToolId = 'cross'
  private magnet = false
  private locked = false
  private hidden = false
  private replayIndex: number | null = null
  private replayPicking = false
  private lastCrosshairIndex: number | null = null
  private dayStats: { start: number; end: number; open: number; prevHigh: number | null; prevLow: number | null }[] = []
  private countdownTimer: ReturnType<typeof setInterval>
  private analysisTimer: ReturnType<typeof setTimeout> | null = null
  private ro: ResizeObserver
  private measureCtx = document.createElement('canvas').getContext('2d')
  private destroyed = false
  private watermarkText: { symbol: string; demo: boolean } = { symbol: '', demo: false }

  private el: HTMLElement
  private cb: ControllerCallbacks

  constructor(el: HTMLElement, settings: ChartSettings, cb: ControllerCallbacks) {
    this.el = el
    this.cb = cb
    this.settings = settings
    this.chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: settings.background },
        textColor: '#b2b5be',
        fontSize: 12,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        attributionLogo: false,
        panes: { separatorColor: '#2a2e39', separatorHoverColor: 'rgba(41,98,255,0.3)', enableResize: true },
      },
      grid: {
        vertLines: { color: settings.gridColor, visible: settings.gridVisible },
        horzLines: { color: settings.gridColor, visible: settings.gridVisible },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#9598a1', width: 1, style: LineStyle.LargeDashed, labelBackgroundColor: '#363a45' },
        horzLine: { color: '#9598a1', width: 1, style: LineStyle.LargeDashed, labelBackgroundColor: '#363a45' },
      },
      rightPriceScale: { borderColor: '#2a2e39', scaleMargins: { top: 0.1, bottom: 0.15 } },
      timeScale: {
        borderColor: '#2a2e39',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 8,
        barSpacing: 8,
        minBarSpacing: 0.5,
        tickMarkFormatter: (time: Time, type: number) => {
          const d = new Date((time as number) * 1000)
          const p = (n: number) => String(n).padStart(2, '0')
          if (type === 0) return String(d.getFullYear())
          if (type === 1) return d.toLocaleString('en-US', { month: 'short' })
          if (type === 2) return String(d.getDate())
          return `${p(d.getHours())}:${p(d.getMinutes())}`
        },
      },
      localization: {
        timeFormatter: (time: Time) => localTime(time as number, this.intraday),
        priceFormatter: (p: number) => fmtPrice(p, this.precision),
      },
    })

    this.overlay = new CanvasPrimitive(
      (ctx, size) => this.drawOverlay(ctx, size),
      'top',
      (ctx, size) => this.drawOverlayBackground(ctx, size),
    )
    this.drawLayer = new CanvasPrimitive((ctx, size) => this.drawDrawings(ctx, size), 'top')
    this.createMain()
    this.volume = this.chart.addSeries(HistogramSeries, {
      priceScaleId: 'vol',
      priceFormat: { type: 'volume' },
      lastValueVisible: false,
      priceLineVisible: false,
    })
    this.chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } })
    this.watermark = createTextWatermark(this.chart.panes()[0], { horzAlign: 'center', vertAlign: 'center', lines: [] })

    this.chart.subscribeCrosshairMove(this.handleCrosshair)
    this.chart.subscribeClick(this.handleClick)
    this.chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      if (r && r.from < 20 && this.replayIndex == null) this.cb.onNeedHistory()
      if (this.indicators.some((i) => i.inst.type === 'vprofile')) this.overlay.update()
    })

    el.addEventListener('pointerdown', this.onPointerDown, true)
    el.addEventListener('pointermove', this.onHoverMove)
    el.addEventListener('dblclick', this.onDblClick, true)
    el.addEventListener('contextmenu', this.onContextMenu)
    this.ro = new ResizeObserver(() => this.overlay.update())
    this.ro.observe(el)
    this.countdownTimer = setInterval(() => this.updateCountdown(), 1000)
  }

  // ------------------------------------------------------------------ series
  private createMain() {
    const s = this.settings
    if (this.main) {
      this.main.detachPrimitive(this.overlay)
      this.main.detachPrimitive(this.drawLayer)
      this.priceLines = []
      this.chart.removeSeries(this.main)
    }
    const common = { priceLineVisible: true, lastValueVisible: true, priceFormat: { type: 'price' as const, precision: this.precision, minMove: 10 ** -this.precision } }
    switch (this.chartType) {
      case 'bars':
        this.main = this.chart.addSeries(BarSeries, { ...common, upColor: s.upColor, downColor: s.downColor, thinBars: false }, 0)
        break
      case 'line':
        this.main = this.chart.addSeries(LineSeries, { ...common, color: '#2962ff', lineWidth: 2 }, 0)
        break
      case 'area':
        this.main = this.chart.addSeries(AreaSeries, { ...common, lineColor: '#2962ff', topColor: 'rgba(41,98,255,0.28)', bottomColor: 'rgba(41,98,255,0.02)', lineWidth: 2 }, 0)
        break
      case 'hollow':
        this.main = this.chart.addSeries(CandlestickSeries, {
          ...common, upColor: 'rgba(0,0,0,0)', downColor: s.downColor, borderVisible: true, borderUpColor: s.upColor, borderDownColor: s.downColor, wickUpColor: s.wickUp, wickDownColor: s.wickDown,
        }, 0)
        break
      default:
        this.main = this.chart.addSeries(CandlestickSeries, {
          ...common, upColor: s.upColor, downColor: s.downColor, borderVisible: false, wickUpColor: s.wickUp, wickDownColor: s.wickDown,
        }, 0)
    }
    this.main.attachPrimitive(this.overlay)
    this.main.attachPrimitive(this.drawLayer)
    this.markersApi = createSeriesMarkers(this.main, this.markerData())
    this.main.priceScale().applyOptions({
      mode: s.priceScaleMode === 'log' ? PriceScaleMode.Logarithmic : s.priceScaleMode === 'percent' ? PriceScaleMode.Percentage : PriceScaleMode.Normal,
    })
  }

  private mainData() {
    const bars = this.visibleBars()
    if (this.chartType === 'line' || this.chartType === 'area') return bars.map((b) => ({ time: t(b.time), value: b.close }))
    return bars.map((b) => ({ time: t(b.time), open: b.open, high: b.high, low: b.low, close: b.close }))
  }

  private volumePoint(b: Bar) {
    const up = b.close >= b.open
    return { time: t(b.time), value: b.volume, color: up ? hexAlpha(this.settings.upColor, 0.32) : hexAlpha(this.settings.downColor, 0.32) }
  }

  /** Bars currently shown (respects bar replay). */
  private visibleBars(): Bar[] {
    return this.replayIndex == null ? this.display : this.display.slice(0, this.replayIndex + 1)
  }

  private visibleRaw(): Bar[] {
    return this.replayIndex == null ? this.raw : this.raw.slice(0, this.replayIndex + 1)
  }

  setChartType(type: ChartType) {
    if (type === this.chartType) return
    this.chartType = type
    this.recomputeDisplay()
    this.createMain()
    this.main.setData(this.mainData())
    this.applyPriceLinesAgain()
    this.overlay.update()
  }

  setSettings(s: ChartSettings) {
    const prev = this.settings
    this.settings = s
    this.chart.applyOptions({
      layout: { background: { type: ColorType.Solid, color: s.background } },
      grid: { vertLines: { visible: s.gridVisible, color: s.gridColor }, horzLines: { visible: s.gridVisible, color: s.gridColor } },
    })
    if (prev.upColor !== s.upColor || prev.downColor !== s.downColor || prev.wickUp !== s.wickUp || prev.wickDown !== s.wickDown || prev.priceScaleMode !== s.priceScaleMode) {
      this.createMain()
      this.main.setData(this.mainData())
      this.applyPriceLinesAgain()
    }
    this.volume.applyOptions({ visible: s.showVolume })
    this.volume.setData(this.visibleBars().map((b) => this.volumePoint(b)))
    this.updateWatermark()
    this.overlay.update()
  }

  setMeta(symbol: string, tfLabel: string, tfSeconds: number, demo: boolean) {
    this.tfSeconds = tfSeconds
    this.intraday = tfSeconds < 86400
    this.chart.applyOptions({ timeScale: { timeVisible: this.intraday } })
    this.watermarkText = { symbol: `${symbol}, ${tfLabel}`, demo }
    this.updateWatermark()
  }

  private updateWatermark() {
    const lines = []
    if (this.settings.watermark && this.watermarkText.symbol) lines.push({ text: this.watermarkText.symbol, color: 'rgba(120,123,134,0.10)', fontSize: 48 })
    if (this.watermarkText.demo) lines.push({ text: 'DEMO DATA · not real prices', color: 'rgba(255,152,0,0.16)', fontSize: 22 })
    this.watermark.applyOptions({ lines })
  }

  private recomputeDisplay() {
    this.display = this.chartType === 'heikin' ? heikinAshi(this.raw) : this.raw
  }

  /** Replaces all bars (new symbol/timeframe). */
  setBars(bars: Bar[]) {
    this.raw = bars
    this.replayIndex = null
    const last = bars[bars.length - 1]
    const prec = last ? pricePrecision(last.close) : 2
    if (prec !== this.precision) {
      this.precision = prec
      this.main.applyOptions({ priceFormat: { type: 'price', precision: prec, minMove: 10 ** -prec } })
    }
    this.recomputeDisplay()
    this.main.setData(this.mainData())
    this.volume.setData(this.visibleBars().map((b) => this.volumePoint(b)))
    this.computeDayStats()
    this.rebuildIndicators(true)
    this.chart.timeScale().applyOptions({ rightOffset: 8 })
    this.resetView()
    this.emitLegend(null)
  }

  /** Adds older history in front, keeping the viewport where it was. */
  prependBars(older: Bar[]) {
    const first = this.raw[0]?.time ?? Infinity
    const add = older.filter((b) => b.time < first)
    if (!add.length) return 0
    const range = this.chart.timeScale().getVisibleLogicalRange()
    this.raw = [...add, ...this.raw]
    this.recomputeDisplay()
    this.main.setData(this.mainData())
    this.volume.setData(this.visibleBars().map((b) => this.volumePoint(b)))
    this.computeDayStats()
    this.rebuildIndicators(true)
    if (range) this.chart.timeScale().setVisibleLogicalRange({ from: (range.from + add.length) as Logical, to: (range.to + add.length) as Logical })
    return add.length
  }

  /** Applies a streaming update for the forming (or a new) bar. */
  pushBar(bar: Bar) {
    const last = this.raw[this.raw.length - 1]
    if (last && bar.time < last.time) return
    const isNew = !last || bar.time > last.time
    if (isNew) this.raw.push(bar)
    else this.raw[this.raw.length - 1] = bar
    if (this.replayIndex != null) return // replay shows a frozen past
    if (this.chartType === 'heikin') {
      this.display = heikinAshi(this.raw)
    } else {
      this.display = this.raw
    }
    const d = this.display[this.display.length - 1]
    if (this.chartType === 'line' || this.chartType === 'area') this.main.update({ time: t(d.time), value: d.close })
    else this.main.update({ time: t(d.time), open: d.open, high: d.high, low: d.low, close: d.close })
    this.volume.update(this.volumePoint(d))
    if (isNew) this.computeDayStats()
    this.updateIndicatorsTail(isNew)
    if (this.lastCrosshairIndex == null) this.emitLegend(null)
  }

  get bars(): Bar[] {
    return this.visibleRaw()
  }

  get lastPrice(): number | null {
    const b = this.visibleRaw()
    return b.length ? b[b.length - 1].close : null
  }

  // --------------------------------------------------------------- indicators
  setIndicators(list: IndicatorInstance[]) {
    const key = JSON.stringify(list)
    if (key === this.indicatorKey) return
    this.indicatorKey = key
    this.rebuildIndicators(false, list)
  }

  private rebuildIndicators(dataChanged: boolean, list?: IndicatorInstance[]) {
    const instances = list ?? this.indicators.map((r) => r.inst)
    // Remove old series (panes are removed automatically once empty).
    if (!dataChanged || list) {
      for (const r of this.indicators) r.series.forEach((s) => this.chart.removeSeries(s))
      this.indicators = []
      let pane = 1
      for (const inst of instances) {
        const def = getIndicatorDef(inst)
        if (!def) continue
        const rt: IndicatorRuntime = { inst, series: new Map(), out: {}, shapes: [] }
        const paneIndex = def.pane === 'separate' ? pane++ : 0
        for (const p of def.plots) {
          if (p.styleOnly) continue
          const st = inst.plots[p.key] ?? { color: p.color, lineWidth: p.lineWidth ?? 1, visible: true }
          const visible = inst.visible && st.visible
          const common = {
            visible,
            priceLineVisible: false,
            lastValueVisible: def.pane !== 'volume',
            crosshairMarkerVisible: false,
            priceScaleId: def.pane === 'volume' ? 'vol' : undefined,
            title: '',
          }
          let s: ISeriesApi<SeriesType>
          if (p.kind === 'histogram') {
            s = this.chart.addSeries(HistogramSeries, { ...common, color: st.color }, paneIndex)
          } else {
            s = this.chart.addSeries(LineSeries, {
              ...common,
              color: st.color,
              lineWidth: st.lineWidth as 1,
              lineType: p.kind === 'step' ? LineType.WithSteps : LineType.Simple,
              lineVisible: p.kind !== 'points',
              pointMarkersVisible: p.kind === 'points',
              pointMarkersRadius: p.kind === 'points' ? Math.max(1.5, st.lineWidth) : undefined,
            }, paneIndex)
          }
          rt.series.set(p.key, s)
        }
        const first = rt.series.values().next().value
        if (first && def.levels) {
          for (const lv of def.levels(inst.inputs)) {
            first.createPriceLine({ price: lv.value, color: lv.color, lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: '' })
          }
        }
        this.indicators.push(rt)
      }
      const panes = this.chart.panes()
      panes.forEach((p, i) => p.setStretchFactor(i === 0 ? 3.2 : 1))
    }
    for (const rt of this.indicators) this.computeIndicator(rt, true)
    this.overlay.update()
  }

  private computeIndicator(rt: IndicatorRuntime, full: boolean) {
    const def = getIndicatorDef(rt.inst)
    if (!def) return
    const bars = this.visibleRaw()
    if (def.calc) {
      try {
        rt.out = def.calc(bars, rt.inst.inputs)
      } catch (e) {
        console.warn(`Indicator ${rt.inst.type} failed`, e)
        rt.out = {}
      }
      if (full) for (const p of def.plots) if (!p.styleOnly) rt.series.get(p.key)?.setData(this.plotData(rt, p.key) as never)
    }
    if (def.analyze && rt.inst.visible) {
      rt.shapes = def.analyze(bars, rt.inst.inputs, rt.inst.plots)
    } else {
      rt.shapes = []
    }
  }

  private plotOffset(rt: IndicatorRuntime, key: string): number {
    const p = getIndicatorDef(rt.inst)?.plots.find((x) => x.key === key)
    return p?.offset ? p.offset(rt.inst.inputs) : 0
  }

  private timeAtIndex(i: number, bars: Bar[]): number | null {
    if (i < 0) return null
    if (i < bars.length) return bars[i].time
    return bars[bars.length - 1].time + (i - bars.length + 1) * this.tfSeconds
  }

  private plotPoint(rt: IndicatorRuntime, key: string, i: number, bars: Bar[], offset: number) {
    const def = getIndicatorDef(rt.inst)!
    const vals = rt.out[key]
    const time = this.timeAtIndex(i + offset, bars)
    if (time == null) return null
    const v = vals?.[i]
    if (v == null || !isFinite(v)) return { time: t(time) }
    const color = def.pointColor?.(key, v, i, rt.out, rt.inst.plots, bars)
    return color ? { time: t(time), value: v, color } : { time: t(time), value: v }
  }

  private plotData(rt: IndicatorRuntime, key: string) {
    const bars = this.visibleRaw()
    const vals = rt.out[key] ?? []
    const offset = this.plotOffset(rt, key)
    const out = []
    for (let i = 0; i < vals.length; i++) {
      const p = this.plotPoint(rt, key, i, bars, offset)
      if (p) out.push(p)
    }
    return out
  }

  private updateIndicatorsTail(isNew: boolean) {
    const bars = this.visibleRaw()
    for (const rt of this.indicators) {
      const def = getIndicatorDef(rt.inst)
      if (!def?.calc) continue
      try {
        rt.out = def.calc(bars, rt.inst.inputs)
      } catch {
        continue
      }
      for (const p of def.plots) {
        if (p.styleOnly) continue
        const s = rt.series.get(p.key)
        if (!s) continue
        const offset = this.plotOffset(rt, p.key)
        if (offset > 0 && isNew) {
          s.setData(this.plotData(rt, p.key) as never)
          continue
        }
        const i = bars.length - 1
        const pt = this.plotPoint(rt, p.key, i, bars, offset)
        if (!pt) continue
        try {
          s.update(pt as never)
        } catch {
          s.setData(this.plotData(rt, p.key) as never)
        }
      }
    }
    // Price-action overlays are heavier: refresh at most every 2 s.
    if (this.indicators.some((r) => getIndicatorDef(r.inst)?.analyze) && !this.analysisTimer) {
      this.analysisTimer = setTimeout(() => {
        this.analysisTimer = null
        if (this.destroyed) return
        const b = this.visibleRaw()
        for (const rt of this.indicators) {
          const def = getIndicatorDef(rt.inst)
          if (def?.analyze && rt.inst.visible) rt.shapes = def.analyze(b, rt.inst.inputs, rt.inst.plots)
        }
        this.overlay.update()
      }, isNew ? 50 : 2000)
    }
  }

  // ---------------------------------------------------------- coordinate math
  timeToLogical(time: number): number {
    const bars = this.visibleBars()
    const n = bars.length
    if (!n) return 0
    if (time >= bars[n - 1].time) return n - 1 + (time - bars[n - 1].time) / this.tfSeconds
    if (time <= bars[0].time) return (time - bars[0].time) / this.tfSeconds
    let lo = 0
    let hi = n - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (bars[mid].time <= time) lo = mid
      else hi = mid
    }
    return lo + (time - bars[lo].time) / (bars[hi].time - bars[lo].time)
  }

  logicalToTime(l: number): number {
    const bars = this.visibleBars()
    const n = bars.length
    if (!n) return 0
    if (l >= n - 1) return Math.round(bars[n - 1].time + (l - (n - 1)) * this.tfSeconds)
    if (l <= 0) return Math.round(bars[0].time + l * this.tfSeconds)
    const i = Math.floor(l)
    return Math.round(bars[i].time + (l - i) * (bars[i + 1].time - bars[i].time))
  }

  private spacing(): { x0: number; dx: number } | null {
    const ts = this.chart.timeScale()
    const x0 = ts.logicalToCoordinate(0 as Logical)
    const x1 = ts.logicalToCoordinate(1 as Logical)
    if (x0 == null || x1 == null) return null
    return { x0, dx: x1 - x0 }
  }

  timeToX(time: number): number {
    const s = this.spacing()
    return s ? s.x0 + this.timeToLogical(time) * s.dx : -1
  }

  xToLogical(x: number): number {
    const s = this.spacing()
    return s && s.dx ? (x - s.x0) / s.dx : 0
  }

  priceToY(p: number): number {
    return this.main.priceToCoordinate(p) ?? -9999
  }

  yToPrice(y: number): number {
    return this.main.coordinateToPrice(y) ?? 0
  }

  private conv(size: { width: number; height: number }): Conv {
    return {
      x: (time) => this.timeToX(time),
      y: (p) => this.priceToY(p),
      w: size.width,
      h: size.height,
      fmt: (p) => fmtPrice(p, this.precision),
      bars: (a, b) => Math.round(this.timeToLogical(b) - this.timeToLogical(a)),
    }
  }

  // ------------------------------------------------------------- overlays
  private computeDayStats() {
    this.dayStats = []
    if (!this.intraday) return
    let cur: { start: number; end: number; open: number; high: number; low: number } | null = null
    const days: { start: number; end: number; open: number; high: number; low: number }[] = []
    for (const b of this.raw) {
      const day = Math.floor(b.time / 86400) * 86400
      if (!cur || cur.start !== day) {
        cur = { start: day, end: day + 86400, open: b.open, high: b.high, low: b.low }
        days.push(cur)
      } else {
        cur.high = Math.max(cur.high, b.high)
        cur.low = Math.min(cur.low, b.low)
      }
    }
    this.dayStats = days.map((d, i) => ({ start: d.start, end: d.end, open: d.open, prevHigh: i ? days[i - 1].high : null, prevLow: i ? days[i - 1].low : null }))
  }

  private drawOverlayBackground(ctx: CanvasRenderingContext2D, size: { width: number; height: number }) {
    const c = this.conv(size)
    const s = this.settings
    if (s.sessionBreaks && this.intraday) {
      ctx.save()
      ctx.strokeStyle = 'rgba(41,98,255,0.35)'
      ctx.setLineDash([4, 4])
      ctx.lineWidth = 1
      for (const d of this.dayStats) {
        const x = Math.round(c.x(d.start)) + 0.5
        if (x < 0 || x > size.width) continue
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, size.height)
        ctx.stroke()
      }
      ctx.restore()
    }
    for (const rt of this.indicators) {
      if (!rt.inst.visible) continue
      const def = getIndicatorDef(rt.inst)
      if (def?.fills && def.pane === 'overlay') for (const f of def.fills) this.drawFill(ctx, rt, f.a, f.b, f.color)
      for (const sh of rt.shapes) if (sh.kind === 'box') this.drawBox(ctx, c, sh)
    }
  }

  private drawFill(ctx: CanvasRenderingContext2D, rt: IndicatorRuntime, a: string, b: string, color: string) {
    const va = rt.out[a]
    const vb = rt.out[b]
    if (!va || !vb) return
    if (!rt.inst.plots[a]?.visible || !rt.inst.plots[b]?.visible) return
    const oa = this.plotOffset(rt, a)
    const ob = this.plotOffset(rt, b)
    const range = this.chart.timeScale().getVisibleLogicalRange()
    const s = this.spacing()
    if (!range || !s) return
    const from = Math.max(0, Math.floor(range.from) - Math.max(oa, ob) - 2)
    const to = Math.min(va.length - 1, Math.ceil(range.to) + 2)
    // Ichimoku-style: colour by which line is on top.
    const up = rt.inst.plots[a]?.color ?? color
    const down = rt.inst.plots[b]?.color ?? color
    const ichimoku = rt.inst.type === 'ichimoku'
    for (let i = from; i < to; i++) {
      const a1 = va[i], a2 = va[i + 1], b1 = vb[i], b2 = vb[i + 1]
      if (a1 == null || a2 == null || b1 == null || b2 == null) continue
      const x1 = s.x0 + (i + oa) * s.dx
      const x2 = s.x0 + (i + 1 + oa) * s.dx
      ctx.fillStyle = ichimoku ? hexAlpha(a1 >= b1 ? up : down, 0.18) : color
      ctx.beginPath()
      ctx.moveTo(x1, this.priceToY(a1))
      ctx.lineTo(x2, this.priceToY(a2))
      ctx.lineTo(x2, this.priceToY(b2))
      ctx.lineTo(x1, this.priceToY(b1))
      ctx.closePath()
      ctx.fill()
    }
  }

  private drawBox(ctx: CanvasRenderingContext2D, c: Conv, sh: Extract<Shape, { kind: 'box' }>) {
    const x1 = c.x(sh.t1)
    const x2 = sh.t2 == null ? c.w : c.x(sh.t2)
    if (x2 < 0 || x1 > c.w) return
    const y1 = c.y(sh.p1)
    const y2 = c.y(sh.p2)
    ctx.fillStyle = sh.fill
    ctx.fillRect(x1, Math.min(y1, y2), x2 - x1, Math.abs(y2 - y1))
    if (sh.stroke) {
      ctx.strokeStyle = sh.stroke
      ctx.lineWidth = 1
      ctx.strokeRect(x1 + 0.5, Math.min(y1, y2) + 0.5, x2 - x1, Math.abs(y2 - y1))
    }
    if (sh.label && x2 - x1 > 40 && Math.abs(y2 - y1) > 10) {
      ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif'
      ctx.fillStyle = sh.labelColor ?? '#d1d4dc'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      ctx.fillText(sh.label, Math.min(x2, c.w - 4) - 4, (y1 + y2) / 2)
    }
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, size: { width: number; height: number }) {
    const c = this.conv(size)
    const s = this.settings
    if (this.intraday && (s.prevDayHighLow || s.dailyOpen)) {
      ctx.save()
      ctx.lineWidth = 1
      for (const d of this.dayStats) {
        const x1 = Math.max(0, c.x(d.start))
        const x2 = Math.min(size.width, c.x(Math.min(d.end, (this.raw[this.raw.length - 1]?.time ?? d.end) + this.tfSeconds)))
        if (x2 < 0 || x1 > size.width) continue
        const seg = (price: number, color: string, text: string, dashed: boolean) => {
          const y = Math.round(c.y(price)) + 0.5
          ctx.strokeStyle = color
          ctx.setLineDash(dashed ? [4, 3] : [])
          ctx.beginPath()
          ctx.moveTo(x1, y)
          ctx.lineTo(x2, y)
          ctx.stroke()
          ctx.fillStyle = color
          ctx.font = '10px sans-serif'
          ctx.textAlign = 'left'
          ctx.textBaseline = 'bottom'
          if (x2 - x1 > 50) ctx.fillText(text, x1 + 3, y - 2)
        }
        if (s.prevDayHighLow && d.prevHigh != null && d.prevLow != null) {
          seg(d.prevHigh, 'rgba(8,153,129,0.8)', 'PDH', false)
          seg(d.prevLow, 'rgba(242,54,69,0.8)', 'PDL', false)
        }
        if (s.dailyOpen) seg(d.open, 'rgba(255,152,0,0.85)', 'Daily open', true)
      }
      ctx.restore()
    }
    for (const rt of this.indicators) {
      if (!rt.inst.visible) continue
      for (const sh of rt.shapes) {
        if (sh.kind === 'line') this.drawShapeLine(ctx, c, sh)
        else if (sh.kind === 'label') this.drawShapeLabel(ctx, c, sh)
        else if (sh.kind === 'profile') this.drawProfile(ctx, c, sh)
      }
    }
  }

  private drawShapeLine(ctx: CanvasRenderingContext2D, c: Conv, sh: Extract<Shape, { kind: 'line' }>) {
    let x1 = c.x(sh.t1)
    let y1 = c.y(sh.p1)
    let x2 = sh.t2 == null ? c.w : c.x(sh.t2)
    let y2 = c.y(sh.p2)
    if (sh.extend && sh.t2 != null && x2 !== x1) {
      const slope = (y2 - y1) / (x2 - x1)
      const nx = c.w
      y2 = y1 + slope * (nx - x1)
      x2 = nx
    }
    if (Math.max(x1, x2) < 0 || Math.min(x1, x2) > c.w) return
    x1 = Math.max(-10, x1)
    if (sh.t2 != null || sh.extend) y1 = sh.t2 == null ? y1 : c.y(sh.p1) + ((y2 - c.y(sh.p1)) * (x1 - c.x(sh.t1))) / (x2 - c.x(sh.t1) || 1)
    ctx.save()
    ctx.strokeStyle = sh.color
    ctx.lineWidth = sh.width
    ctx.setLineDash(sh.dash ? [5, 4] : [])
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    if (sh.label) {
      ctx.font = '10px -apple-system, BlinkMacSystemFont, sans-serif'
      ctx.fillStyle = sh.color
      ctx.textBaseline = 'bottom'
      if (sh.t2 == null || sh.extend) {
        ctx.textAlign = 'right'
        ctx.fillText(sh.label, c.w - 6, y2 - 2)
      } else {
        ctx.textAlign = 'center'
        ctx.fillText(sh.label, (x1 + x2) / 2, Math.min(y1, y2) - 2)
      }
    }
    ctx.restore()
  }

  private drawShapeLabel(ctx: CanvasRenderingContext2D, c: Conv, sh: Extract<Shape, { kind: 'label' }>) {
    const x = c.x(sh.t)
    if (x < -20 || x > c.w + 20) return
    const y = c.y(sh.p) + (sh.pos === 'above' ? -8 : 8)
    ctx.font = 'bold 10px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.fillStyle = sh.color
    ctx.textAlign = 'center'
    ctx.textBaseline = sh.pos === 'above' ? 'bottom' : 'top'
    ctx.fillText(sh.text, x, y)
  }

  private drawProfile(ctx: CanvasRenderingContext2D, c: Conv, sh: Extract<Shape, { kind: 'profile' }>) {
    const range = this.chart.timeScale().getVisibleLogicalRange()
    const bars = this.visibleRaw()
    if (!range || !bars.length) return
    const from = Math.max(0, Math.floor(range.from))
    const to = Math.min(bars.length - 1, Math.ceil(range.to))
    if (to - from < 2) return
    let hi = -Infinity
    let lo = Infinity
    for (let i = from; i <= to; i++) {
      hi = Math.max(hi, bars[i].high)
      lo = Math.min(lo, bars[i].low)
    }
    const rows = Math.max(4, sh.rows)
    const step = (hi - lo) / rows || 1
    const up = new Array(rows).fill(0)
    const down = new Array(rows).fill(0)
    for (let i = from; i <= to; i++) {
      const b = bars[i]
      const r1 = Math.min(rows - 1, Math.floor((b.low - lo) / step))
      const r2 = Math.min(rows - 1, Math.floor((b.high - lo) / step))
      const share = b.volume / (r2 - r1 + 1)
      for (let r = r1; r <= r2; r++) (b.close >= b.open ? up : down)[r] += share
    }
    const tot = up.map((u, i) => u + down[i])
    const max = Math.max(...tot) || 1
    const poc = tot.indexOf(Math.max(...tot))
    // value area around POC
    const total = tot.reduce((a, b) => a + b, 0)
    let inVa = tot[poc]
    let a = poc
    let b = poc
    while (inVa < (total * sh.vaPct) / 100 && (a > 0 || b < rows - 1)) {
      const na = a > 0 ? tot[a - 1] : -1
      const nb = b < rows - 1 ? tot[b + 1] : -1
      if (nb >= na) inVa += tot[++b]
      else inVa += tot[--a]
    }
    const maxW = (c.w * sh.width) / 100
    for (let r = 0; r < rows; r++) {
      const y1 = c.y(lo + r * step)
      const y2 = c.y(lo + (r + 1) * step)
      const h = Math.max(1, Math.abs(y1 - y2) - 1)
      const top = Math.min(y1, y2)
      const wu = (up[r] / max) * maxW
      const wd = (down[r] / max) * maxW
      const alpha = r >= a && r <= b ? 1 : 0.5
      ctx.globalAlpha = alpha
      ctx.fillStyle = sh.upColor
      ctx.fillRect(c.w - wu - wd, top, wu, h)
      ctx.fillStyle = sh.downColor
      ctx.fillRect(c.w - wd, top, wd, h)
    }
    ctx.globalAlpha = 1
    const py = c.y(lo + (poc + 0.5) * step)
    ctx.strokeStyle = sh.pocColor
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(c.x(bars[from].time), py)
    ctx.lineTo(c.w, py)
    ctx.stroke()
  }

  private updateCountdown() {
    if (this.destroyed) return
    const bars = this.visibleRaw()
    const last = bars[bars.length - 1]
    if (!last || !this.settings.showCountdown || this.replayIndex != null || this.tfSeconds >= 604800) {
      this.overlay.setAxisViews([])
      return
    }
    const remain = last.time + this.tfSeconds - Date.now() / 1000
    if (remain <= 0 || remain > this.tfSeconds) {
      this.overlay.setAxisViews([])
      this.overlay.update()
      return
    }
    const r = Math.floor(remain)
    const h = Math.floor(r / 3600)
    const m = Math.floor((r % 3600) / 60)
    const s = r % 60
    const p = (n: number) => String(n).padStart(2, '0')
    const text = h ? `${p(h)}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`
    const up = last.close >= last.open
    const y = this.priceToY(last.close)
    this.overlay.setAxisViews([
      {
        coordinate: () => y + 19,
        text: () => text,
        textColor: () => '#ffffff',
        backColor: () => (up ? this.settings.upColor : this.settings.downColor),
        visible: () => y > -100,
        tickVisible: () => false,
      },
    ])
    this.overlay.update()
  }

  // ---------------------------------------------------------------- markers
  private markerData(): SeriesMarker<Time>[] {
    const times = new Set(this.visibleBars().map((b) => b.time))
    return this.markers
      .filter((m) => times.has(m.time))
      .sort((a, b) => a.time - b.time)
      .map((m) => ({ time: t(m.time), position: m.position, color: m.color, shape: m.shape, text: m.text }))
  }

  setMarkers(m: MarkerSpec[]) {
    this.markers = m
    this.markersApi?.setMarkers(this.markerData())
  }

  // --------------------------------------------------------------- price lines
  private lineSpecs: PriceLineSpec[] = []

  setPriceLines(specs: PriceLineSpec[]) {
    const key = JSON.stringify(specs)
    if (key === JSON.stringify(this.lineSpecs)) return
    this.lineSpecs = specs
    this.applyPriceLinesAgain()
  }

  private applyPriceLinesAgain() {
    for (const l of this.priceLines) {
      try {
        this.main.removePriceLine(l)
      } catch {
        /* series was recreated */
      }
    }
    this.priceLines = this.lineSpecs.map((s) =>
      this.main.createPriceLine({ price: s.price, color: s.color, title: s.title, lineWidth: 1, lineStyle: s.dashed ? LineStyle.Dashed : LineStyle.Solid, axisLabelVisible: true }),
    )
  }

  // ---------------------------------------------------------------- legend
  private handleCrosshair = (param: MouseEventParams<Time>) => {
    if (!param.point || param.time == null || param.logical == null) {
      this.lastCrosshairIndex = null
      this.emitLegend(null)
      this.cb.onCrosshair(null, null)
      return
    }
    const idx = Math.round(param.logical as number)
    this.lastCrosshairIndex = idx
    this.emitLegend(idx)
    const price = this.main.coordinateToPrice(param.point.y)
    if (param.sourceEvent) this.cb.onCrosshair(param.time as number, price)
  }

  private emitLegend(idx: number | null) {
    const bars = this.visibleBars()
    const i = idx == null ? bars.length - 1 : Math.max(0, Math.min(bars.length - 1, idx))
    const bar = bars[i] ?? null
    this.cb.onLegend({
      bar,
      prevClose: i > 0 ? bars[i - 1].close : null,
      hovering: idx != null,
      indicators: this.indicators.map((rt) => {
        const def = getIndicatorDef(rt.inst)
        return {
          id: rt.inst.id,
          values: (def?.plots ?? [])
            .filter((p) => !p.styleOnly && rt.inst.plots[p.key]?.visible !== false)
            .map((p) => {
              const off = this.plotOffset(rt, p.key)
              return { color: rt.inst.plots[p.key]?.color ?? p.color, value: rt.out[p.key]?.[i - off] ?? null }
            }),
        }
      }),
    })
  }

  /** Mirrors another chart's crosshair (synchronised layouts). */
  showCrosshairAt(time: number | null, price: number | null) {
    const bars = this.visibleBars()
    if (time == null || !bars.length) {
      this.chart.clearCrosshairPosition()
      return
    }
    let lo = 0
    let hi = bars.length - 1
    if (time < bars[0].time || time > bars[hi].time + this.tfSeconds) {
      this.chart.clearCrosshairPosition()
      return
    }
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (bars[mid].time <= time) lo = mid
      else hi = mid - 1
    }
    this.chart.setCrosshairPosition(price ?? bars[lo].close, t(bars[lo].time), this.main)
  }

  // --------------------------------------------------------------- view ops
  resetView() {
    this.chart.timeScale().resetTimeScale()
    this.chart.timeScale().applyOptions({ barSpacing: 8 })
    this.chart.priceScale('right').applyOptions({ autoScale: true })
    const n = this.visibleBars().length
    if (n) this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 150) as Logical, to: (n + 8) as Logical })
  }

  zoom(factor: number) {
    const ts = this.chart.timeScale()
    const r = ts.getVisibleLogicalRange()
    if (!r) return
    const center = r.to - 8
    const half = ((r.to - r.from) / 2) * factor
    ts.setVisibleLogicalRange({ from: (center - half * 2 + 8) as Logical, to: r.to as Logical })
  }

  scrollToRealtime() {
    this.chart.timeScale().scrollToRealTime()
  }

  takeScreenshot(): HTMLCanvasElement {
    return this.chart.takeScreenshot()
  }

  // ---------------------------------------------------------------- replay
  get replay(): number | null {
    return this.replayIndex
  }

  startReplayPick() {
    this.replayPicking = true
    this.el.style.cursor = 'crosshair'
  }

  setReplay(index: number | null) {
    this.replayPicking = false
    this.replayIndex = index == null ? null : Math.max(1, Math.min(this.raw.length - 1, index))
    this.recomputeDisplay()
    this.main.setData(this.mainData())
    this.volume.setData(this.visibleBars().map((b) => this.volumePoint(b)))
    this.rebuildIndicators(true)
    this.updateCountdown()
    this.emitLegend(null)
  }

  replayStep(n = 1): boolean {
    if (this.replayIndex == null) return false
    if (this.replayIndex >= this.raw.length - 1) return false
    this.replayIndex = Math.min(this.raw.length - 1, this.replayIndex + n)
    const d = this.display[this.replayIndex]
    if (this.chartType === 'line' || this.chartType === 'area') this.main.update({ time: t(d.time), value: d.close })
    else this.main.update({ time: t(d.time), open: d.open, high: d.high, low: d.low, close: d.close })
    this.volume.update(this.volumePoint(d))
    for (const rt of this.indicators) this.computeIndicator(rt, true)
    this.overlay.update()
    this.emitLegend(null)
    return this.replayIndex < this.raw.length - 1
  }

  private handleClick = (param: MouseEventParams<Time>) => {
    if (!this.replayPicking || param.logical == null) return
    this.replayPicking = false
    this.el.style.cursor = ''
    this.cb.onReplayPick(Math.round(param.logical as number))
  }

  // -------------------------------------------------------------- drawings
  setDrawings(list: Drawing[], selected: string | null) {
    if (this.drag) return // local copy wins during a drag
    this.drawings = list
    this.selected = selected
    this.drawLayer.update()
  }

  setDrawingState(s: { tool: ToolId; magnet: boolean; locked: boolean; hidden: boolean }) {
    if (s.tool !== this.tool && this.draft) this.cancelDraft()
    this.tool = s.tool
    this.magnet = s.magnet
    this.locked = s.locked
    this.hidden = s.hidden
    const drawing = s.tool !== 'cross' && s.tool !== 'cursor'
    this.chart.applyOptions({
      crosshair: { mode: s.tool === 'cursor' ? CrosshairMode.Hidden : CrosshairMode.Normal },
      handleScroll: !drawing,
      handleScale: true,
    })
    this.el.style.cursor = drawing ? 'crosshair' : s.tool === 'cursor' ? 'default' : ''
    this.drawLayer.update()
  }

  cancelDraft() {
    this.draft = null
    this.drawLayer.update()
  }

  private drawDrawings(ctx: CanvasRenderingContext2D, size: { width: number; height: number }) {
    const c = this.conv(size)
    if (!this.hidden) {
      for (const d of this.drawings) drawDrawing(ctx, d, c, d.id === this.selected, d.id === this.hover)
    }
    if (this.draft) drawDrawing(ctx, this.draft.d, c, true, false)
  }

  private localPoint(e: PointerEvent | MouseEvent): { x: number; y: number; inPane: boolean } {
    const r = this.el.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    const w = this.chart.timeScale().width()
    const h = this.chart.panes()[0]?.getHeight() ?? 0
    return { x, y, inPane: x >= 0 && x <= w && y >= 0 && y <= h }
  }

  /** Converts a pane point to an anchor, snapping time to bars and price to OHLC with magnet. */
  private anchorAt(x: number, y: number, snapPrice: boolean): Anchor {
    const logical = Math.round(this.xToLogical(x))
    const time = this.logicalToTime(logical)
    let price = this.yToPrice(y)
    if (snapPrice) {
      const bars = this.visibleBars()
      const b = bars[logical]
      if (b) {
        const cands = [b.open, b.high, b.low, b.close]
        let best = cands[0]
        for (const c of cands) if (Math.abs(this.priceToY(c) - y) < Math.abs(this.priceToY(best) - y)) best = c
        price = best
      }
    }
    return { time, price }
  }

  private hitAt(x: number, y: number): { d: Drawing; hit: Hit } | null {
    if (this.hidden) return null
    const size = { width: this.chart.timeScale().width(), height: this.chart.panes()[0]?.getHeight() ?? 0 }
    const c = this.conv(size)
    const order = [...this.drawings].reverse()
    if (this.selected) {
      const s = order.find((d) => d.id === this.selected)
      if (s) {
        const h = hitTest(s, c, { x, y }, this.measureCtx)
        if (h) return { d: s, hit: h }
      }
    }
    for (const d of order) {
      const h = hitTest(d, c, { x, y }, this.measureCtx)
      if (h) return { d, hit: h }
    }
    return null
  }

  private onHoverMove = (e: PointerEvent) => {
    if (this.drag || this.draft || e.buttons) return
    if (this.tool !== 'cross' && this.tool !== 'cursor') return
    const p = this.localPoint(e)
    const h = p.inPane ? this.hitAt(p.x, p.y) : null
    const id = h?.d.id ?? null
    if (id !== this.hover) {
      this.hover = id
      this.drawLayer.update()
    }
    this.el.style.cursor = h ? (h.hit.part === 'handle' ? 'pointer' : this.locked || h.d.locked ? 'default' : 'move') : this.replayPicking ? 'crosshair' : this.tool === 'cursor' ? 'default' : ''
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    const p = this.localPoint(e)
    if (!p.inPane || this.replayPicking) return
    const drawingTool = this.tool !== 'cross' && this.tool !== 'cursor'
    const magnet = this.magnet || e.ctrlKey || e.metaKey

    if (drawingTool) {
      e.stopPropagation()
      e.preventDefault()
      this.placePoint(this.tool as DrawingType, p.x, p.y, magnet)
      return
    }

    const h = this.hitAt(p.x, p.y)
    if (!h) {
      if (this.selected) this.cb.onSelect(null)
      return
    }
    this.cb.onSelect(h.d.id)
    this.selected = h.d.id
    this.drawLayer.update()
    if (this.locked || h.d.locked) return
    e.stopPropagation()
    e.preventDefault()
    this.drag = {
      id: h.d.id,
      hit: h.hit,
      startLogical: this.xToLogical(p.x),
      startPrice: this.yToPrice(p.y),
      original: h.d.points.map((q) => ({ ...q })),
      moved: false,
    }
    window.addEventListener('pointermove', this.onDragMove)
    window.addEventListener('pointerup', this.onDragEnd, { once: true })
  }

  private onDragMove = (e: PointerEvent) => {
    const drag = this.drag
    if (!drag) return
    const p = this.localPoint(e)
    const d = this.drawings.find((x) => x.id === drag.id)
    if (!d) return
    drag.moved = true
    let points: Anchor[]
    if (drag.hit.part === 'handle') {
      const a = this.anchorAt(p.x, p.y, this.magnet || e.ctrlKey || e.metaKey)
      points = moveHandle({ ...d, points: drag.original }, drag.hit.index, a, lineAtFactory({ ...d, points: drag.original }))
    } else {
      const dl = Math.round(this.xToLogical(p.x) - drag.startLogical)
      const dp = this.yToPrice(p.y) - drag.startPrice
      points = drag.original.map((q) => ({
        time: this.logicalToTime(Math.round(this.timeToLogical(q.time)) + dl),
        price: d.type === 'vline' ? q.price : q.price + dp,
      }))
    }
    this.drawings = this.drawings.map((x) => (x.id === drag.id ? { ...x, points } : x))
    this.drawLayer.update()
  }

  private onDragEnd = () => {
    window.removeEventListener('pointermove', this.onDragMove)
    const drag = this.drag
    this.drag = null
    if (!drag || !drag.moved) return
    const d = this.drawings.find((x) => x.id === drag.id)
    if (d) this.cb.onDrawingChange(d.id, d.points)
  }

  private placePoint(type: DrawingType, x: number, y: number, magnet: boolean) {
    const meta = DRAWING_TOOLS[type]
    const a = this.anchorAt(x, y, magnet)
    if (!this.draft) {
      const d: Drawing = { id: uid('drw_'), type, points: [a], style: defaultStyle(type) }
      if (type === 'long' || type === 'short') {
        const range = this.visiblePriceSpan()
        const dir = type === 'long' ? 1 : -1
        const end = this.logicalToTime(Math.round(this.timeToLogical(a.time)) + 25)
        d.points = [a, { time: end, price: a.price + dir * range * 0.12 }, { time: end, price: a.price - dir * range * 0.06 }]
      }
      if (meta.points === 1) {
        this.finish(d)
        return
      }
      if (meta.points === 0) {
        this.draft = { d, step: 1, downX: x, downY: y, dragging: true }
        window.addEventListener('pointermove', this.onBrushMove)
        window.addEventListener('pointerup', this.onBrushEnd, { once: true })
        return
      }
      d.points = [a, { ...a }]
      if (meta.points === 3) d.points.push({ ...a })
      this.draft = { d, step: 1, downX: x, downY: y, dragging: true }
      window.addEventListener('pointermove', this.onDraftMove)
      window.addEventListener('pointerup', this.onDraftUp)
      this.drawLayer.update()
      return
    }
    // Subsequent click of a click-click placement.
    const draft = this.draft
    if (meta.points === -1) {
      this.addMultiPoint(draft, x, y, magnet)
      return
    }
    this.updateDraftPoint(draft, x, y, magnet)
    draft.step++
    if (draft.step >= meta.points) this.finish(draft.d)
    this.drawLayer.update()
  }

  private updateDraftPoint(draft: Draft, x: number, y: number, magnet: boolean) {
    const a = this.anchorAt(x, y, magnet)
    const pts = [...draft.d.points]
    if (draft.d.type === 'channel' && draft.step === 2) {
      const off = a.price - lineAtFactory(draft.d)(a.time)
      pts[2] = { time: pts[0].time, price: pts[0].price + off }
    } else {
      pts[draft.step] = a
      if (draft.d.type === 'channel' && draft.step === 1) pts[2] = { ...pts[0] }
      if (draft.step === 1 && (draft.d.type === 'fibext' || draft.d.type === 'triangle' || draft.d.type === 'rotrect')) pts[2] = { ...a }
      if (draft.step === 1 && (draft.d.type === 'arc' || draft.d.type === 'curve' || draft.d.type === 'doublecurve')) {
        // Start the bend point on the chord's midpoint, so the shape begins straight.
        pts[2] = this.anchorAt((this.timeToX(pts[0].time) + x) / 2, (this.priceToY(pts[0].price) + y) / 2, false)
      }
    }
    draft.d = { ...draft.d, points: pts }
  }

  private onDraftMove = (e: PointerEvent) => {
    const draft = this.draft
    if (!draft) return
    const p = this.localPoint(e)
    this.updateDraftPoint(draft, p.x, p.y, this.magnet || e.ctrlKey || e.metaKey)
    this.drawLayer.update()
  }

  private onDraftUp = (e: PointerEvent) => {
    const draft = this.draft
    if (!draft || !draft.dragging) return
    draft.dragging = false
    const p = this.localPoint(e)
    const moved = Math.hypot(p.x - draft.downX, p.y - draft.downY) > 6
    if (moved && draft.step === 1 && DRAWING_TOOLS[draft.d.type].points === -1) {
      this.addMultiPoint(draft, p.x, p.y, this.magnet || e.ctrlKey || e.metaKey)
      return
    }
    if (moved && draft.step === 1) {
      // Drag-to-draw: the drag places the second point.
      this.updateDraftPoint(draft, p.x, p.y, this.magnet || e.ctrlKey || e.metaKey)
      draft.step = 2
      if (draft.step >= DRAWING_TOOLS[draft.d.type].points) this.finish(draft.d)
    }
  }

  /** Path / polyline: fixes the floating point and starts a new one. Clicking the first point closes a polyline. */
  private addMultiPoint(draft: Draft, x: number, y: number, magnet: boolean) {
    const first = draft.d.points[0]
    if (draft.d.type === 'polyline' && draft.step >= 2 && Math.hypot(this.timeToX(first.time) - x, this.priceToY(first.price) - y) <= 8) {
      const pts = draft.d.points.slice(0, draft.step)
      this.finish({ ...draft.d, points: [...pts, { ...first }] })
      return
    }
    this.updateDraftPoint(draft, x, y, magnet)
    const pts = draft.d.points.slice(0, draft.step + 1)
    draft.d = { ...draft.d, points: [...pts, { ...pts[pts.length - 1] }] }
    draft.step++
    this.drawLayer.update()
  }

  /** Ends a path / polyline draft (double-click or Enter). Returns false when there was none. */
  finishDraft(): boolean {
    const draft = this.draft
    if (!draft || DRAWING_TOOLS[draft.d.type].points !== -1) return false
    const out: Anchor[] = []
    for (const q of draft.d.points.slice(0, draft.step)) {
      const prev = out[out.length - 1]
      if (prev && Math.hypot(this.timeToX(prev.time) - this.timeToX(q.time), this.priceToY(prev.price) - this.priceToY(q.price)) < 4) continue
      out.push(q)
    }
    if (out.length >= 2) this.finish({ ...draft.d, points: out })
    else this.cancelDraft()
    return true
  }

  private onBrushMove = (e: PointerEvent) => {
    const draft = this.draft
    if (!draft) return
    const p = this.localPoint(e)
    const last = draft.d.points[draft.d.points.length - 1]
    const a = { time: this.logicalToTime(this.xToLogical(p.x)), price: this.yToPrice(p.y) }
    if (Math.abs(this.timeToX(last.time) - p.x) + Math.abs(this.priceToY(last.price) - p.y) < 3) return
    draft.d = { ...draft.d, points: [...draft.d.points, a] }
    this.drawLayer.update()
  }

  private onBrushEnd = () => {
    window.removeEventListener('pointermove', this.onBrushMove)
    const draft = this.draft
    if (draft && draft.d.points.length > 1) this.finish(draft.d)
    else this.cancelDraft()
  }

  private finish(d: Drawing) {
    window.removeEventListener('pointermove', this.onDraftMove)
    window.removeEventListener('pointerup', this.onDraftUp)
    this.draft = null
    this.drawings = [...this.drawings, d]
    this.selected = d.id
    this.cb.onDrawingCreate(d)
    this.cb.onToolDone()
    this.drawLayer.update()
    if (d.type === 'text') this.cb.onEditDrawing(d.id)
  }

  private visiblePriceSpan(): number {
    const h = this.chart.panes()[0]?.getHeight() ?? 400
    return Math.abs(this.yToPrice(0) - this.yToPrice(h)) || (this.lastPrice ?? 1) * 0.05
  }

  private onDblClick = (e: MouseEvent) => {
    if (this.finishDraft()) {
      e.stopPropagation()
      e.preventDefault()
      return
    }
    const p = this.localPoint(e)
    if (!p.inPane) return
    const h = this.hitAt(p.x, p.y)
    if (h) {
      e.stopPropagation()
      e.preventDefault()
      this.cb.onEditDrawing(h.d.id)
    }
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault()
    const p = this.localPoint(e)
    if (this.draft) {
      this.cancelDraft()
      return
    }
    const h = p.inPane ? this.hitAt(p.x, p.y) : null
    if (h) {
      this.selected = h.d.id
      this.cb.onSelect(h.d.id)
    }
    this.cb.onContextMenu({
      x: p.x,
      y: p.y,
      clientX: e.clientX,
      clientY: e.clientY,
      price: this.yToPrice(p.y),
      time: this.logicalToTime(Math.round(this.xToLogical(p.x))),
      drawingId: h?.d.id ?? null,
    })
  }

  handlesOf(id: string) {
    const d = this.drawings.find((x) => x.id === id)
    if (!d) return []
    return handles(d, this.conv({ width: this.chart.timeScale().width(), height: this.chart.panes()[0]?.getHeight() ?? 0 }))
  }

  destroy() {
    this.destroyed = true
    clearInterval(this.countdownTimer)
    if (this.analysisTimer) clearTimeout(this.analysisTimer)
    this.ro.disconnect()
    this.el.removeEventListener('pointerdown', this.onPointerDown, true)
    this.el.removeEventListener('pointermove', this.onHoverMove)
    this.el.removeEventListener('dblclick', this.onDblClick, true)
    this.el.removeEventListener('contextmenu', this.onContextMenu)
    window.removeEventListener('pointermove', this.onDragMove)
    window.removeEventListener('pointermove', this.onDraftMove)
    window.removeEventListener('pointermove', this.onBrushMove)
    window.removeEventListener('pointerup', this.onDraftUp)
    this.chart.remove()
  }
}
