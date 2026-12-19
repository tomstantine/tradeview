// Mirrors user data to the Tickframe backend (PostgreSQL or JSON file) when it is running.
// Without the backend everything stays in localStorage, which zustand/persist already handles.
//
// Conflict rule: an item edited locally since it was last synced keeps the local version
// (it is pushed); otherwise the server version wins (it may come from another device).
// What was last synced is remembered in localStorage, and pending pushes are flushed with
// keepalive requests when the page is hidden, so a quick reload never loses an edit.

import { create } from 'zustand'
import { apiGet, apiSend, backendAvailable } from './api'
import { useApp, type SavedLayout, type Template, type Watchlist } from '../store/app'
import { useAlerts } from '../store/alerts'
import { useTrading } from '../store/trading'
import { useScripts } from '../store/scripts'
import type { AlertEvent, AlertRule, Drawing } from '../types'

export const useSyncStore = create<{ state: 'local' | 'server' }>(() => ({ state: 'local' }))
export const useSyncState = () => useSyncStore((s) => s.state)

const META_KEY = 'tickframe-sync'
type Meta = Record<string, Record<string, string>>
const meta: Meta = (() => {
  try {
    return JSON.parse(localStorage.getItem(META_KEY) ?? '{}') as Meta
  } catch {
    return {}
  }
})()
let metaTimer: ReturnType<typeof setTimeout> | null = null
function saveMeta() {
  if (metaTimer) return
  metaTimer = setTimeout(() => {
    metaTimer = null
    localStorage.setItem(META_KEY, JSON.stringify(meta))
  }, 300)
}
const bucket = (name: string) => (meta[name] ??= {})

const flushers = new Set<() => void>()
function debounced(fn: () => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | null = null
  const flush = () => {
    if (t) clearTimeout(t)
    t = null
    flushers.delete(flush)
    fn()
  }
  return () => {
    if (t) clearTimeout(t)
    flushers.add(flush)
    t = setTimeout(flush, ms)
  }
}

let unloading = false
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    unloading = true
    ;[...flushers].forEach((f) => f())
    localStorage.setItem(META_KEY, JSON.stringify(meta))
  })
}

function send(method: 'PUT' | 'DELETE', path: string, body?: unknown) {
  if (unloading) {
    // keepalive lets the request outlive the page.
    return fetch(`/api${path}`, { method, keepalive: true, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined }).then(() => null)
  }
  return apiSend(method, path, body)
}

/** Merges a collection by id, then keeps pushing local changes. */
async function syncById<T>(name: string, remote: Record<string, T>, local: Record<string, T>, put: (id: string, v: T) => Promise<unknown>, del: ((id: string) => Promise<unknown>) | null): Promise<{ merged: Record<string, T>; push: () => void }> {
  const synced = bucket(name)
  const merged: Record<string, T> = {}
  const ids = new Set([...Object.keys(remote), ...Object.keys(local), ...Object.keys(synced)])
  const toPush: string[] = []
  const toDelete: string[] = []
  for (const id of ids) {
    const l = local[id]
    const r = remote[id]
    const lj = l === undefined ? undefined : JSON.stringify(l)
    const dirty = lj !== undefined && lj !== synced[id]
    if (l !== undefined && (dirty || r === undefined) && !(r === undefined && synced[id] !== undefined && !dirty)) {
      merged[id] = l
      toPush.push(id)
    } else if (r !== undefined && !(l === undefined && synced[id] !== undefined && JSON.stringify(r) === synced[id])) {
      merged[id] = r
      synced[id] = JSON.stringify(r)
    } else {
      if (r !== undefined && del) toDelete.push(id) // deleted locally while offline
      delete synced[id]
    }
  }
  for (const id of toPush) {
    synced[id] = JSON.stringify(merged[id])
    await put(id, merged[id]).catch(() => delete synced[id])
  }
  for (const id of toDelete) await del?.(id).catch(() => {})
  saveMeta()
  return {
    merged,
    push: () => {
      // caller supplies current local state through the closure below
    },
  }
}

interface CollectionSpec<T extends { id: string }> {
  path: string
  read: () => T[]
  write: (items: T[]) => void
  subscribe: (cb: () => void) => () => void
  order?: (a: T, b: T) => number
}

async function syncCollection<T extends { id: string }>(c: CollectionSpec<T>) {
  const remoteList = (await apiGet<T[]>(c.path)) ?? []
  const remote = Object.fromEntries(remoteList.map((x) => [x.id, x]))
  const localList = c.read()
  const local = Object.fromEntries(localList.map((x) => [x.id, x]))
  const enc = (id: string) => encodeURIComponent(id)
  const { merged } = await syncById(
    c.path,
    remote,
    local,
    (id, v) => send('PUT', `${c.path}/${enc(id)}`, v),
    (id) => send('DELETE', `${c.path}/${enc(id)}`),
  )
  // Keep local order, then any items that only exist remotely.
  const ordered = [...localList.filter((x) => merged[x.id]).map((x) => merged[x.id]), ...Object.values(merged).filter((x) => !local[x.id])]
  if (c.order) ordered.sort(c.order)
  if (JSON.stringify(ordered) !== JSON.stringify(localList)) c.write(ordered)

  const synced = bucket(c.path)
  const push = () => {
    const items = c.read()
    const ids = new Set(items.map((i) => i.id))
    for (const it of items) {
      const json = JSON.stringify(it)
      if (synced[it.id] === json) continue
      synced[it.id] = json
      void send('PUT', `${c.path}/${enc(it.id)}`, it).catch(() => delete synced[it.id])
    }
    for (const id of Object.keys(synced)) {
      if (ids.has(id)) continue
      delete synced[id]
      void send('DELETE', `${c.path}/${enc(id)}`).catch(() => {})
    }
    saveMeta()
  }
  c.subscribe(debounced(push, 600))
}

