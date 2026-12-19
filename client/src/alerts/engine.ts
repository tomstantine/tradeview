import { useEffect } from 'react'
import type { AlertCondition, AlertRule, Bar, SymbolKey, TimeframeId } from '../types'
import { useAlerts } from '../store/alerts'
import { loadBars, subscribeBars } from '../services/market'
import { publishPrice } from '../services/prices'
import { crossAt, ema, macd, rsi, sma } from '../indicators/calc'
import { fmtPrice } from '../lib/format'
import { parseKey } from '../lib/symbols'
import { TF_BY_ID } from '../lib/timeframes'
import { toast } from '../store/toast'

export const CONDITION_LABEL: Record<AlertCondition, string> = {
  crossing: 'Price crossing',
  crossing_up: 'Price crossing up',
  crossing_down: 'Price crossing down',
  greater: 'Price greater than',
  less: 'Price less than',
  rsi_overbought: 'RSI crosses above (overbought)',
  rsi_oversold: 'RSI crosses below (oversold)',
  macd_cross_up: 'MACD crosses above signal',
  macd_cross_down: 'MACD crosses below signal',
  price_cross_sma: 'Price crossing SMA',
  price_cross_ema: 'Price crossing EMA',
}

export function isPriceCondition(c: AlertCondition) {
  return c === 'crossing' || c === 'crossing_up' || c === 'crossing_down' || c === 'greater' || c === 'less'
}

export function describeAlert(r: AlertRule): string {
  const sym = parseKey(r.key).symbol
  const tf = TF_BY_ID[r.timeframe]?.label ?? r.timeframe
  switch (r.condition) {
    case 'rsi_overbought':
    case 'rsi_oversold':
      return `${sym} ${tf}: RSI(${r.length ?? 14}) ${r.condition === 'rsi_overbought' ? '>' : '<'} ${r.value}`
    case 'macd_cross_up':
    case 'macd_cross_down':
      return `${sym} ${tf}: ${CONDITION_LABEL[r.condition]}`
    case 'price_cross_sma':
    case 'price_cross_ema':
      return `${sym} ${tf}: Price crossing ${r.condition === 'price_cross_sma' ? 'SMA' : 'EMA'}(${r.value})`
    default:
      return `${sym}: ${CONDITION_LABEL[r.condition]} ${fmtPrice(r.value)}`
  }
}

let audioCtx: AudioContext | null = null
function beep() {
  try {
    audioCtx ??= new AudioContext()
    const o = audioCtx.createOscillator()
    const g = audioCtx.createGain()
    o.frequency.value = 880
    g.gain.setValueAtTime(0.08, audioCtx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.35)
    o.connect(g).connect(audioCtx.destination)
    o.start()
    o.stop(audioCtx.currentTime + 0.35)
  } catch {
    /* audio unavailable */
  }
}

export function notify(title: string, body: string) {
  toast(`${title}\n${body}`, 'alert', undefined, 8000)
  beep()
  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body })
    } catch {
      /* some browsers only allow notifications from a service worker */
    }
  }
}

interface RuleState {
  prevPrice?: number
  prevFlag?: boolean
  lastBarFired?: number
}

const ruleState = new Map<string, RuleState>()

