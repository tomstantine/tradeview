import 'dotenv/config'
import path from 'node:path'

export type Exchange = 'binance' | 'binanceus'

export const config = {
  port: Number(process.env.PORT ?? 8787),
  databaseUrl: process.env.DATABASE_URL || '',
  dataFile: path.resolve(process.env.DATA_FILE || './data/store.json'),
  upstream: {
    binance: {
      rest: process.env.BINANCE_REST || 'https://api.binance.com',
      ws: process.env.BINANCE_WS || 'wss://stream.binance.com:9443/stream',
    },
    binanceus: {
      rest: process.env.BINANCEUS_REST || 'https://api.binance.us',
      ws: process.env.BINANCEUS_WS || 'wss://stream.binance.us:9443/stream',
    },
  } satisfies Record<Exchange, { rest: string; ws: string }>,
  newsFeeds: (process.env.NEWS_FEEDS || 'https://www.coindesk.com/arc/outboundfeeds/rss/,https://cointelegraph.com/rss,https://decrypt.co/feed')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  serveClient: (process.env.SERVE_CLIENT ?? 'true') !== 'false',
}
