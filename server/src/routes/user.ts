import { Router, type Request, type Response, type NextFunction } from 'express'
import { COLLECTIONS, type Collection, type Item, type Repo } from '../db/repo.js'

// Until authentication is added every request belongs to the single local user.
const USER = 'local'
const DOCS = new Set(['workspace', 'paper', 'scripts'])
const ID_RE = /^[A-Za-z0-9_:.\-]{1,120}$/

const wrap = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next)

export function userRouter(repo: Repo) {
  const r = Router()

  for (const c of COLLECTIONS as Collection[]) {
    r.get(`/${c}`, wrap(async (_req, res) => {
      res.json(await repo.list(USER, c))
    }))
    r.put(`/${c}/:id`, wrap(async (req, res) => {
      const id = String(req.params.id)
      const body = req.body as Item
      if (!ID_RE.test(id) || !body || typeof body !== 'object' || body.id !== id) {
        res.status(400).json({ error: 'Body must be an object whose id matches the URL' })
        return
      }
      await repo.put(USER, c, body)
      res.status(204).end()
    }))
    r.delete(`/${c}/:id`, wrap(async (req, res) => {
      await repo.remove(USER, c, String(req.params.id))
      res.status(204).end()
    }))
  }

  r.get('/drawings', wrap(async (_req, res) => {
    res.json(await repo.drawings(USER))
  }))
  r.put('/drawings/:key', wrap(async (req, res) => {
    const key = String(req.params.key)
    if (!ID_RE.test(key) || !Array.isArray(req.body)) {
      res.status(400).json({ error: 'Body must be an array of drawings' })
      return
    }
    await repo.putDrawings(USER, key, req.body)
    res.status(204).end()
  }))

  r.get('/state/:doc', wrap(async (req, res) => {
    const doc = String(req.params.doc)
    if (!DOCS.has(doc)) {
      res.status(404).json({ error: 'Unknown document' })
      return
    }
    res.json({ data: await repo.getDoc(USER, doc) })
  }))
  r.put('/state/:doc', wrap(async (req, res) => {
    const doc = String(req.params.doc)
    if (!DOCS.has(doc) || !req.body || typeof req.body !== 'object' || !('data' in req.body)) {
      res.status(400).json({ error: 'Body must be {data}' })
      return
    }
    await repo.putDoc(USER, doc, (req.body as { data: unknown }).data)
    res.status(204).end()
  }))

  return r
}
