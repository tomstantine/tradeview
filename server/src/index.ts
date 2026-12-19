import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import express, { type NextFunction, type Request, type Response } from 'express'
import { config } from './config.js'
import { createRepo } from './db/repo.js'
import { marketRouter } from './routes/market.js'
import { newsRouter } from './routes/news.js'
import { userRouter } from './routes/user.js'
import { attachRelay, relayStats } from './ws/relay.js'

const repo = await createRepo(config.databaseUrl, config.dataFile)
const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '2mb' }))

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, storage: repo.kind, streams: relayStats(), time: Date.now() })
})
app.use('/api/market', marketRouter)
app.use('/api/news', newsRouter)
app.use('/api', userRouter(repo))
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Not found' })
})

// Production: serve the built client from the same origin.
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist')
if (config.serveClient && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: 'index.html', maxAge: '1h' }))
  app.get(/^(?!\/api|\/ws).*/, (_req, res) => res.sendFile(path.join(clientDist, 'index.html')))
}

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  void _next
  console.error(err)
  res.status(500).json({ error: 'Internal error' })
})

const server = http.createServer(app)
attachRelay(server)
server.listen(config.port, () => {
  console.log(`Tickframe API on http://localhost:${config.port} · storage: ${repo.kind}${repo.kind === 'file' ? ` (${config.dataFile})` : ''}`)
})

const shutdown = async () => {
  server.close()
  await repo.close()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
