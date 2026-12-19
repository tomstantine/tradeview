import { useEffect, useMemo, useRef, useState } from 'react'
import { AreaSeries, ColorType, createChart } from 'lightweight-charts'
import type { UTCTimestamp } from 'lightweight-charts'
import { Play, Eye, EyeOff } from 'lucide-react'
import { STRATEGIES, backtest, type BacktestResult, type StrategyId } from '../../trading/backtest'
import { controllers } from '../../chart/registry'
import { useApp } from '../../store/app'
import { useScripts } from '../../store/scripts'
import { fmtPrice } from '../../lib/format'
import { parseKey } from '../../lib/symbols'
import { TF_BY_ID } from '../../lib/timeframes'
import { isLiveKey } from '../../services/market'
import { Th, Td } from './BottomPanel'
import { Empty } from '../ui/Spinner'

const money = (v: number) => `${v < 0 ? '-' : ''}${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`
const cls = (v: number) => (v > 0 ? 'text-tv-up' : v < 0 ? 'text-tv-down' : '')

function EquityChart({ data }: { data: { time: number; value: number }[] }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const chart = createChart(ref.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: '#131722' }, textColor: '#787b86', attributionLogo: false, fontSize: 11 },
      grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(42,46,57,0.6)' } },
      rightPriceScale: { borderColor: '#2a2e39' },
      timeScale: { borderColor: '#2a2e39', timeVisible: true },
      handleScroll: false,
      handleScale: false,
    })
    const s = chart.addSeries(AreaSeries, { lineColor: '#2962ff', topColor: 'rgba(41,98,255,0.3)', bottomColor: 'rgba(41,98,255,0.02)', lineWidth: 2, priceLineVisible: false })
    s.setData(data.map((d) => ({ time: d.time as UTCTimestamp, value: d.value })))
    chart.timeScale().fitContent()
    return () => chart.remove()
  }, [data])
  return <div ref={ref} className="h-full w-full" />
}