/** Evaluates one rule against the latest bars. Returns a message when it fires. */
function evaluate(rule: AlertRule, bars: Bar[], price: number): string | null {
  const st = ruleState.get(rule.id) ?? {}
  ruleState.set(rule.id, st)
  const last = bars[bars.length - 1]
  const barTime = last?.time ?? 0
  const prev = st.prevPrice
  st.prevPrice = price
  const firedThisBar = st.lastBarFired === barTime
  const fire = (msg: string) => {
    if (!rule.once && firedThisBar) return null
    st.lastBarFired = barTime
    return msg
  }
  switch (rule.condition) {
    case 'crossing':
      if (prev != null && ((prev < rule.value && price >= rule.value) || (prev > rule.value && price <= rule.value))) return fire(`Price crossed ${fmtPrice(rule.value)}`)
      return null
    case 'crossing_up':
      if (prev != null && prev < rule.value && price >= rule.value) return fire(`Price crossed up ${fmtPrice(rule.value)}`)
      return null
    case 'crossing_down':
      if (prev != null && prev > rule.value && price <= rule.value) return fire(`Price crossed down ${fmtPrice(rule.value)}`)
      return null
    case 'greater': {
      const flag = price > rule.value
      const was = st.prevFlag
      st.prevFlag = flag
      return flag && was === false ? fire(`Price above ${fmtPrice(rule.value)}`) : flag && was === undefined ? fire(`Price is above ${fmtPrice(rule.value)}`) : null
    }
    case 'less': {
      const flag = price < rule.value
      const was = st.prevFlag
      st.prevFlag = flag
      return flag && was === false ? fire(`Price below ${fmtPrice(rule.value)}`) : flag && was === undefined ? fire(`Price is below ${fmtPrice(rule.value)}`) : null
    }
    case 'rsi_overbought':
    case 'rsi_oversold': {
      const r = rsi(bars.map((b) => b.close), rule.length ?? 14)
      const v = r[r.length - 1]
      if (v == null) return null
      const flag = rule.condition === 'rsi_overbought' ? v > rule.value : v < rule.value
      const was = st.prevFlag
      st.prevFlag = flag
      if (flag && was === false) return fire(`RSI ${v.toFixed(1)} ${rule.condition === 'rsi_overbought' ? 'above' : 'below'} ${rule.value}`)
      return null
    }
    case 'macd_cross_up':
    case 'macd_cross_down': {
      const m = macd(bars.map((b) => b.close), 12, 26, 9)
      const c = crossAt(m.macd, m.signal, bars.length - 1)
      if ((rule.condition === 'macd_cross_up' && c === 1) || (rule.condition === 'macd_cross_down' && c === -1)) return fire(CONDITION_LABEL[rule.condition])
      return null
    }
    case 'price_cross_sma':
    case 'price_cross_ema': {
      const closes = bars.map((b) => b.close)
      const ma = rule.condition === 'price_cross_sma' ? sma(closes, rule.value) : ema(closes, rule.value)
      const v = ma[ma.length - 1]
      if (v == null) return null
      const flag = price > v
      const was = st.prevFlag
      st.prevFlag = flag
      if (was !== undefined && flag !== was) return fire(`Price crossed ${flag ? 'above' : 'below'} ${rule.condition === 'price_cross_sma' ? 'SMA' : 'EMA'}(${rule.value}) at ${fmtPrice(v)}`)
      return null
    }
  }
}

/** Keeps one bar stream per symbol/timeframe that active alerts need, and fires alerts. */
export function useAlertEngine() {
  const rules = useAlerts((s) => s.rules)
  const groupsKey = [...new Set(rules.filter((r) => r.active).map((r) => `${r.key}|${r.timeframe}`))].sort().join(',')

  useEffect(() => {
    if (!groupsKey) return
    const stops: (() => void)[] = []
    let cancelled = false
    for (const g of groupsKey.split(',')) {
      const [key, tf] = g.split('|') as [SymbolKey, TimeframeId]
      let bars: Bar[] = []
      const check = (price: number) => {
        const active = useAlerts.getState().rules.filter((r) => r.active && r.key === key && r.timeframe === tf)
        for (const r of active) {
          const msg = evaluate(r, bars, price)
          if (msg) {
            const text = r.message ? `${r.message}\n${msg}` : msg
            useAlerts.getState().trigger(r, price, text)
            notify(`Alert: ${parseKey(key).symbol}`, text)
          }
        }
      }
      loadBars(key, tf, 300)
        .then((b) => {
          if (cancelled) return
          bars = b
          const unsub = subscribeBars(key, tf, (bar) => {
            const last = bars[bars.length - 1]
            if (last && bar.time === last.time) bars[bars.length - 1] = bar
            else if (!last || bar.time > last.time) bars.push(bar)
            publishPrice(key, bar.close)
            check(bar.close)
          })
          stops.push(unsub)
        })
        .catch(() => {
          /* the chart shows data errors; alerts retry when rules change */
        })
    }
    return () => {
      cancelled = true
      stops.forEach((s) => s())
    }
  }, [groupsKey])
}
