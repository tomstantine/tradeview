/** Tiny typed event emitter used for high-frequency events that must not go through React state. */
export class Emitter<T> {
  private handlers = new Set<(v: T) => void>()
  on(fn: (v: T) => void): () => void {
    this.handlers.add(fn)
    return () => this.handlers.delete(fn)
  }
  emit(v: T): void {
    this.handlers.forEach((h) => h(v))
  }
}
