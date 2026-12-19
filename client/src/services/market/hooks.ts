import { useEffect, useSyncExternalStore } from 'react'
import type { ExchangeId } from '../../types'
import { acquireTickerFeed, tickerStore } from './index'

/** Keeps ticker feeds for the given exchanges running and re-renders on updates (throttled). */
export function useTickers(exchanges: ExchangeId[]): number {
  const key = [...new Set(exchanges)].sort().join(',')
  useEffect(() => {
    const releases = key
      .split(',')
      .filter(Boolean)
      .map((e) => acquireTickerFeed(e as ExchangeId))
    return () => releases.forEach((r) => r())
  }, [key])
  return useSyncExternalStore(tickerStore.subscribe, tickerStore.version)
}