export default function StrategyTester() {
  const slot = useApp((s) => s.slots[s.active])
  const active = useApp((s) => s.active)
  const script = useScripts((s) => s.code)
  const [id, setId] = useState<StrategyId>('ma_cross')
  const strat = STRATEGIES.find((s) => s.id === id)!
  const [params, setParams] = useState<Record<string, number | string>>({})
  const [opts, setOpts] = useState({ capital: 10000, sizePct: 100, commissionPct: 0.1, allowShort: false })
  const [result, setResult] = useState<BacktestResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'overview' | 'trades'>('overview')
  const [onChart, setOnChart] = useState(true)
  const [ranOn, setRanOn] = useState('')

  const values = useMemo(() => Object.fromEntries(strat.params.map((p) => [p.key, params[p.key] ?? p.default])), [strat, params])

  const run = () => {
    const ctrl = controllers.get(active)
    const bars = ctrl?.bars ?? []
    if (bars.length < 30) {
      setError('The active chart needs at least 30 bars. Wait for data to load.')
      return
    }
    try {
      const r = backtest(bars, id, values, opts, script)
      setResult(r)
      setError(null)
      setRanOn(`${parseKey(slot.key).symbol} · ${TF_BY_ID[slot.timeframe].label} · ${bars.length} bars${isLiveKey(slot.key) ? '' : ' · DEMO DATA'}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setResult(null)
    }
  }

  useEffect(() => {
    const ctrl = controllers.get(active)
    if (!ctrl) return
    if (!result || !onChart) {
      ctrl.setMarkers([])
      return
    }
    const markers = result.trades.flatMap((t) => [
      { time: t.entryTime, position: t.dir === 1 ? ('belowBar' as const) : ('aboveBar' as const), color: t.dir === 1 ? '#2962ff' : '#f23645', shape: t.dir === 1 ? ('arrowUp' as const) : ('arrowDown' as const), text: t.dir === 1 ? 'Long' : 'Short' },
      ...(t.open ? [] : [{ time: t.exitTime, position: t.dir === 1 ? ('aboveBar' as const) : ('belowBar' as const), color: '#ff9800', shape: 'circle' as const, text: `${t.pnl >= 0 ? '+' : ''}${t.pnlPct.toFixed(1)}%` }]),
    ])
    ctrl.setMarkers(markers)
    return () => ctrl.setMarkers([])
  }, [result, onChart, active])

  return (
    <div className="flex h-full">
      <div className="flex w-[260px] shrink-0 flex-col gap-2 overflow-y-auto border-r border-tv-border p-3 text-[12px]">
        <select className="tf-input" value={id} onChange={(e) => { setId(e.target.value as StrategyId); setParams({}) }} aria-label="Strategy">
          {STRATEGIES.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <div className="text-[11px] leading-snug text-tv-muted">{strat.describe}</div>
        {strat.params.map((p) => (
          <label key={p.key} className="flex items-center justify-between gap-2">
            {p.label}
            {p.options ? (
              <select className="tf-input w-[110px]" value={String(values[p.key])} onChange={(e) => setParams({ ...params, [p.key]: e.target.value })}>
                {p.options.map((o) => <option key={o}>{o}</option>)}
              </select>
            ) : (
              <input className="tf-input tabular w-[110px] text-right" type="number" step="any" value={values[p.key]} onChange={(e) => setParams({ ...params, [p.key]: Number(e.target.value) })} />
            )}
          </label>
        ))}
        <div className="my-1 h-px bg-tv-border" />
        <label className="flex items-center justify-between gap-2">Initial capital<input className="tf-input tabular w-[110px] text-right" type="number" value={opts.capital} onChange={(e) => setOpts({ ...opts, capital: Number(e.target.value) })} /></label>
        <label className="flex items-center justify-between gap-2">Order size % equity<input className="tf-input tabular w-[110px] text-right" type="number" value={opts.sizePct} onChange={(e) => setOpts({ ...opts, sizePct: Math.min(100, Number(e.target.value)) })} /></label>
        <label className="flex items-center justify-between gap-2">Commission %<input className="tf-input tabular w-[110px] text-right" type="number" step="0.01" value={opts.commissionPct} onChange={(e) => setOpts({ ...opts, commissionPct: Number(e.target.value) })} /></label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-tv-blue" checked={opts.allowShort} onChange={(e) => setOpts({ ...opts, allowShort: e.target.checked })} /> Allow short trades</label>
        <button onClick={run} className="mt-1 flex h-8 items-center justify-center gap-1.5 rounded bg-tv-blue font-semibold text-white hover:bg-tv-blue-hover">
          <Play size={14} /> Run on {parseKey(slot.key).symbol} {TF_BY_ID[slot.timeframe].label}
        </button>
        {error && <div className="rounded bg-tv-down/15 p-2 text-tv-down">{error}</div>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        {!result ? (
          <Empty title="Backtest a strategy on the active chart" text="Signals are taken at bar close and filled at the next bar's open, so results do not peek into the future." />
        ) : (
          <>
            <div className="flex items-center gap-1 border-b border-tv-border px-3 py-1.5 text-[12px]">
              {(['overview', 'trades'] as const).map((t) => (
                <button key={t} onClick={() => setTab(t)} className={`h-6 rounded px-2 ${tab === t ? 'bg-tv-active' : 'text-tv-muted hover:bg-tv-hover'}`}>
                  {t === 'overview' ? 'Overview' : `List of trades (${result.trades.length})`}
                </button>
              ))}
              <span className="ml-3 truncate text-tv-muted">{ranOn}</span>
              <button className="ml-auto flex items-center gap-1 rounded px-2 py-0.5 text-tv-muted hover:bg-tv-hover hover:text-tv-text" onClick={() => setOnChart(!onChart)}>
                {onChart ? <Eye size={13} /> : <EyeOff size={13} />} Trades on chart
              </button>
            </div>
            {tab === 'overview' ? (
              <div className="flex min-h-0 flex-1">
                <div className="grid w-[420px] shrink-0 grid-cols-2 content-start gap-x-6 gap-y-2 overflow-y-auto p-3 text-[12px]">
                  {[
                    ['Net profit', `${money(result.netProfit)} (${result.netPct.toFixed(2)}%)`, cls(result.netProfit)],
                    ['Buy & hold', `${result.buyHoldPct.toFixed(2)}%`, cls(result.buyHoldPct)],
                    ['Total trades', String(result.trades.length), ''],
                    ['Win rate', `${result.winRate.toFixed(1)}%`, ''],
                    ['Profit factor', isFinite(result.profitFactor) ? result.profitFactor.toFixed(2) : '∞', ''],
                    ['Max drawdown', `${money(result.maxDrawdown)} (${result.maxDrawdownPct.toFixed(2)}%)`, 'text-tv-down'],
                    ['Gross profit', money(result.grossProfit), 'text-tv-up'],
                    ['Gross loss', money(-result.grossLoss), 'text-tv-down'],
                    ['Avg trade', money(result.avgTrade), cls(result.avgTrade)],
                    ['Avg bars in trade', result.avgBars.toFixed(1), ''],
                    ['Largest win', money(result.largestWin), 'text-tv-up'],
                    ['Largest loss', money(result.largestLoss), 'text-tv-down'],
                    ['Sharpe (per period)', result.sharpe.toFixed(2), ''],
                  ].map(([l, v, c]) => (
                    <div key={l}>
                      <div className="text-[11px] text-tv-muted">{l}</div>
                      <div className={`tabular text-[14px] font-medium ${c}`}>{v}</div>
                    </div>
                  ))}
                </div>
                <div className="min-w-0 flex-1 border-l border-tv-border">
                  <EquityChart data={result.equity} />
                </div>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto">
                {result.trades.length === 0 ? (
                  <Empty title="No trades" text="The strategy produced no signals on this data." />
                ) : (
                  <table className="w-full border-collapse text-[13px]">
                    <thead>
                      <tr><Th>#</Th><Th>Type</Th><Th>Entry time</Th><Th right>Entry</Th><Th>Exit time</Th><Th right>Exit</Th><Th right>Qty</Th><Th right>P&L</Th><Th right>P&L %</Th><Th right>Bars</Th></tr>
                    </thead>
                    <tbody>
                      {result.trades.map((t, i) => (
                        <tr key={i} className="border-t border-tv-border hover:bg-tv-hover">
                          <Td>{i + 1}</Td>
                          <Td className={t.dir === 1 ? 'text-tv-up' : 'text-tv-down'}>{t.dir === 1 ? 'Long' : 'Short'}{t.open ? ' (open)' : ''}</Td>
                          <Td className="text-tv-muted">{new Date(t.entryTime * 1000).toLocaleString()}</Td>
                          <Td right>{fmtPrice(t.entryPrice)}</Td>
                          <Td className="text-tv-muted">{new Date(t.exitTime * 1000).toLocaleString()}</Td>
                          <Td right>{fmtPrice(t.exitPrice)}</Td>
                          <Td right>{t.qty.toPrecision(5)}</Td>
                          <Td right className={cls(t.pnl)}>{money(t.pnl)}</Td>
                          <Td right className={cls(t.pnl)}>{t.pnlPct.toFixed(2)}%</Td>
                          <Td right>{t.bars}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