async function syncDrawings() {
  const remote = (await apiGet<Record<string, Drawing[]>>('/drawings')) ?? {}
  const local = useApp.getState().drawings
  const { merged } = await syncById('drawings', remote, local, (k, v) => send('PUT', `/drawings/${encodeURIComponent(k)}`, v), null)
  if (JSON.stringify(merged) !== JSON.stringify(local)) useApp.setState({ drawings: merged })
  const synced = bucket('drawings')
  const push = () => {
    for (const [k, v] of Object.entries(useApp.getState().drawings)) {
      const json = JSON.stringify(v)
      if (synced[k] === json) continue
      synced[k] = json
      void send('PUT', `/drawings/${encodeURIComponent(k)}`, v).catch(() => delete synced[k])
    }
    saveMeta()
  }
  useApp.subscribe(debounced(push, 600))
}

async function syncDoc(name: string, read: () => unknown, write: (d: unknown) => void, subscribe: (cb: () => void) => () => void) {
  const remote = await apiGet<{ data: unknown } | null>(`/state/${name}`)
  const docs = bucket('docs')
  const localJson = JSON.stringify(read())
  const dirty = docs[name] !== undefined && localJson !== docs[name]
  if (remote?.data && !dirty) {
    write(remote.data)
    docs[name] = JSON.stringify(read())
  } else {
    docs[name] = localJson
    await send('PUT', `/state/${name}`, { data: read() }).catch(() => delete docs[name])
  }
  saveMeta()
  const push = () => {
    const json = JSON.stringify(read())
    if (json === docs[name]) return
    docs[name] = json
    saveMeta()
    void send('PUT', `/state/${name}`, { data: JSON.parse(json) }).catch(() => {})
  }
  subscribe(debounced(push, 800))
}

let started = false

export async function startSync() {
  if (started) return
  started = true
  if (!(await backendAvailable())) return
  try {
    await Promise.all([
      syncCollection<Watchlist>({
        path: '/watchlists',
        read: () => useApp.getState().watchlists,
        write: (watchlists) =>
          watchlists.length && useApp.setState((s) => ({ watchlists, activeWatchlist: watchlists.some((w) => w.id === s.activeWatchlist) ? s.activeWatchlist : watchlists[0].id })),
        subscribe: (cb) => useApp.subscribe(cb),
      }),
      syncCollection<SavedLayout>({
        path: '/layouts',
        read: () => useApp.getState().savedLayouts,
        write: (savedLayouts) => useApp.setState({ savedLayouts }),
        subscribe: (cb) => useApp.subscribe(cb),
      }),
      syncCollection<Template>({
        path: '/templates',
        read: () => useApp.getState().templates,
        write: (templates) => useApp.setState({ templates }),
        subscribe: (cb) => useApp.subscribe(cb),
      }),
      syncCollection<AlertRule>({
        path: '/alerts',
        read: () => useAlerts.getState().rules,
        write: (rules) => useAlerts.setState({ rules }),
        subscribe: (cb) => useAlerts.subscribe(cb),
      }),
      syncCollection<AlertEvent>({
        path: '/alert-events',
        read: () => useAlerts.getState().events,
        write: (events) => useAlerts.setState({ events }),
        subscribe: (cb) => useAlerts.subscribe(cb),
        order: (a, b) => b.time - a.time,
      }),
      syncDrawings(),
      syncDoc(
        'workspace',
        () => {
          const s = useApp.getState()
          return { layout: s.layout, slots: s.slots, sync: s.sync, settings: s.settings, favorites: s.favorites, favoriteTools: s.favoriteTools, favBarPos: s.favBarPos, profileName: s.profileName }
        },
        (d) => useApp.setState(d as Partial<ReturnType<typeof useApp.getState>>),
        (cb) => useApp.subscribe(cb),
      ),
      syncDoc(
        'paper',
        () => {
          const s = useTrading.getState()
          return { balance: s.balance, orders: s.orders, positions: s.positions, fills: s.fills }
        },
        (d) => useTrading.setState(d as Partial<ReturnType<typeof useTrading.getState>>),
        (cb) => useTrading.subscribe(cb),
      ),
      syncDoc(
        'scripts',
        () => ({ code: useScripts.getState().code, saved: useScripts.getState().saved }),
        (d) => useScripts.setState(d as Partial<ReturnType<typeof useScripts.getState>>),
        (cb) => useScripts.subscribe(cb),
      ),
    ])
    useSyncStore.setState({ state: 'server' })
  } catch (e) {
    console.warn('Backend sync failed; continuing with browser storage only.', e)
  }
}
