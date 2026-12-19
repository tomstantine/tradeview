import type { TimeframeId } from '../types'

export interface TimeframeDef {
  id: TimeframeId
  label: string
  /** Bar duration in seconds (approximate for 1M). */
  seconds: number
  /** Interval the exchange natively supports; aggregated client-side when `factor` > 1. */
  source: string
  factor: number
  group: 'minutes' | 'hours' | 'days'
}

export const TIMEFRAMES: TimeframeDef[] = [
  { id: '1m', label: '1m', seconds: 60, source: '1m', factor: 1, group: 'minutes' },
  { id: '3m', label: '3m', seconds: 180, source: '3m', factor: 1, group: 'minutes' },
  { id: '5m', label: '5m', seconds: 300, source: '5m', factor: 1, group: 'minutes' },
  { id: '15m', label: '15m', seconds: 900, source: '15m', factor: 1, group: 'minutes' },
  { id: '30m', label: '30m', seconds: 1800, source: '30m', factor: 1, group: 'minutes' },
  // Binance has no 45m interval: built from three 15m bars.
  { id: '45m', label: '45m', seconds: 2700, source: '15m', factor: 3, group: 'minutes' },
  { id: '1h', label: '1H', seconds: 3600, source: '1h', factor: 1, group: 'hours' },
  { id: '2h', label: '2H', seconds: 7200, source: '2h', factor: 1, group: 'hours' },
  { id: '4h', label: '4H', seconds: 14400, source: '4h', factor: 1, group: 'hours' },
  { id: '1d', label: '1D', seconds: 86400, source: '1d', factor: 1, group: 'days' },
  { id: '1w', label: '1W', seconds: 604800, source: '1w', factor: 1, group: 'days' },
  { id: '1M', label: '1M', seconds: 2592000, source: '1M', factor: 1, group: 'days' },
]

export const TF_BY_ID = Object.fromEntries(TIMEFRAMES.map((t) => [t.id, t])) as Record<TimeframeId, TimeframeDef>

export const FAVORITE_TFS: TimeframeId[] = ['1m', '5m', '15m', '1h', '4h', '1d']

export function isIntraday(tf: TimeframeId): boolean {
  return TF_BY_ID[tf].seconds < 86400
}

/** Parses quick-typed intervals like "5", "15", "1h", "4H", "D", "W". */
export function parseTimeframe(input: string): TimeframeId | null {
  const s = input.trim()
  if (!s) return null
  const direct = TIMEFRAMES.find((t) => t.label.toLowerCase() === s.toLowerCase() || t.id === s)
  if (direct) return direct.id
  if (/^\d+$/.test(s)) {
    const n = Number(s)
    const byMin = TIMEFRAMES.find((t) => t.seconds === n * 60)
    return byMin ? byMin.id : null
  }
  const u = s.toUpperCase()
  if (u === 'D') return '1d'
  if (u === 'W') return '1w'
  if (u === 'M') return '1M'
  return null
}
