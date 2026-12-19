import { Router } from 'express'
import { config, type Exchange } from '../config.js'
import { TtlCache } from '../cache.js'

/**
 * Caching proxy for the public Binance REST endpoints the client uses.
 * Only whitelisted, read-only paths are forwarded.
 */
const ALLOWED: Record<string, (q: URLSearchParams) => number> = {
  '/api/v3/ping': () => 10_000,
  '/api/v3/ticker/24hr': () => 3_000,
  // Historical windows never change; the latest window changes every tick.
  '/api/v3/klines': (q) => (q.has('endTime') && Number(q.get('endTime')) < Date.now() - 60_000 ? 3_600_000 : 2_000),
  '/api/v3/exchangeInfo': () => 3_600_000,
}

interface Cached {
  status: number
  body: string
}

const cache = new TtlCache<Cached>(3000)

export const marketRouter = Router()

marketRouter.get(/^\/(binance|binanceus)(\/api\/v3\/.+)$/, async (req, res) => {
  const params = req.params as unknown as { 0: Exchange; 1: string }
  const exchange = params[0]
  const path = params[1]
  const ttl = ALLOWED[path]
  if (!ttl) {
    res.status(404).json({ error: 'Endpoint not proxied' })
    return
  }
  const q = new URLSearchParams(req.url.split('?')[1] ?? '')
  const url = `${config.upstream[exchange].rest}${path}${q.size ? `?${q}` : ''}`
  try {
    const r = await cache.get(`${exchange}${path}?${q}`, ttl(q), async () => {
      const up = await fetch(url, { signal: AbortSignal.timeout(10_000) })
      const body = await up.text()
      if (!up.ok) throw Object.assign(new Error(body), { status: up.status })
      return { status: up.status, body }
    })
    res.status(r.status).type('application/json').send(r.body)
  } catch (e) {
    const err = e as Error & { status?: number }
    let msg = err.message
    try {
      msg = (JSON.parse(err.message) as { msg?: string }).msg ?? msg
    } catch {
      /* not JSON */
    }
    res.status(err.status ?? 502).json({ error: 'Upstream error', msg: err.status ? msg : `Cannot reach ${exchange}: ${msg}` })
  }
})
