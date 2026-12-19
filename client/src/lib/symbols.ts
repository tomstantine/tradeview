import type { ExchangeId, SymbolKey } from '../types'

export function makeKey(exchange: ExchangeId, symbol: string): SymbolKey {
  return `${exchange}:${symbol}`
}

export function parseKey(key: SymbolKey): { exchange: ExchangeId; symbol: string } {
  const i = key.indexOf(':')
  return { exchange: key.slice(0, i) as ExchangeId, symbol: key.slice(i + 1) }
}

export const EXCHANGE_LABEL: Record<ExchangeId, string> = {
  binance: 'Binance',
  binanceus: 'Binance.US',
  demo: 'Demo',
}

const QUOTES = ['FDUSD', 'USDT', 'USDC', 'TUSD', 'BUSD', 'USD', 'DAI', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY', 'BRL', 'JPY', 'GBP', 'AUD']

/** Splits a Binance symbol into base/quote by known quote suffixes. */
export function splitPair(symbol: string): { base: string; quote: string } {
  for (const q of QUOTES) {
    if (symbol.endsWith(q) && symbol.length > q.length) return { base: symbol.slice(0, -q.length), quote: q }
  }
  return { base: symbol, quote: '' }
}
