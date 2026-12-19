/** Tiny TTL cache with in-flight de-duplication and a size cap. */
export class TtlCache<T> {
  private map = new Map<string, { at: number; ttl: number; value: T }>()
  private inflight = new Map<string, Promise<T>>()
  private max: number

  constructor(max = 2000) {
    this.max = max
  }

  async get(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const hit = this.map.get(key)
    if (hit && Date.now() - hit.at < hit.ttl) return hit.value
    const running = this.inflight.get(key)
    if (running) return running
    const p = load()
      .then((value) => {
        this.map.set(key, { at: Date.now(), ttl: ttlMs, value })
        if (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string)
        return value
      })
      .finally(() => this.inflight.delete(key))
    this.inflight.set(key, p)
    return p
  }

  get size() {
    return this.map.size
  }
}
