import type { Bar, ExchangeId, SymbolInfo, Ticker } from '../../types'

export interface KlineUpdate {
  bar: Bar
  closed: boolean
}

/**
 * A market data source. Add stocks/forex/etc. by implementing this interface
 * and registering the provider in ./index.ts.
 */
export interface MarketProvider {
  id: ExchangeId
  label: string
  /** true when the data is real market data. Demo providers must return false. */
  live: boolean
  /** Native intervals this provider supports (e.g. '1m','1h'). */
  intervals: string[]
  ping(): Promise<void>
  listSymbols(): Promise<SymbolInfo[]>
  /** Bars ending at or before `endTime` (ms) when given, oldest first. */
  fetchBars(symbol: string, interval: string, limit: number, endTime?: number): Promise<Bar[]>
  fetchTickers(): Promise<Ticker[]>
  subscribeKline(symbol: string, interval: string, cb: (u: KlineUpdate) => void): () => void
  subscribeTickers(cb: (t: Ticker[]) => void): () => void
}
