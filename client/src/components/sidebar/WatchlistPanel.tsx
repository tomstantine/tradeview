import { memo, useRef, useState } from 'react'
import { ChevronDown, Plus, Star, X, MoreHorizontal, Trash2, Pencil, ListPlus } from 'lucide-react'
import { useApp } from '../../store/app'
import { useUi } from '../../store/ui'
import { tickerStore } from '../../services/market'
import { useTickers } from '../../services/market/hooks'
import { fmtPct, fmtPrice, fmtVolume } from '../../lib/format'
import { EXCHANGE_LABEL, parseKey } from '../../lib/symbols'
import type { ExchangeId, SymbolKey } from '../../types'
import { PanelHeader, HeaderBtn } from './RightSidebar'
import { Popover, MenuItem, MenuDivider, MenuTitle } from '../ui/Popover'
import { SymbolDetails } from './SymbolDetails'
import { Empty } from '../ui/Spinner'

const Row = memo(function Row({ k, index, active, fav, version, onDragStart, onDrop }: {
  k: SymbolKey; index: number; active: boolean; fav: boolean; version: number
  onDragStart: (i: number) => void; onDrop: (i: number) => void
}) {
  void version
  const t = tickerStore.get(k)
  const { symbol, exchange } = parseKey(k)
  const up = (t?.change ?? 0) >= 0
  const color = t ? (up ? 'text-tv-up' : 'text-tv-down') : 'text-tv-muted'
  const [over, setOver] = useState(false)
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        onDragStart(index)
      }}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={() => {
        setOver(false)
        onDrop(index)
      }}
      onClick={() => useApp.getState().setSymbol(k)}
      className={`group grid h-[30px] cursor-pointer grid-cols-[minmax(0,1.55fr)_1fr_0.75fr_0.7fr] items-center gap-1 pl-2 pr-1 text-[13px] ${
        active ? 'bg-tv-blue/15' : 'hover:bg-tv-hover'
      } ${over ? 'border-t border-tv-blue' : 'border-t border-transparent'}`}
    >
      <div className="flex min-w-0 items-center gap-1">
        <button
          onClick={(e) => {
            e.stopPropagation()
            useApp.getState().toggleFavorite(k)
          }}
          className={`shrink-0 ${fav ? 'text-[#f7c948]' : 'hidden text-tv-dim group-hover:block'}`}
          aria-label={fav ? 'Remove from favorites' : 'Add to favorites'}
        >
          <Star size={12} fill={fav ? 'currentColor' : 'none'} />
        </button>
        <span className="truncate font-medium" title={`${symbol} · ${EXCHANGE_LABEL[exchange]}`}>{symbol}</span>
        {exchange === 'demo' && <span className="shrink-0 rounded bg-tv-orange/20 px-0.5 text-[8px] font-bold leading-[12px] text-tv-orange">DEMO</span>}
      </div>
      <span key={t?.last} className={`tabular truncate text-right ${t ? '' : 'text-tv-muted'} ${t ? (up ? 'flash-up' : 'flash-down') : ''}`}>{t ? fmtPrice(t.last) : '—'}</span>
      <span className={`tabular truncate text-right ${color}`}>{t ? fmtPct(t.changePct) : '—'}</span>
      <span className="tabular relative truncate text-right text-tv-muted">
        <span className="group-hover:invisible">{t ? fmtVolume(t.quoteVolume) : '—'}</span>
        <button
          onClick={(e) => {
            e.stopPropagation()
            useApp.getState().removeFromWatchlist(k)
          }}
          className="invisible absolute right-0 top-1/2 -translate-y-1/2 rounded p-0.5 text-tv-muted hover:bg-tv-active hover:text-tv-text group-hover:visible"
          aria-label={`Remove ${symbol}`}
          data-tip="Remove from watchlist"
        >
          <X size={14} />
        </button>
      </span>
    </div>
  )
})

