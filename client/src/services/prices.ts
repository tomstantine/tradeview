import { Emitter } from '../lib/emitter'
import type { SymbolKey } from '../types'

/** Latest trade price seen per symbol, from chart streams and ticker feeds. */
const latest = new Map<SymbolKey, number>()
export const priceBus = new Emitter<{ key: SymbolKey; price: number }>()

export function publishPrice(key: SymbolKey, price: number) {
  if (!isFinite(price)) return
  if (latest.get(key) === price) return
  latest.set(key, price)
  priceBus.emit({ key, price })
}

export function latestPrice(key: SymbolKey): number | undefined {
  return latest.get(key)
}
