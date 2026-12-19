/** Number of decimals to show for a given price magnitude. */
export function pricePrecision(price: number): number {
  const p = Math.abs(price)
  if (!isFinite(p) || p === 0) return 2
  if (p >= 1000) return 2
  if (p >= 10) return 3
  if (p >= 1) return 4
  if (p >= 0.01) return 5
  if (p >= 0.0001) return 6
  return 8
}

export function fmtPrice(v: number | null | undefined, precision?: number): string {
  if (v == null || !isFinite(v)) return '—'
  const d = precision ?? pricePrecision(v)
  return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
}

export function fmtPct(v: number | null | undefined, sign = true): string {
  if (v == null || !isFinite(v)) return '—'
  return `${sign && v > 0 ? '+' : ''}${v.toFixed(2)}%`
}

export function fmtChange(v: number, precision?: number): string {
  if (!isFinite(v)) return '—'
  return `${v > 0 ? '+' : ''}${fmtPrice(v, precision ?? pricePrecision(v))}`
}

export function fmtVolume(v: number | null | undefined): string {
  if (v == null || !isFinite(v)) return '—'
  const a = Math.abs(v)
  if (a >= 1e12) return (v / 1e12).toFixed(2) + 'T'
  if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B'
  if (a >= 1e6) return (v / 1e6).toFixed(2) + 'M'
  if (a >= 1e3) return (v / 1e3).toFixed(2) + 'K'
  return v.toFixed(a < 10 ? 2 : 0)
}

const pad = (n: number) => String(n).padStart(2, '0')

export function fmtDateTime(sec: number, withTime = true): string {
  const d = new Date(sec * 1000)
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  return withTime ? `${date} ${pad(d.getHours())}:${pad(d.getMinutes())}` : date
}

export function fmtTime(ms: number): string {
  const d = new Date(ms)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function fmtDuration(sec: number): string {
  const s = Math.abs(Math.round(sec))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d) return `${d}d ${h}h`
  if (h) return `${h}h ${m}m`
  return `${m}m`
}
