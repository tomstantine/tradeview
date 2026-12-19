import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Minus, Plus, RotateCcw, ChevronsRight } from 'lucide-react'
import { ChartController } from '../../chart/ChartController'
import type { ContextInfo, LegendData, PriceLineSpec } from '../../chart/ChartController'
import { controllers, controllerChanged, crosshairBus } from '../../chart/registry'
import { Emitter } from '../../lib/emitter'
import { LAYOUT_COUNT, useApp } from '../../store/app'
import { useUi } from '../../store/ui'
import { useAlerts } from '../../store/alerts'
import { useTrading } from '../../store/trading'
import { isLiveKey, loadBars, probeExchange, subscribeBars, useExchangeStatus } from '../../services/market'
import { publishPrice } from '../../services/prices'
import { TF_BY_ID } from '../../lib/timeframes'
import { makeKey, parseKey } from '../../lib/symbols'
import { Spinner } from '../ui/Spinner'
import { Legend } from './Legend'
import { ChartContextMenu } from './ChartContextMenu'
import { ReplayBar } from './ReplayBar'
import { isPriceCondition } from '../../alerts/engine'
import { fmtPrice } from '../../lib/format'
import { toast } from '../../store/toast'

interface Status {
  loading: boolean
  error?: string
}

export function ChartPane({ index }: { index: number }) {
  const slot = useApp((s) => s.slots[index])
  const isActive = useApp((s) => s.active === index)
  const multi = useApp((s) => LAYOUT_COUNT[s.layout] > 1)
  const settings = useApp((s) => s.settings)
  const tool = useApp((s) => s.tool)
  const magnet = useApp((s) => s.magnet)
  const locked = useApp((s) => s.drawingsLocked)
  const hidden = useApp((s) => s.drawingsHidden)
  const drawings = useApp((s) => s.drawings[slot.key])
  const selected = useApp((s) => s.selectedDrawing)
  const alertRules = useAlerts((s) => s.rules)
  const orders = useTrading((s) => s.orders)
  const positions = useTrading((s) => s.positions)
  const replay = useUi((s) => (s.replay?.slot === index ? s.replay : null))

  const elRef = useRef<HTMLDivElement>(null)
  const ctrlRef = useRef<ChartController | null>(null)
  const [ctrl, setCtrl] = useState<ChartController | null>(null)
  const keyRef = useRef(slot.key)
  useEffect(() => {
    keyRef.current = slot.key
  }, [slot.key])
  const historyRef = useRef({ loading: false, exhausted: false })
  const legendBus = useMemo(() => new Emitter<LegendData>(), [])
  const [status, setStatus] = useState<Status>({ loading: true })
  const [menu, setMenu] = useState<ContextInfo | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const live = isLiveKey(slot.key)
  const exchangeStatus = useExchangeStatus((s) => s[parseKey(slot.key).exchange])

  const loadMore = useCallback(() => {
    const ctrl = ctrlRef.current
    const h = historyRef.current
    if (!ctrl || h.loading || h.exhausted || !ctrl.bars.length) return
    h.loading = true
    const key = keyRef.current
    const tf = useApp.getState().slots[index].timeframe
    loadBars(key, tf, 1000, ctrl.bars[0].time)
      .then((older) => {
        if (key !== keyRef.current) return
        if (!older.length || ctrl.prependBars(older) === 0) h.exhausted = true
      })
      .catch(() => {
        h.exhausted = true
      })
      .finally(() => {
        h.loading = false
      })
  }, [index])

  // Create the chart once.
  useEffect(() => {
    const el = elRef.current
    if (!el) return
    const ctrl = new ChartController(el, useApp.getState().settings, {
      onLegend: (d) => legendBus.emit(d),
      onCrosshair: (time, price) => {
        if (useApp.getState().sync.crosshair) crosshairBus.emit({ from: index, time, price })
      },
      onNeedHistory: loadMore,
      onDrawingCreate: (d) => {
        const s = useApp.getState()
        s.addDrawing(keyRef.current, d)
        s.selectDrawing(d.id)
      },
      onDrawingChange: (id, points) => useApp.getState().updateDrawing(keyRef.current, id, { points }),
      onSelect: (id) => useApp.getState().selectDrawing(id),
      onEditDrawing: (id) => useUi.getState().open({ kind: 'drawingSettings', id, key: keyRef.current }),
      onToolDone: () => {
        const s = useApp.getState()
        if (!s.keepDrawing) s.setTool('cross')
      },
      onContextMenu: (info) => setMenu(info),
      onReplayPick: (i) => {
        ctrl.setReplay(i)
        useUi.getState().setReplay({ slot: index, phase: 'active', playing: false, speed: 1 })
      },
    })
    ctrlRef.current = ctrl
    setCtrl(ctrl)
    controllers.set(index, ctrl)
    controllerChanged.emit(index)
    const off = crosshairBus.on((e) => {
      if (e.from !== index) ctrl.showCrosshairAt(e.time, e.price)
    })
    return () => {
      off()
      controllers.delete(index)
      controllerChanged.emit(index)
      ctrl.destroy()
      ctrlRef.current = null
      setCtrl(null)
    }
  }, [index, legendBus, loadMore])

  // Load history + stream whenever the symbol or timeframe changes.
  useEffect(() => {
    if (!ctrl) return
    let cancelled = false
    let unsub: (() => void) | null = null
    const { exchange, symbol } = parseKey(slot.key)
    const tf = TF_BY_ID[slot.timeframe]
    historyRef.current = { loading: false, exhausted: false }
    setStatus({ loading: true })
    ctrl.setMeta(symbol, tf.label, tf.seconds, !isLiveKey(slot.key))
    if (useUi.getState().replay?.slot === index) useUi.getState().setReplay(null)
    ;(exchange === 'demo' ? Promise.resolve(true) : probeExchange(exchange))
      .then((ok) => {
        if (!ok) throw new Error(useExchangeStatus.getState()[exchange].message ?? 'Exchange unreachable')
        return loadBars(slot.key, slot.timeframe, 1000)
      })
      .then((bars) => {
        if (cancelled) return
        if (!bars.length) throw new Error('No data for this symbol and timeframe')
        ctrl.setBars(bars)
        publishPrice(slot.key, bars[bars.length - 1].close)
        setStatus({ loading: false })
        unsub = subscribeBars(slot.key, slot.timeframe, (bar) => {
          ctrl.pushBar(bar)
          publishPrice(slot.key, bar.close)
        })
      })
      .catch((e: unknown) => {
        if (cancelled) return
        setStatus({ loading: false, error: e instanceof Error ? e.message : String(e) })
      })
    return () => {
      cancelled = true
      unsub?.()
    }
  }, [ctrl, slot.key, slot.timeframe, index, reloadTick])

  useEffect(() => ctrl?.setChartType(slot.chartType), [ctrl, slot.chartType])
  useEffect(() => ctrl?.setIndicators(slot.indicators), [ctrl, slot.indicators])
  useEffect(() => ctrl?.setSettings(settings), [ctrl, settings])
  useEffect(() => ctrl?.setDrawings(drawings ?? [], selected), [ctrl, drawings, selected])
  useEffect(() => ctrl?.setDrawingState({ tool, magnet, locked, hidden }), [ctrl, tool, magnet, locked, hidden])

  useEffect(() => {
    const lines: PriceLineSpec[] = []
    for (const r of alertRules) {
      if (r.key === slot.key && r.active && isPriceCondition(r.condition)) lines.push({ price: r.value, color: '#ff9800', title: '⏰ Alert', dashed: true })
    }
    for (const o of orders) {
      if (o.key === slot.key && o.status === 'open' && o.price != null) {
        lines.push({ price: o.price, color: o.side === 'buy' ? '#2962ff' : '#f23645', title: `${o.side.toUpperCase()} ${o.type.toUpperCase()} ${o.qty}`, dashed: true })
      }
    }
    const pos = positions.find((p) => p.key === slot.key)
    if (pos) {
      lines.push({ price: pos.avgPrice, color: pos.qty > 0 ? '#089981' : '#f23645', title: `${pos.qty > 0 ? 'LONG' : 'SHORT'} ${Math.abs(pos.qty)}` })
      if (pos.takeProfit) lines.push({ price: pos.takeProfit, color: '#089981', title: 'TP', dashed: true })
      if (pos.stopLoss) lines.push({ price: pos.stopLoss, color: '#f23645', title: 'SL', dashed: true })
    }
    ctrl?.setPriceLines(lines)
  }, [ctrl, alertRules, orders, positions, slot.key])

  const switchToDemo = () => {
    const { symbol } = parseKey(slot.key)
    const demoKey = makeKey('demo', ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT'].includes(symbol) ? symbol : 'BTCUSDT')
    useApp.getState().setSymbol(demoKey, index)
    toast('Switched this chart to DEMO DATA. Prices are synthetic, not real market data.', 'info')
  }

  return (
    <div
      className={`relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-tv-bg ${multi ? (isActive ? 'outline outline-1 -outline-offset-1 outline-tv-blue' : '') : ''}`}
      onMouseDownCapture={() => !isActive && useApp.getState().setActive(index)}
    >
      <div ref={elRef} className="relative min-h-0 flex-1" />
      <Legend index={index} slot={slot} bus={legendBus} live={live} exchangeOk={exchangeStatus.state !== 'error'} />

      {status.loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Spinner />
        </div>
      )}
      {status.error && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-tv-bg/85">
          <div className="max-w-[420px] rounded-md border border-tv-border bg-tv-panel p-5 text-center">
            <AlertTriangle className="mx-auto mb-2 text-tv-orange" size={28} />
            <div className="mb-1 text-[15px] font-semibold">Market data unavailable</div>
            <div className="mb-4 break-words text-[12px] text-tv-muted">
              {parseKey(slot.key).symbol}: {status.error}
              {live && <><br />Binance blocks some regions (try Binance.US) and some networks block its API.</>}
            </div>
            <div className="flex justify-center gap-2">
              <button className="h-8 rounded border border-tv-border px-3 hover:bg-tv-hover" onClick={() => setReloadTick((n) => n + 1)}>
                Retry
              </button>
              {live && (
                <button className="h-8 rounded bg-tv-blue px-3 font-medium text-white hover:bg-tv-blue-hover" onClick={switchToDemo}>
                  Use demo data
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Navigation controls, shown on hover like a trading terminal */}
      <div className="group absolute bottom-8 left-1/2 z-[5] flex h-10 w-64 -translate-x-1/2 items-center justify-center">
        <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          {[
            { icon: <Minus size={14} />, tip: 'Zoom out', run: () => ctrl?.zoom(1.25) },
            { icon: <Plus size={14} />, tip: 'Zoom in', run: () => ctrl?.zoom(0.8) },
            { icon: <ChevronsRight size={14} />, tip: 'Scroll to the most recent bar', run: () => ctrl?.scrollToRealtime() },
            { icon: <RotateCcw size={14} />, tip: 'Reset chart view (Alt+R)', run: () => ctrl?.resetView() },
          ].map((b) => (
            <button key={b.tip} data-tip={b.tip} onClick={b.run} className="flex h-7 w-7 items-center justify-center rounded bg-tv-panel/90 text-tv-text shadow ring-1 ring-tv-border hover:bg-tv-hover">
              {b.icon}
            </button>
          ))}
        </div>
      </div>

      <div className="absolute bottom-[30px] right-[70px] z-[5] flex gap-0.5 text-[11px]">
        {(['percent', 'log'] as const).map((m) => (
          <button
            key={m}
            data-tip={m === 'log' ? 'Logarithmic scale' : 'Percentage scale'}
            className={`rounded px-1.5 py-0.5 ${settings.priceScaleMode === m ? 'text-[#5b8cff]' : 'text-tv-muted hover:text-tv-text'}`}
            onClick={() => useApp.getState().setSettings({ priceScaleMode: settings.priceScaleMode === m ? 'normal' : m })}
          >
            {m === 'log' ? 'log' : '%'}
          </button>
        ))}
      </div>

      {replay && ctrl && <ReplayBar ctrl={ctrl} index={index} />}
      {menu && ctrl && <ChartContextMenu info={menu} ctrl={ctrl} index={index} onClose={() => setMenu(null)} priceText={fmtPrice(menu.price)} />}
    </div>
  )
}
