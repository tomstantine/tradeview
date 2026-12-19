import { useEffect, useState } from 'react'
import { ExternalLink, Newspaper, RefreshCw } from 'lucide-react'
import { apiGet, backendAvailable } from '../../services/api'
import { useApp } from '../../store/app'
import { parseKey, splitPair } from '../../lib/symbols'
import { PanelHeader, HeaderBtn } from './RightSidebar'
import { Empty, Spinner } from '../ui/Spinner'

interface NewsItem {
  title: string
  link: string
  source: string
  published: string
}

function ago(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (!isFinite(s)) return ''
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}

export function NewsPanel() {
  const key = useApp((s) => s.slots[s.active].key)
  const base = splitPair(parseKey(key).symbol).base
  const [items, setItems] = useState<NewsItem[] | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'nobackend' | 'error'>('loading')
  const [onlySymbol, setOnlySymbol] = useState(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    setState('loading')
    backendAvailable().then(async (ok) => {
      if (!alive) return
      if (!ok) {
        setState('nobackend')
        return
      }
      try {
        const r = await apiGet<{ items: NewsItem[] }>('/news')
        if (!alive) return
        setItems(r?.items ?? [])
        setState('ok')
      } catch {
        if (alive) setState('error')
      }
    })
    return () => {
      alive = false
    }
  }, [tick])

  const shown = (items ?? []).filter((i) => !onlySymbol || i.title.toUpperCase().includes(base.toUpperCase()))

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader title="News">
        <HeaderBtn tip="Refresh" onClick={() => setTick((t) => t + 1)}>
          <RefreshCw size={15} />
        </HeaderBtn>
      </PanelHeader>
      {state === 'ok' && (
        <label className="flex items-center gap-2 border-b border-tv-border px-3 py-2 text-[12px] text-tv-muted">
          <input type="checkbox" className="accent-tv-blue" checked={onlySymbol} onChange={(e) => setOnlySymbol(e.target.checked)} /> Only headlines mentioning {base}
        </label>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {state === 'loading' && (
          <div className="flex h-32 items-center justify-center">
            <Spinner size={22} />
          </div>
        )}
        {state === 'nobackend' && (
          <Empty icon={<Newspaper size={32} />} title="News needs the Tickframe server" text="Headlines come from public RSS feeds that browsers cannot read directly. Run the server (npm run dev in server/) to load them." />
        )}
        {state === 'error' && <Empty icon={<Newspaper size={32} />} title="Could not load news" text="The server could not reach the news feeds. Try again later." />}
        {state === 'ok' && shown.length === 0 && <Empty icon={<Newspaper size={32} />} title="No headlines" text={onlySymbol ? `No recent headlines mention ${base}.` : 'The feeds returned nothing.'} />}
        {state === 'ok' &&
          shown.map((n) => (
            <a key={n.link} href={n.link} target="_blank" rel="noreferrer noopener" className="group block border-b border-tv-border px-3 py-2.5 hover:bg-tv-hover">
              <div className="mb-1 flex items-center gap-2 text-[11px] text-tv-muted">
                <span>{n.source}</span>
                <span>·</span>
                <span>{ago(n.published)}</span>
                <ExternalLink size={11} className="ml-auto opacity-0 group-hover:opacity-100" />
              </div>
              <div className="text-[13px] leading-snug text-tv-text">{n.title}</div>
            </a>
          ))}
      </div>
    </div>
  )
}
