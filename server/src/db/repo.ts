import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

/** Collections exposed over REST. Each item carries a string `id`. */
export type Collection = 'watchlists' | 'layouts' | 'templates' | 'alerts' | 'alert-events'
export const COLLECTIONS: Collection[] = ['watchlists', 'layouts', 'templates', 'alerts', 'alert-events']

export type Item = Record<string, unknown> & { id: string }

export interface Repo {
  kind: 'postgres' | 'file'
  list(user: string, c: Collection): Promise<Item[]>
  put(user: string, c: Collection, item: Item): Promise<void>
  remove(user: string, c: Collection, id: string): Promise<void>
  drawings(user: string): Promise<Record<string, unknown[]>>
  putDrawings(user: string, key: string, items: unknown[]): Promise<void>
  getDoc(user: string, doc: string): Promise<unknown | null>
  putDoc(user: string, doc: string, data: unknown): Promise<void>
  close(): Promise<void>
}

// ---------------------------------------------------------------------------
// PostgreSQL

interface Mapping {
  table: string
  order: string
  toRow(item: Item): Record<string, unknown>
  fromRow(row: Record<string, unknown>): Item
}

const ts = (v: unknown) => (v == null ? null : new Date(Number(v)))
const ms = (v: unknown) => (v == null ? undefined : new Date(v as string).getTime())

const MAPPINGS: Record<Collection, Mapping> = {
  watchlists: {
    table: 'watchlists',
    order: 'updated_at',
    toRow: (i) => ({ name: String(i.name ?? 'Watchlist'), symbols: Array.isArray(i.keys) ? i.keys.map(String) : [] }),
    fromRow: (r) => ({ id: r.id as string, name: r.name, keys: r.symbols }),
  },
  layouts: {
    table: 'chart_layouts',
    order: 'saved_at DESC',
    toRow: (i) => ({ name: String(i.name ?? 'Layout'), layout: String(i.layout ?? '1'), slots: JSON.stringify(i.slots ?? []), saved_at: ts(i.savedAt ?? Date.now()) }),
    fromRow: (r) => ({ id: r.id as string, name: r.name, layout: r.layout, slots: r.slots, savedAt: ms(r.saved_at) }),
  },
  templates: {
    table: 'indicator_templates',
    order: 'updated_at',
    toRow: (i) => ({ name: String(i.name ?? 'Template'), indicators: JSON.stringify(i.indicators ?? []) }),
    fromRow: (r) => ({ id: r.id as string, name: r.name, indicators: r.indicators }),
  },
  alerts: {
    table: 'alerts',
    order: 'created_at',
    toRow: (i) => ({
      symbol_key: String(i.key),
      timeframe: String(i.timeframe),
      condition: String(i.condition),
      value: Number(i.value),
      length: i.length == null ? null : Number(i.length),
      message: String(i.message ?? ''),
      once: Boolean(i.once),
      active: Boolean(i.active),
      created_at: ts(i.createdAt ?? Date.now()),
      last_triggered: ts(i.lastTriggered),
    }),
    fromRow: (r) => ({
      id: r.id as string,
      key: r.symbol_key,
      timeframe: r.timeframe,
      condition: r.condition,
      value: r.value,
      length: r.length ?? undefined,
      message: r.message,
      once: r.once,
      active: r.active,
      createdAt: ms(r.created_at),
      lastTriggered: ms(r.last_triggered),
    }),
  },
  'alert-events': {
    table: 'alert_events',
    order: 'triggered_at DESC',
    toRow: (i) => ({ alert_id: String(i.alertId), symbol_key: String(i.key), message: String(i.message ?? ''), price: Number(i.price), triggered_at: ts(i.time ?? Date.now()) }),
    fromRow: (r) => ({ id: r.id as string, alertId: r.alert_id, key: r.symbol_key, message: r.message, price: r.price, time: ms(r.triggered_at) }),
  },
}

export class PgRepo implements Repo {
  readonly kind = 'postgres' as const
  private pool: pg.Pool

  constructor(url: string) {
    this.pool = new pg.Pool({ connectionString: url, max: 10 })
  }

  async migrate() {
    const dir = path.dirname(fileURLToPath(import.meta.url))
    // schema.sql sits next to this file in src/, and is copied next to it in dist/.
    let sql: string
    try {
      sql = await fs.readFile(path.join(dir, 'schema.sql'), 'utf8')
    } catch {
      sql = await fs.readFile(path.join(dir, '../../src/db/schema.sql'), 'utf8')
    }
    await this.pool.query(sql)
  }

  async list(user: string, c: Collection) {
    const m = MAPPINGS[c]
    const { rows } = await this.pool.query(`SELECT * FROM ${m.table} WHERE user_id = $1 ORDER BY ${m.order} LIMIT 1000`, [user])
    return rows.map((r) => m.fromRow(r))
  }

