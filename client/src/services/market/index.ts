import { create } from 'zustand'
import type { Bar, ExchangeId, SymbolInfo, SymbolKey, Ticker, TimeframeId } from '../../types'
import { TF_BY_ID } from '../../lib/timeframes'
import { parseKey } from '../../lib/symbols'
import { BinanceProvider } from './binance'
import { DemoProvider } from './demo'
import type { MarketProvider } from './types'

export const PROVIDERS: Record<ExchangeId, MarketProvider> = {
  binance: new BinanceProvider('binance', 'Binance'),
  binanceus: new BinanceProvider('binanceus', 'Binance.US'),
  demo: new DemoProvider(),
}

export function providerFor(key: SymbolKey): MarketProvider {
  return PROVIDERS[parseKey(key).exchange] ?? PROVIDERS.demo
}

export function isLiveKey(key: SymbolKey): boolean {
  return providerFor(key).live
}

// ---------------------------------------------------------------------------
// Connection status per exchange (drives the LIVE / DEMO badges).

export type ExchangeStatus = { state: 'unknown' | 'checking' | 'ok' | 'error'; message?: string }

export const useExchangeStatus = create<Record<ExchangeId, ExchangeStatus>>(() => ({
  binance: { state: 'unknown' },
  binanceus: { state: 'unknown' },
  demo: { state: 'ok' },
}))

function setStatus(ex: ExchangeId, s: ExchangeStatus) {
  useExchangeStatus.setState({ [ex]: s } as Partial<Record<ExchangeId, ExchangeStatus>>)
}

const probes = new Map<ExchangeId, Promise<boolean>>()

/** Checks once whether an exchange is reachable from this browser. */
export function probeExchange(ex: ExchangeId): Promise<boolean> {
  let p = probes.get(ex)
  if (!p) {
    setStatus(ex, { state: 'checking' })
    p = PROVIDERS[ex]
      .ping()
      .then(() => {
        setStatus(ex, { state: 'ok' })
        return true
      })
      .catch((e: unknown) => {
        setStatus(ex, { state: 'error', message: e instanceof Error ? e.message : String(e) })
        probes.delete(ex)
        return false
      })
    probes.set(ex, p)
  }
  return p
}

// ---------------------------------------------------------------------------
// Bars: history loading with caching and client-side aggregation (e.g. 45m).

const barCache = new Map<string, { at: number; bars: Bar[] }>()
const CACHE_TTL = 60_000
const inflight = new Map<string, Promise<Bar[]>>()

function aggregate(src: Bar[], seconds: number): Bar[] {
  const out: Bar[] = []
  for (const b of src) {
    const t = Math.floor(b.time / seconds) * seconds
    const last = out[out.length - 1]
    if (last && last.time === t) {
      last.high = Math.max(last.high, b.high)
      last.low = Math.min(last.low, b.low)
      last.close = b.close
      last.volume += b.volume
    } else {
      out.push({ ...b, time: t })
    }
  }
  return out
}

/**
 * Loads up to `limit` bars for a symbol/timeframe, ending before `before` (UNIX s) when given.
 * Results for the latest window are cached briefly to avoid duplicate requests when several
 * charts or alerts ask for the same series.
 */
export async function loadBars(key: SymbolKey, tf: TimeframeId, limit = 1000, before?: number): Promise<Bar[]> {
  const { symbol } = parseKey(key)
  const p = providerFor(key)
  const def = TF_BY_ID[tf]
  const cacheKey = `${key}|${tf}|${limit}|${before ?? 'latest'}`
  const hit = barCache.get(cacheKey)
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.bars.map((b) => ({ ...b }))
  const running = inflight.get(cacheKey)
  if (running) return (await running).map((b) => ({ ...b }))

  const job = (async () => {
    const endTime = before ? before * 1000 - 1 : undefined
    let bars: Bar[]
    if (def.factor > 1) {
      const src = await p.fetchBars(symbol, def.source, Math.min(1000, limit * def.factor), endTime)
      bars = aggregate(src, def.seconds)
      // Drop a leading partial bucket.
      if (bars.length && src.length && Math.floor(src[0].time / def.seconds) * def.seconds !== src[0].time) bars.shift()
    } else {
      bars = await p.fetchBars(symbol, def.source, limit, endTime)
    }
    if (before) bars = bars.filter((b) => b.time < before)
    barCache.set(cacheKey, { at: Date.now(), bars })
    return bars
  })()
  inflight.set(cacheKey, job)
  try {
    return (await job).map((b) => ({ ...b }))
  } finally {
    inflight.delete(cacheKey)
  }
}

/**
 * Streams the forming bar of a symbol/timeframe. For aggregated timeframes the
 * native bars are combined into the target bucket.
 */
