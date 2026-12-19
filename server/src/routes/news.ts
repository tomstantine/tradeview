import { Router } from 'express'
import { XMLParser } from 'fast-xml-parser'
import { config } from '../config.js'
import { TtlCache } from '../cache.js'

interface NewsItem {
  title: string
  link: string
  source: string
  published: string
}

const parser = new XMLParser({ ignoreAttributes: false, cdataPropName: '__cdata' })
const cache = new TtlCache<NewsItem[]>(10)

function text(v: unknown): string {
  if (v == null) return ''
  if (typeof v === 'string' || typeof v === 'number') return String(v)
  if (typeof v === 'object' && v && '__cdata' in v) return String((v as { __cdata: unknown }).__cdata)
  if (typeof v === 'object' && v && '#text' in v) return String((v as { '#text': unknown })['#text'])
  return ''
}

async function readFeed(url: string): Promise<NewsItem[]> {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'TickframeNews/1.0' } })
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  const xml = parser.parse(await r.text())
  const channel = xml?.rss?.channel
  const source = text(channel?.title) || new URL(url).hostname
  const items = Array.isArray(channel?.item) ? channel.item : channel?.item ? [channel.item] : []
  return items.slice(0, 30).map((it: Record<string, unknown>) => ({
    title: text(it.title).trim(),
    link: text(it.link).trim(),
    source,
    published: new Date(text(it.pubDate) || Date.now()).toISOString(),
  }))
}

export const newsRouter = Router()

newsRouter.get('/', async (_req, res) => {
  try {
    const items = await cache.get('all', 5 * 60_000, async () => {
      const results = await Promise.allSettled(config.newsFeeds.map(readFeed))
      const ok = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []))
      if (!ok.length) throw new Error('No feed could be read')
      return ok.filter((i) => i.title && /^https?:\/\//.test(i.link)).sort((a, b) => b.published.localeCompare(a.published)).slice(0, 80)
    })
    res.json({ items })
  } catch (e) {
    res.status(502).json({ error: (e as Error).message })
  }
})