export function WatchlistPanel() {
  const watchlists = useApp((s) => s.watchlists)
  const activeId = useApp((s) => s.activeWatchlist)
  const favorites = useApp((s) => s.favorites)
  const current = useApp((s) => s.slots[s.active].key)
  const wl = watchlists.find((w) => w.id === activeId) ?? watchlists[0]
  const keys = wl?.keys ?? []
  const [favOnly, setFavOnly] = useState(false)
  const [menu, setMenu] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [menuAnchor, setMenuAnchor] = useState<HTMLButtonElement | null>(null)
  const dragFrom = useRef<number | null>(null)
  const version = useTickers(keys.map((k) => parseKey(k).exchange as ExchangeId))
  const shown = favOnly ? keys.filter((k) => favorites.includes(k)) : keys
  const app = useApp.getState

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <PanelHeader
        title={
          renaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (renaming && newName.trim()) app().renameWatchlist(renaming, newName.trim())
                setRenaming(null)
              }}
            >
              <input autoFocus className="tf-input h-7 w-[150px]" value={newName} onChange={(e) => setNewName(e.target.value)} onBlur={() => setRenaming(null)} />
            </form>
          ) : (
            <button ref={setMenuAnchor} onClick={() => setMenu(!menu)} className="flex items-center gap-1 rounded px-1 py-0.5 hover:bg-tv-hover">
              {wl?.name ?? 'Watchlist'} <ChevronDown size={14} className="text-tv-muted" />
            </button>
          )
        }
      >
        <HeaderBtn tip="Add symbol" onClick={() => useUi.getState().open({ kind: 'symbol', mode: 'watchlist' })}>
          <Plus size={18} />
        </HeaderBtn>
        <HeaderBtn tip={favOnly ? 'Show all symbols' : 'Show favorites only'} active={favOnly} onClick={() => setFavOnly(!favOnly)}>
          <Star size={16} fill={favOnly ? 'currentColor' : 'none'} />
        </HeaderBtn>
        <HeaderBtn tip="Watchlist menu" onClick={() => setMenu(!menu)}>
          <MoreHorizontal size={18} />
        </HeaderBtn>
      </PanelHeader>

      <Popover anchor={menuAnchor} open={menu} onClose={() => setMenu(false)} className="w-[240px]">
        <MenuTitle>Watchlists</MenuTitle>
        {watchlists.map((w) => (
          <MenuItem key={w.id} label={w.name} hint={String(w.keys.length)} active={w.id === wl?.id} onClick={() => { app().setActiveWatchlist(w.id); setMenu(false) }} />
        ))}
        <MenuDivider />
        <MenuItem icon={<ListPlus size={15} />} label="Create new list" onClick={() => { app().createWatchlist(`List ${watchlists.length + 1}`); setMenu(false) }} />
        {wl && (
          <MenuItem icon={<Pencil size={15} />} label="Rename" onClick={() => { setRenaming(wl.id); setNewName(wl.name); setMenu(false) }} />
        )}
        {wl && (
          <MenuItem icon={<Plus size={15} />} label="Add current symbol" onClick={() => { app().addToWatchlist(current); setMenu(false) }} />
        )}
        {wl && watchlists.length > 1 && (
          <MenuItem icon={<Trash2 size={15} />} label="Delete this list" danger onClick={() => { app().deleteWatchlist(wl.id); setMenu(false) }} />
        )}
      </Popover>

      <div className="grid h-7 shrink-0 grid-cols-[minmax(0,1.55fr)_1fr_0.75fr_0.7fr] items-center gap-1 border-b border-tv-border pl-2 pr-1 text-[11px] text-tv-muted">
        <span>Symbol</span>
        <span className="text-right">Last</span>
        <span className="text-right">Chg%</span>
        <span className="text-right">Vol</span>
      </div>
      <div className="min-h-[120px] flex-1 overflow-y-auto">
        {shown.length === 0 ? (
          <Empty
            title={favOnly ? 'No favorites in this list' : 'This watchlist is empty'}
            text={favOnly ? 'Hover a symbol and click the star to mark it.' : 'Add symbols to follow their live prices.'}
            action={
              !favOnly && (
                <button className="mt-2 h-8 rounded bg-tv-blue px-3 text-[13px] font-medium text-white" onClick={() => useUi.getState().open({ kind: 'symbol', mode: 'watchlist' })}>
                  Add symbol
                </button>
              )
            }
          />
        ) : (
          shown.map((k) => (
            <Row
              key={k}
              k={k}
              index={keys.indexOf(k)}
              active={k === current}
              fav={favorites.includes(k)}
              version={version}
              onDragStart={(i) => (dragFrom.current = i)}
              onDrop={(i) => {
                if (dragFrom.current != null && dragFrom.current !== i) app().moveInWatchlist(dragFrom.current, i)
                dragFrom.current = null
              }}
            />
          ))
        )}
      </div>
      <div className="max-h-[48%] shrink-0 overflow-y-auto border-t border-tv-border">
        <SymbolDetails />
      </div>
    </div>
  )
}
