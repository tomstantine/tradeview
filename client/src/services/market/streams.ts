// A reconnecting WebSocket speaking Binance's combined-stream protocol
// ({method: SUBSCRIBE|UNSUBSCRIBE, params}) -> ({stream, data}).
// Used both for direct Binance connections and the backend relay, which speaks the same protocol.

type Handler = (data: unknown) => void

export class StreamClient {
  private ws: WebSocket | null = null
  private handlers = new Map<string, Set<Handler>>()
  private reqId = 1
  private retry = 0
  private closedByUser = false
  private openTimer: ReturnType<typeof setTimeout> | null = null
  onStatus: (s: 'open' | 'closed' | 'error') => void = () => {}

  private url: string

  constructor(url: string) {
    this.url = url
  }

  subscribe(stream: string, h: Handler): () => void {
    let set = this.handlers.get(stream)
    if (!set) {
      set = new Set()
      this.handlers.set(stream, set)
      this.send({ method: 'SUBSCRIBE', params: [stream] })
    }
    set.add(h)
    this.ensure()
    return () => {
      const s = this.handlers.get(stream)
      if (!s) return
      s.delete(h)
      if (s.size === 0) {
        this.handlers.delete(stream)
        this.send({ method: 'UNSUBSCRIBE', params: [stream] })
      }
    }
  }

  private send(msg: { method: string; params: string[] }) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ ...msg, id: this.reqId++ }))
  }

  private ensure() {
    if (this.ws || this.closedByUser) return
    const ws = new WebSocket(this.url)
    this.ws = ws
    ws.onopen = () => {
      this.retry = 0
      this.onStatus('open')
      const streams = [...this.handlers.keys()]
      if (streams.length) this.send({ method: 'SUBSCRIBE', params: streams })
    }
    ws.onmessage = (ev) => {
      let msg: { stream?: string; data?: unknown }
      try {
        msg = JSON.parse(ev.data as string)
      } catch {
        return
      }
      if (!msg.stream) return
      this.handlers.get(msg.stream)?.forEach((h) => h(msg.data))
    }
    ws.onerror = () => this.onStatus('error')
    ws.onclose = () => {
      this.ws = null
      this.onStatus('closed')
      if (this.closedByUser || this.handlers.size === 0) return
      const delay = Math.min(30000, 1000 * 2 ** this.retry++)
      this.openTimer = setTimeout(() => this.ensure(), delay)
    }
  }

  close() {
    this.closedByUser = true
    if (this.openTimer) clearTimeout(this.openTimer)
    this.ws?.close()
  }
}
