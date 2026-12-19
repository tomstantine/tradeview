// Client for the optional Tickframe backend (server/). Every caller must cope with `null` (offline).

let backendState: Promise<boolean> | null = null

/** Resolves true when the backend answers /api/health. Checked once per page load. */
export function backendAvailable(): Promise<boolean> {
  if (!backendState) {
    backendState = fetch('/api/health', { signal: AbortSignal.timeout(2500) })
      .then(async (r) => r.ok && (await r.json()).ok === true)
      .catch(() => false)
  }
  return backendState
}

export async function apiGet<T>(path: string): Promise<T | null> {
  if (!(await backendAvailable())) return null
  const r = await fetch(`/api${path}`)
  if (!r.ok) throw new Error(`GET ${path}: ${r.status}`)
  return (await r.json()) as T
}

export async function apiSend<T>(method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T | null> {
  if (!(await backendAvailable())) return null
  const r = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`)
  return r.status === 204 ? null : ((await r.json()) as T)
}
