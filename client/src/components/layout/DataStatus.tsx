import { useApp } from '../../store/app'
import { isLiveKey, useExchangeStatus } from '../../services/market'
import { EXCHANGE_LABEL, parseKey } from '../../lib/symbols'

/** LIVE / DEMO indicator for the active chart. Demo data is never presented as live. */
export function DataStatus() {
  const key = useApp((s) => s.slots[s.active].key)
  const ex = parseKey(key).exchange
  const st = useExchangeStatus((s) => s[ex])
  if (!isLiveKey(key)) {
    return (
      <span className="mx-1 hidden items-center gap-1.5 rounded bg-tv-orange/15 px-2 py-1 text-[11px] font-bold tracking-wide text-tv-orange md:flex" data-tip="This chart shows synthetic DEMO DATA generated in your browser. It is not real market data.">
        <span className="h-1.5 w-1.5 rounded-full bg-tv-orange" /> DEMO DATA
      </span>
    )
  }
  const ok = st.state === 'ok'
  const checking = st.state === 'checking' || st.state === 'unknown'
  return (
    <span
      className={`mx-1 hidden items-center gap-1.5 rounded px-2 py-1 text-[11px] font-bold tracking-wide md:flex ${ok ? 'bg-tv-up/12 text-tv-up' : checking ? 'bg-tv-hover text-tv-muted' : 'bg-tv-down/15 text-tv-down'}`}
      data-tip={ok ? `Real-time data from ${EXCHANGE_LABEL[ex]} via WebSocket` : st.message ?? 'Connecting…'}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? 'bg-tv-up' : checking ? 'bg-tv-muted' : 'bg-tv-down'}`} />
      {ok ? `LIVE · ${EXCHANGE_LABEL[ex]}` : checking ? 'CONNECTING' : 'OFFLINE'}
    </span>
  )
}
