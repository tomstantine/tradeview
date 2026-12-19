import type { AssetClass, Bar, SymbolInfo, Ticker } from '../../types'
import { makeKey } from '../../lib/symbols'
import type { KlineUpdate, MarketProvider } from './types'

/**
 * DEMO DATA provider. Prices are synthetic: a deterministic multi-scale noise
 * function of time, so every timeframe of a symbol agrees with every other and
 * the "live" bar keeps moving. Nothing here is real market data, and the UI
 * labels it DEMO DATA everywhere it appears.
 */

interface DemoSymbol {
  symbol: string
  base: string
  quote: string
  description: string
  assetClass: AssetClass
  /** Reference level the synthetic series oscillates around. */
  level: number
  /** Daily volatility (fraction). */
  vol: number
  /** Typical volume per minute. */
  volume: number
}

const DEMO_SYMBOLS: DemoSymbol[] = [
  { symbol: 'BTCUSDT', base: 'BTC', quote: 'USDT', description: 'Bitcoin / Tether (demo)', assetClass: 'crypto', level: 90000, vol: 0.03, volume: 40 },
  { symbol: 'ETHUSDT', base: 'ETH', quote: 'USDT', description: 'Ethereum / Tether (demo)', assetClass: 'crypto', level: 3200, vol: 0.035, volume: 600 },
  { symbol: 'SOLUSDT', base: 'SOL', quote: 'USDT', description: 'Solana / Tether (demo)', assetClass: 'crypto', level: 180, vol: 0.05, volume: 9000 },
  { symbol: 'BNBUSDT', base: 'BNB', quote: 'USDT', description: 'BNB / Tether (demo)', assetClass: 'crypto', level: 650, vol: 0.03, volume: 1500 },
  { symbol: 'XRPUSDT', base: 'XRP', quote: 'USDT', description: 'XRP / Tether (demo)', assetClass: 'crypto', level: 2.1, vol: 0.05, volume: 900000 },
  { symbol: 'DOGEUSDT', base: 'DOGE', quote: 'USDT', description: 'Dogecoin / Tether (demo)', assetClass: 'crypto', level: 0.32, vol: 0.06, volume: 4000000 },
  { symbol: 'ADAUSDT', base: 'ADA', quote: 'USDT', description: 'Cardano / Tether (demo)', assetClass: 'crypto', level: 0.85, vol: 0.05, volume: 1200000 },
  { symbol: 'AAPL', base: 'AAPL', quote: 'USD', description: 'Apple-like equity (demo)', assetClass: 'stock', level: 220, vol: 0.015, volume: 90000 },
  { symbol: 'MSFT', base: 'MSFT', quote: 'USD', description: 'Software equity (demo)', assetClass: 'stock', level: 430, vol: 0.014, volume: 40000 },
  { symbol: 'NVDA', base: 'NVDA', quote: 'USD', description: 'Semiconductor equity (demo)', assetClass: 'stock', level: 140, vol: 0.03, volume: 300000 },
  { symbol: 'TSLA', base: 'TSLA', quote: 'USD', description: 'EV maker equity (demo)', assetClass: 'stock', level: 300, vol: 0.035, volume: 200000 },
  { symbol: 'EURUSD', base: 'EUR', quote: 'USD', description: 'Euro / US Dollar (demo)', assetClass: 'forex', level: 1.08, vol: 0.005, volume: 5000 },
  { symbol: 'GBPUSD', base: 'GBP', quote: 'USD', description: 'British Pound / US Dollar (demo)', assetClass: 'forex', level: 1.27, vol: 0.006, volume: 4000 },
  { symbol: 'USDJPY', base: 'USD', quote: 'JPY', description: 'US Dollar / Japanese Yen (demo)', assetClass: 'forex', level: 150, vol: 0.006, volume: 4500 },
  { symbol: 'XAUUSD', base: 'XAU', quote: 'USD', description: 'Gold spot (demo)', assetClass: 'commodity', level: 2600, vol: 0.01, volume: 800 },
  { symbol: 'USOIL', base: 'WTI', quote: 'USD', description: 'Crude oil (demo)', assetClass: 'commodity', level: 72, vol: 0.02, volume: 3000 },
  { symbol: 'SPX', base: 'SPX', quote: 'USD', description: 'Large-cap index (demo)', assetClass: 'index', level: 5800, vol: 0.01, volume: 0 },
  { symbol: 'NDX', base: 'NDX', quote: 'USD', description: 'Tech index (demo)', assetClass: 'index', level: 20500, vol: 0.013, volume: 0 },
]

const BY_SYMBOL = new Map(DEMO_SYMBOLS.map((s) => [s.symbol, s]))

function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** Deterministic pseudo-random in [-1, 1] for an integer lattice point. */
function lattice(seed: number, i: number): number {
  let x = (Math.imul(i | 0, 374761393) + Math.imul(seed, 668265263)) | 0
  x = Math.imul(x ^ (x >>> 13), 1274126177)
  x ^= x >>> 16
  return ((x >>> 0) / 4294967295) * 2 - 1
}

function valueNoise(seed: number, x: number): number {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  return lattice(seed, i) * (1 - u) + lattice(seed, i + 1) * u
}

const SCALES = Array.from({ length: 14 }, (_, k) => 120 * 3 ** k) // 2 minutes .. ~50 years

