import type { IncomingMessage, Server } from 'node:http'
import WebSocket, { WebSocketServer } from 'ws'
import { config, type Exchange } from '../config.js'

/**
 * Fans out Binance combined streams to many browser clients over one upstream
 * connection per exchange. Clients speak Binance's protocol:
 *   -> {"method":"SUBSCRIBE","params":["btcusdt@kline_1m"],"id":1}
 *   <- {"stream":"btcusdt@kline_1m","data":{...}}
 */

const STREAM_RE = /^(?:[a-z0-9]{2,20}@(?:kline_(?:1m|3m|5m|15m|30m|1h|2h|4h|6h|8h|12h|1d|3d|1w|1M)|miniTicker|ticker|trade|aggTrade|bookTicker)|!miniTicker@arr|!ticker@arr)$/

class Upstream {
  private ws: WebSocket | null = null
  private subs = new Map<string, Set<WebSocket>>()
  private pending: { method: 'SUBSCRIBE' | 'UNSUBSCRIBE'; stream: string }[] = []
  private flushTimer: NodeJS.Timeout | null = null
  private retry = 0
  private reqId = 1
  private exchange: Exchange

  constructor(exchange: Exchange) {
    this.exchange = exchange
  }

  get streamCount() {
    return this.subs.size
  }

  add(stream: string, client: WebSocket) {
    let set = this.subs.get(stream)
    if (!set) {
      set = new Set()
      this.subs.set(stream, set)
      this.queue('SUBSCRIBE', stream)
    }
    set.add(client)
    this.connect()
  }

  removeStream(stream: string, client: WebSocket) {
    const set = this.subs.get(stream)
    if (!set) return
    set.delete(client)
    if (set.size === 0) {
      this.subs.delete(stream)
      this.queue('UNSUBSCRIBE', stream)
    }
  }

  removeClient(client: WebSocket) {
    for (const stream of [...this.subs.keys()]) this.removeStream(stream, client)
  }

  // Binance allows 5 incoming messages per second per connection: batch changes.
  private queue(method: 'SUBSCRIBE' | 'UNSUBSCRIBE', stream: string) {
    this.pending.push({ method, stream })
    if (!this.flushTimer) this.flushTimer = setTimeout(() => this.flush(), 250)
  }

  private flush() {
    this.flushTimer = null
    if (this.ws?.readyState !== WebSocket.OPEN) return
    const sub = this.pending.filter((p) => p.method === 'SUBSCRIBE').map((p) => p.stream)
    const unsub = this.pending.filter((p) => p.method === 'UNSUBSCRIBE').map((p) => p.stream)
    this.pending = []
    if (sub.length) this.ws.send(JSON.stringify({ method: 'SUBSCRIBE', params: sub, id: this.reqId++ }))
    if (unsub.length) this.ws.send(JSON.stringify({ method: 'UNSUBSCRIBE', params: unsub, id: this.reqId++ }))
  }

  private connect() {
    if (this.ws || this.subs.size === 0) return
    const ws = new WebSocket(config.upstream[this.exchange].ws)
    this.ws = ws
    ws.on('open', () => {
      this.retry = 0
      this.pending = [...this.subs.keys()].map((stream) => ({ method: 'SUBSCRIBE' as const, stream }))
      this.flush()
    })
    ws.on('message', (raw) => {
      const text = raw.toString()
      let stream: string | undefined
      try {
        stream = (JSON.parse(text) as { stream?: string }).stream
      } catch {
        return
      }
      if (!stream) return
      this.subs.get(stream)?.forEach((c) => c.readyState === WebSocket.OPEN && c.send(text))
    })
    ws.on('error', (e) => console.warn(`[relay ${this.exchange}] upstream error: ${e.message}`))
    ws.on('close', () => {
      this.ws = null
      if (this.subs.size === 0) return
      const delay = Math.min(30_000, 1000 * 2 ** this.retry++)
      setTimeout(() => this.connect(), delay)
    })
  }
}

const upstreams: Record<Exchange, Upstream> = { binance: new Upstream('binance'), binanceus: new Upstream('binanceus') }

export function relayStats() {
  return { binance: upstreams.binance.streamCount, binanceus: upstreams.binanceus.streamCount }
}

export function attachRelay(server: Server) {
  const wss = new WebSocketServer({ noServer: true })
  server.on('upgrade', (req: IncomingMessage, socket, head) => {
    const m = req.url?.match(/^\/ws\/(binance|binanceus)\/?$/)
    if (!m) {
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (client) => {
      const up = upstreams[m[1] as Exchange]
      client.on('message', (raw) => {
        let msg: { method?: string; params?: unknown; id?: unknown }
        try {
          msg = JSON.parse(raw.toString())
        } catch {
          return
        }
        const params = Array.isArray(msg.params) ? msg.params.filter((p): p is string => typeof p === 'string' && STREAM_RE.test(p)).slice(0, 200) : []
        if (msg.method === 'SUBSCRIBE') params.forEach((s) => up.add(s, client))
        else if (msg.method === 'UNSUBSCRIBE') params.forEach((s) => up.removeStream(s, client))
        client.send(JSON.stringify({ result: null, id: msg.id ?? null }))
      })
      client.on('close', () => up.removeClient(client))
      client.on('error', () => up.removeClient(client))
    })
  })
}
