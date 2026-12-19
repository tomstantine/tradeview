import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs/promises'
import http from 'node:http'
import express from 'express'
import { FileRepo, PgRepo, type Repo } from '../src/db/repo.ts'
import { userRouter } from '../src/routes/user.ts'

async function serve(repo: Repo) {
  const app = express()
  app.use(express.json())
  app.use('/api', userRouter(repo))
  const server = http.createServer(app)
  await new Promise<void>((r) => server.listen(0, r))
  const port = (server.address() as { port: number }).port
  return { base: `http://localhost:${port}/api`, close: () => new Promise((r) => server.close(r)) }
}

async function exercise(repo: Repo) {
  const s = await serve(repo)
  try {
    const put = (p: string, body: unknown) => fetch(`${s.base}${p}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const alert = { id: 'al_test', key: 'demo:BTCUSDT', timeframe: '1h', condition: 'crossing', value: 50000, message: 'hi', once: true, active: true, createdAt: 1766000000000 }
    assert.equal((await put('/alerts/al_test', alert)).status, 204)
    const byId = async (p: string, id: string) => ((await (await fetch(`${s.base}${p}`)).json()) as { id: string }[]).find((x) => x.id === id)
    assert.deepEqual(await byId('/alerts', 'al_test'), alert)
    assert.equal((await put('/alerts/other', alert)).status, 400, 'id mismatch is rejected')

    const wl = { id: 'wl_test', name: 'Crypto', keys: ['binance:BTCUSDT', 'binance:ETHUSDT'] }
    await put('/watchlists/wl_test', wl)
    await put('/watchlists/wl_test', { ...wl, name: 'Renamed' })
    assert.deepEqual(await byId('/watchlists', 'wl_test'), { ...wl, name: 'Renamed' })

    await put('/drawings/test:SYMBOL', [{ id: 'd1', type: 'hline', points: [{ time: 1, price: 2 }] }])
    assert.ok('test:SYMBOL' in ((await (await fetch(`${s.base}/drawings`)).json()) as object))

    const before = await (await fetch(`${s.base}/state/scripts`)).json()
    await put('/state/scripts', { data: { code: 'x' } })
    assert.deepEqual(await (await fetch(`${s.base}/state/scripts`)).json(), { data: { code: 'x' } })
    if ((before as { data: unknown }).data) await put('/state/scripts', before)
    assert.equal((await fetch(`${s.base}/state/secret`)).status, 404)

    assert.equal((await fetch(`${s.base}/alerts/al_test`, { method: 'DELETE' })).status, 204)
    assert.equal(await byId('/alerts', 'al_test'), undefined)
  } finally {
    await s.close()
  }
}

test('REST API with the JSON file store', async () => {
  const file = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'tickframe-')), 'store.json')
  const repo = new FileRepo(file)
  await repo.load()
  await exercise(repo)
  await repo.close()
  const reloaded = new FileRepo(file)
  await reloaded.load()
  assert.equal((await reloaded.list('local', 'watchlists')).find((w) => w.id === 'wl_test')?.name, 'Renamed', 'data survives a restart')
})

const url = process.env.TEST_DATABASE_URL
test('REST API with PostgreSQL', { skip: !url && 'set TEST_DATABASE_URL to run' }, async () => {
  const repo = new PgRepo(url as string)
  await repo.migrate()
  after(() => repo.close())
  await exercise(repo)
  await repo.remove('local', 'watchlists', 'wl_test')
})