function priceAt(s: DemoSymbol, seed: number, t: number): number {
  let x = 0
  for (let k = 0; k < SCALES.length; k++) {
    const T = SCALES[k]
    x += valueNoise(seed + k * 7919, t / T) * Math.sqrt(T / 86400) * s.vol * 0.55
  }
  // Clamp the multi-year drift so levels stay plausible.
  return s.level * Math.exp(Math.max(-1.2, Math.min(1.2, x)))
}

function volumeAt(s: DemoSymbol, seed: number, t0: number, seconds: number, range: number, price: number): number {
  if (!s.volume) return 0
  const n = (valueNoise(seed + 31, t0 / 3600) + 1.2) * (1 + 40 * (range / price))
  return s.volume * (seconds / 60) * n * (0.6 + 0.4 * Math.abs(lattice(seed + 99, Math.floor(t0 / seconds))))
}

function makeBar(s: DemoSymbol, seed: number, t0: number, seconds: number, upTo?: number): Bar {
  const end = upTo !== undefined ? Math.min(upTo, t0 + seconds) : t0 + seconds
  const samples = 24
  const open = priceAt(s, seed, t0)
  let high = open
  let low = open
  let close = open
  for (let i = 1; i <= samples; i++) {
    const t = t0 + ((end - t0) * i) / samples
    const p = priceAt(s, seed, t)
    high = Math.max(high, p)
    low = Math.min(low, p)
    close = p
  }
  return { time: t0, open, high, low, close, volume: volumeAt(s, seed, t0, Math.max(1, end - t0), high - low, open) }
}

const INTERVAL_SECONDS: Record<string, number> = {
  '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400,
  '1d': 86400, '1w': 604800, '1M': 2592000,
}

function bucketStart(t: number, interval: string): number {
  if (interval === '1M') {
    const d = new Date(t * 1000)
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000
  }
  if (interval === '1w') {
    // Weeks start Monday 00:00 UTC (epoch was a Thursday).
    return Math.floor((t - 345600) / 604800) * 604800 + 345600
  }
  const sec = INTERVAL_SECONDS[interval]
  return Math.floor(t / sec) * sec
}

function nextBucket(t: number, interval: string): number {
  if (interval === '1M') {
    const d = new Date(t * 1000)
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000
  }
  return t + INTERVAL_SECONDS[interval]
}

function prevBucket(t: number, interval: string): number {
  if (interval === '1M') {
    const d = new Date(t * 1000)
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1) / 1000
  }
  return t - INTERVAL_SECONDS[interval]
}

export class DemoProvider implements MarketProvider {
  readonly id = 'demo' as const
  readonly label = 'Demo'
  readonly live = false
  readonly intervals = Object.keys(INTERVAL_SECONDS)

  async ping(): Promise<void> {}

  async listSymbols(): Promise<SymbolInfo[]> {
    return DEMO_SYMBOLS.map((s) => ({
      symbol: s.symbol,
      exchange: 'demo',
      base: s.base,
      quote: s.quote,
      description: s.description,
      assetClass: s.assetClass,
    }))
  }

  private get(symbol: string): DemoSymbol {
    const s = BY_SYMBOL.get(symbol)
    if (!s) throw new Error(`Unknown demo symbol ${symbol}`)
    return s
  }

  async fetchBars(symbol: string, interval: string, limit: number, endTime?: number): Promise<Bar[]> {
    const s = this.get(symbol)
    const seed = hashSeed(symbol)
    const now = Date.now() / 1000
    const end = Math.min(now, endTime ? endTime / 1000 : now)
    let t = bucketStart(end, interval)
    const out: Bar[] = []
    for (let i = 0; i < limit; i++) {
      const isCurrent = t + (INTERVAL_SECONDS[interval] ?? 0) > now
      out.push(makeBar(s, seed, t, nextBucket(t, interval) - t, isCurrent ? now : undefined))
      t = prevBucket(t, interval)
    }
    return out.reverse()
  }

  private ticker(s: DemoSymbol): Ticker {
    const seed = hashSeed(s.symbol)
    const now = Date.now() / 1000
    const last = priceAt(s, seed, now)
    const open = priceAt(s, seed, now - 86400)
    let high = Math.max(last, open)
    let low = Math.min(last, open)
    for (let i = 1; i < 96; i++) {
      const p = priceAt(s, seed, now - i * 900)
      high = Math.max(high, p)
      low = Math.min(low, p)
    }
    const volume = s.volume * 1440 * (1 + valueNoise(seed + 5, now / 86400) * 0.3)
    return {
      key: makeKey('demo', s.symbol),
      last,
      open,
      high,
      low,
      change: last - open,
      changePct: ((last - open) / open) * 100,
      volume,
      quoteVolume: volume * last,
      updated: Date.now(),
    }
  }

  async fetchTickers(): Promise<Ticker[]> {
    return DEMO_SYMBOLS.map((s) => this.ticker(s))
  }

  subscribeKline(symbol: string, interval: string, cb: (u: KlineUpdate) => void): () => void {
    const s = this.get(symbol)
    const seed = hashSeed(symbol)
    let current = bucketStart(Date.now() / 1000, interval)
    const tick = () => {
      const now = Date.now() / 1000
      const b = bucketStart(now, interval)
      if (b !== current) {
        cb({ bar: makeBar(s, seed, current, nextBucket(current, interval) - current), closed: true })
        current = b
      }
      cb({ bar: makeBar(s, seed, current, nextBucket(current, interval) - current, now), closed: false })
    }
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }

  subscribeTickers(cb: (t: Ticker[]) => void): () => void {
    const id = setInterval(() => cb(DEMO_SYMBOLS.map((s) => this.ticker(s))), 1500)
    return () => clearInterval(id)
  }
}
