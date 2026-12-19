import type { Bar, ExchangeId, SymbolInfo, Ticker } from '../../types'
import { makeKey, splitPair } from '../../lib/symbols'
import { backendAvailable } from '../api'
import { StreamClient } from './streams'
import type { KlineUpdate, MarketProvider } from './types'

interface Endpoints {
  rest: string
  ws: string
}

const ENDPOINTS: Record<'binance' | 'binanceus', Endpoints> = {
  binance: { rest: 'https://api.binance.com', ws: 'wss://stream.binance.com:9443/stream' },
  binanceus: { rest: 'https://api.binance.us', ws: 'wss://stream.binance.us:9443/stream' },
}

type RawKline = [number, string, string, string, string, string, ...unknown[]]

interface Raw24h {
  symbol: string
  lastPrice: string
  openPrice: string
  highPrice: string
  lowPrice: string
  priceChange: string
  priceChangePercent: string
  volume: string
  quoteVolume: string
  closeTime: number
}

interface RawMini {
  s: string
  c: string
  o: string
  h: string
  l: string
  v: string
  q: string
  E: number
}

interface RawKlineEvent {
  k: { t: number; o: string; h: string; l: string; c: string; v: string; x: boolean }
}

const STABLE_QUOTES = new Set(['USDT', 'USDC', 'FDUSD', 'TUSD', 'BUSD', 'USD', 'DAI'])

/**
 * Binance spot market data. Uses the Tickframe backend as a caching proxy and
 * stream relay when it is running; otherwise talks to Binance directly from the browser.
 */
export class BinanceProvider implements MarketProvider {
  readonly live = true
  readonly intervals = ['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M']
  private stream: StreamClient | null = null
  private streamInit: Promise<StreamClient> | null = null
  private symbolsCache: Promise<SymbolInfo[]> | null = null
  private exchange: 'binance' | 'binanceus'

  readonly id: ExchangeId
  readonly label: string

  constructor(id: ExchangeId, label: string) {
    this.id = id
    this.label = label
    this.exchange = id as 'binance' | 'binanceus'
  }

  private async rest<T>(path: string): Promise<T> {
    const viaBackend = await backendAvailable()
    const url = viaBackend ? `/api/market/${this.exchange}${path}` : `${ENDPOINTS[this.exchange].rest}${path}`
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) })
    if (!r.ok) {
      let detail = ''
      try {
        detail = ((await r.json()) as { msg?: string; error?: string }).msg ?? ''
      } catch {
        /* ignore */
      }
      throw new Error(`${this.label} ${r.status}${detail ? `: ${detail}` : ''}`)
    }
    return (await r.json()) as T
  }

  private getStream(): Promise<StreamClient> {
    if (!this.streamInit) {
      this.streamInit = backendAvailable().then((viaBackend) => {
        const url = viaBackend
          ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${this.exchange}`
          : ENDPOINTS[this.exchange].ws
        this.stream = new StreamClient(url)
        return this.stream
      })
    }
    return this.streamInit
  }

  async ping(): Promise<void> {
    await this.rest('/api/v3/ping')
  }

  listSymbols(): Promise<SymbolInfo[]> {
    if (!this.symbolsCache) {
      this.symbolsCache = this.rest<Raw24h[]>('/api/v3/ticker/24hr')
        .then((rows) =>
          rows
            .filter((r) => Number(r.quoteVolume) > 0)
            .sort((a, b) => quoteUsd(b) - quoteUsd(a))
            .map((r) => {
              const { base, quote } = splitPair(r.symbol)
              return {
                symbol: r.symbol,
                exchange: this.id,
                base,
                quote,
                description: quote ? `${base} / ${quote}` : r.symbol,
                assetClass: 'crypto' as const,
              }
            }),
        )
        .catch((e) => {
          this.symbolsCache = null
          throw e
        })
    }
    return this.symbolsCache
  }

  async fetchBars(symbol: string, interval: string, limit: number, endTime?: number): Promise<Bar[]> {
    const q = new URLSearchParams({ symbol, interval, limit: String(Math.min(1000, limit)) })
    if (endTime) q.set('endTime', String(endTime))
    const rows = await this.rest<RawKline[]>(`/api/v3/klines?${q}`)
    return rows.map((k) => ({
      time: Math.floor(k[0] / 1000),
      open: +k[1],
      high: +k[2],
      low: +k[3],
      close: +k[4],
      volume: +k[5],
    }))
  }

  async fetchTickers(): Promise<Ticker[]> {
    const rows = await this.rest<Raw24h[]>('/api/v3/ticker/24hr')
    return rows.map((r) => ({
      key: makeKey(this.id, r.symbol),
      last: +r.lastPrice,
      open: +r.openPrice,
      high: +r.highPrice,
      low: +r.lowPrice,
      change: +r.priceChange,
      changePct: +r.priceChangePercent,
      volume: +r.volume,
      quoteVolume: +r.quoteVolume,
      updated: r.closeTime,
    }))
  }

  subscribeKline(symbol: string, interval: string, cb: (u: KlineUpdate) => void): () => void {
    let unsub: (() => void) | null = null
    let cancelled = false
    void this.getStream().then((s) => {
      if (cancelled) return
      unsub = s.subscribe(`${symbol.toLowerCase()}@kline_${interval}`, (d) => {
        const k = (d as RawKlineEvent).k
        cb({
          bar: { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v },
          closed: k.x,
        })
      })
    })
    return () => {
      cancelled = true
      unsub?.()
    }
  }

  subscribeTickers(cb: (t: Ticker[]) => void): () => void {
    let unsub: (() => void) | null = null
    let cancelled = false
    void this.getStream().then((s) => {
      if (cancelled) return
      unsub = s.subscribe('!miniTicker@arr', (d) => {
        cb(
          (d as RawMini[]).map((m) => {
            const last = +m.c
            const open = +m.o
            return {
              key: makeKey(this.id, m.s),
              last,
              open,
              high: +m.h,
              low: +m.l,
              change: last - open,
              changePct: open ? ((last - open) / open) * 100 : 0,
              volume: +m.v,
              quoteVolume: +m.q,
              updated: m.E,
            }
          }),
        )
      })
    })
    return () => {
      cancelled = true
      unsub?.()
    }
  }
}

function quoteUsd(r: Raw24h): number {
  const { quote } = splitPair(r.symbol)
  return STABLE_QUOTES.has(quote) ? Number(r.quoteVolume) : Number(r.quoteVolume) * 0.0001
}