  async put(user: string, c: Collection, item: Item) {
    const m = MAPPINGS[c]
    const row = { id: item.id, user_id: user, ...m.toRow(item) }
    const cols = Object.keys(row)
    const vals = Object.values(row)
    const updates = cols.filter((k) => k !== 'id' && k !== 'user_id').map((k) => `${k} = EXCLUDED.${k}`)
    if (m.table === 'watchlists' || m.table === 'indicator_templates') updates.push('updated_at = now()')
    await this.pool.query(
      `INSERT INTO ${m.table} (${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')})
       ON CONFLICT (id) DO UPDATE SET ${updates.join(', ')} WHERE ${m.table}.user_id = EXCLUDED.user_id`,
      vals,
    )
  }

  async remove(user: string, c: Collection, id: string) {
    await this.pool.query(`DELETE FROM ${MAPPINGS[c].table} WHERE user_id = $1 AND id = $2`, [user, id])
  }

  async drawings(user: string) {
    const { rows } = await this.pool.query('SELECT symbol_key, items FROM drawings WHERE user_id = $1', [user])
    return Object.fromEntries(rows.map((r) => [r.symbol_key as string, r.items as unknown[]]))
  }

  async putDrawings(user: string, key: string, items: unknown[]) {
    await this.pool.query(
      `INSERT INTO drawings (user_id, symbol_key, items) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, symbol_key) DO UPDATE SET items = EXCLUDED.items, updated_at = now()`,
      [user, key, JSON.stringify(items)],
    )
  }

  async getDoc(user: string, doc: string) {
    const { rows } = await this.pool.query('SELECT data FROM user_state WHERE user_id = $1 AND doc = $2', [user, doc])
    return rows[0]?.data ?? null
  }

  async putDoc(user: string, doc: string, data: unknown) {
    await this.pool.query(
      `INSERT INTO user_state (user_id, doc, data) VALUES ($1, $2, $3)
       ON CONFLICT (user_id, doc) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
      [user, doc, JSON.stringify(data)],
    )
  }

  close() {
    return this.pool.end()
  }
}

// ---------------------------------------------------------------------------
// JSON file (zero-setup fallback)

interface FileData {
  collections: Record<string, Record<string, Item[]>>
  drawings: Record<string, Record<string, unknown[]>>
  docs: Record<string, Record<string, unknown>>
}

export class FileRepo implements Repo {
  readonly kind = 'file' as const
  private data: FileData = { collections: {}, drawings: {}, docs: {} }
  private writing: Promise<void> = Promise.resolve()
  private file: string

  constructor(file: string) {
    this.file = file
  }

  async load() {
    try {
      this.data = JSON.parse(await fs.readFile(this.file, 'utf8')) as FileData
    } catch {
      await fs.mkdir(path.dirname(this.file), { recursive: true })
    }
  }

  private persist() {
    const snapshot = JSON.stringify(this.data)
    // Serialise writes; write to a temp file then rename so a crash never leaves half a file.
    this.writing = this.writing.then(async () => {
      const tmp = `${this.file}.tmp`
      await fs.writeFile(tmp, snapshot)
      await fs.rename(tmp, this.file)
    })
    return this.writing
  }

  private coll(user: string, c: Collection): Item[] {
    this.data.collections[user] ??= {}
    return (this.data.collections[user][c] ??= [])
  }

  async list(user: string, c: Collection) {
    return [...this.coll(user, c)]
  }

  async put(user: string, c: Collection, item: Item) {
    const list = this.coll(user, c)
    const i = list.findIndex((x) => x.id === item.id)
    if (i >= 0) list[i] = item
    else list.push(item)
    await this.persist()
  }

  async remove(user: string, c: Collection, id: string) {
    const list = this.coll(user, c)
    const i = list.findIndex((x) => x.id === id)
    if (i >= 0) list.splice(i, 1)
    await this.persist()
  }

  async drawings(user: string) {
    return { ...(this.data.drawings[user] ?? {}) }
  }

  async putDrawings(user: string, key: string, items: unknown[]) {
    ;(this.data.drawings[user] ??= {})[key] = items
    await this.persist()
  }

  async getDoc(user: string, doc: string) {
    return this.data.docs[user]?.[doc] ?? null
  }

  async putDoc(user: string, doc: string, data: unknown) {
    ;(this.data.docs[user] ??= {})[doc] = data
    await this.persist()
  }

  async close() {
    await this.writing
  }
}

export async function createRepo(databaseUrl: string, dataFile: string): Promise<Repo> {
  if (databaseUrl) {
    const repo = new PgRepo(databaseUrl)
    await repo.migrate()
    return repo
  }
  const repo = new FileRepo(dataFile)
  await repo.load()
  return repo
}