export function subscribeBars(key: SymbolKey, tf: TimeframeId, cb: (bar: Bar, closed: boolean) => void): () => void {
  const { symbol } = parseKey(key)
  const p = providerFor(key)
  const def = TF_BY_ID[tf]
  if (def.factor === 1) return p.subscribeKline(symbol, def.source, (u) => cb(u.bar, u.closed))

  const parts = new Map<number, Bar>()
  let bucket = -1
  return p.subscribeKline(symbol, def.source, (u) => {
    const t = Math.floor(u.bar.time / def.seconds) * def.seconds
    if (t !== bucket) {
      parts.clear()
      bucket = t
    }
    parts.set(u.bar.time, u.bar)
    const list = [...parts.values()].sort((a, b) => a.time - b.time)
    const agg: Bar = {
      time: t,
      open: list[0].open,
      high: Math.max(...list.map((b) => b.high)),
      low: Math.min(...list.map((b) => b.low)),
      close: list[list.length - 1].close,
      volume: list.reduce((s, b) => s + b.volume, 0),
    }
    const closed = u.closed && u.bar.time + def.seconds / def.factor >= t + def.seconds
    cb(agg, closed)
  })
}

// ---------------------------------------------------------------------------
// Tickers: one shared feed per exchange, fanned out to every subscriber.

const tickers = new Map<SymbolKey, Ticker>()
const tickerListeners = new Set<() => void>()
const tickerFeeds = new Map<ExchangeId, { refs: number; stop: () => void }>()
let tickerVersion = 0
let notifyTimer: ReturnType<typeof setTimeout> | null = null

function notifyTickers() {
  if (notifyTimer) return
  notifyTimer = setTimeout(() => {
    notifyTimer = null
    tickerVersion++
    tickerListeners.forEach((l) => l())
  }, 250)
}

function ingest(list: Ticker[]) {
  for (const t of list) tickers.set(t.key, t)
  notifyTickers()
}

/** Starts the ticker feed for an exchange while at least one caller holds it. */
export function acquireTickerFeed(ex: ExchangeId): () => void {
  const feed = tickerFeeds.get(ex)
  if (feed) {
    feed.refs++
  } else {
    const p = PROVIDERS[ex]
    let stopped = false
    let unsub: (() => void) | null = null
    const entry = {
      refs: 1,
      stop: () => {
        stopped = true
        unsub?.()
      },
    }
    tickerFeeds.set(ex, entry)
    void (ex === 'demo' ? Promise.resolve(true) : probeExchange(ex)).then(async (ok) => {
      if (!ok || stopped) return
      try {
        ingest(await p.fetchTickers())
      } catch {
        /* status already reflects failures */
      }
      if (!stopped) unsub = p.subscribeTickers(ingest)
    })
  }
  return () => {
    const f = tickerFeeds.get(ex)
    if (!f) return
    if (--f.refs <= 0) {
      f.stop()
      tickerFeeds.delete(ex)
    }
  }
}

export const tickerStore = {
  subscribe(l: () => void) {
    tickerListeners.add(l)
    return () => tickerListeners.delete(l)
  },
  version: () => tickerVersion,
  get: (key: SymbolKey) => tickers.get(key),
  all: () => tickers,
}

// ---------------------------------------------------------------------------
// Symbol search across providers.

export async function searchSymbols(query: string, exchanges: ExchangeId[], limit = 80): Promise<SymbolInfo[]> {
  const q = query.trim().toUpperCase().replace(/[/:\s-]/g, '')
  const lists = await Promise.all(
    exchanges.map((ex) =>
      (ex === 'demo' ? Promise.resolve(true) : probeExchange(ex)).then((ok) => (ok ? PROVIDERS[ex].listSymbols() : [])).catch(() => []),
    ),
  )
  const all = lists.flat()
  if (!q) return all.slice(0, limit)
  const scored: { s: SymbolInfo; score: number }[] = []
  for (const s of all) {
    const sym = s.symbol.toUpperCase()
    let score = -1
    if (sym === q) score = 100
    else if (s.base.toUpperCase() === q) score = 90
    else if (sym.startsWith(q)) score = 80 - sym.length / 100
    else if (sym.includes(q)) score = 50
    else if (s.description.toUpperCase().includes(query.trim().toUpperCase())) score = 30
    if (score >= 0) scored.push({ s, score })
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.s)
}

export async function symbolInfo(key: SymbolKey): Promise<SymbolInfo | undefined> {
  const { exchange, symbol } = parseKey(key)
  try {
    return (await PROVIDERS[exchange].listSymbols()).find((s) => s.symbol === symbol)
  } catch {
    return undefined
  }
}
