import type { ReactNode, Ref } from 'react'
import { useState } from 'react'
import {
  AlarmClock, BarChart3, Camera, CandlestickChart, ChevronDown, Cloud, CloudOff, Columns2, Grid2x2, Keyboard, LayoutTemplate,
  LineChart, Maximize, Minimize, Redo2, Rewind, Rows2, Save, Search, Settings, Square, Trash2, Undo2, User, AreaChart, PanelsTopLeft,
} from 'lucide-react'
import type { ChartType, LayoutId } from '../../types'
import { FAVORITE_TFS, TIMEFRAMES, TF_BY_ID } from '../../lib/timeframes'
import { LAYOUT_COUNT, useApp } from '../../store/app'
import { useUi } from '../../store/ui'
import { Popover, MenuDivider, MenuItem, MenuTitle } from '../ui/Popover'
import { parseKey } from '../../lib/symbols'
import { controllers } from '../../chart/registry'
import { toast } from '../../store/toast'
import { useTrading } from '../../store/trading'
import { DataStatus } from './DataStatus'
import { useSyncState } from '../../services/sync'

const CHART_TYPES: { id: ChartType; label: string; icon: ReactNode }[] = [
  { id: 'bars', label: 'Bars', icon: <BarsIcon /> },
  { id: 'candles', label: 'Candles', icon: <CandlestickChart size={18} /> },
  { id: 'hollow', label: 'Hollow candles', icon: <HollowIcon /> },
  { id: 'heikin', label: 'Heikin Ashi', icon: <CandlestickChart size={18} strokeWidth={1.25} /> },
  { id: 'line', label: 'Line', icon: <LineChart size={18} /> },
  { id: 'area', label: 'Area', icon: <AreaChart size={18} /> },
]

const LAYOUTS: { id: LayoutId; label: string; icon: ReactNode }[] = [
  { id: '1', label: '1 chart', icon: <Square size={16} /> },
  { id: '2v', label: '2 charts, side by side', icon: <Columns2 size={16} /> },
  { id: '2h', label: '2 charts, stacked', icon: <Rows2 size={16} /> },
  { id: '3', label: '3 charts', icon: <PanelsTopLeft size={16} /> },
  { id: '4', label: '4 charts', icon: <Grid2x2 size={16} /> },
]

function BarsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M5 3v12M3 6h2M5 12h2M12 2v12M10 4h2M12 10h2" />
    </svg>
  )
}

function HollowIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4">
      <path d="M5 2v3M5 13v3M13 3v2M13 12v3" />
      <rect x="3" y="5" width="4" height="8" rx=".5" />
      <rect x="11" y="5" width="4" height="7" rx=".5" fill="currentColor" />
    </svg>
  )
}

export function Logo() {
  return (
    <div className="flex items-center gap-2 pl-2 pr-3" data-tip="Tickframe">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-label="Tickframe logo">
        <rect width="32" height="32" rx="7" fill="#2962ff" />
        <path d="M9 7v18M16 10v14M23 6v16" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        <rect x="6.5" y="11" width="5" height="9" rx="1" fill="#fff" />
        <rect x="13.5" y="13" width="5" height="6" rx="1" fill="#0b1a4a" stroke="#fff" strokeWidth="1.5" />
        <rect x="20.5" y="9" width="5" height="8" rx="1" fill="#fff" />
      </svg>
      <span className="hidden text-[15px] font-semibold tracking-tight text-tv-text xl:inline">Tickframe</span>
    </div>
  )
}

function Divider() {
  return <div className="mx-1 h-6 w-px shrink-0 bg-tv-border" />
}

function TBtn({ children, tip, onClick, active, className = '', btnRef, disabled }: {
  children: ReactNode; tip?: string; onClick?: () => void; active?: boolean; className?: string; btnRef?: Ref<HTMLButtonElement>; disabled?: boolean
}) {
  return (
    <button
      ref={btnRef}
      data-tip={tip}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-[34px] shrink-0 items-center gap-1.5 rounded px-2 text-[14px] transition-colors disabled:opacity-35 ${
        active ? 'text-[#5b8cff]' : 'text-tv-text hover:bg-tv-hover'
      } ${className}`}
    >
      {children}
    </button>
  )
}

export function TopBar() {
  const slot = useApp((s) => s.slots[s.active])
  const active = useApp((s) => s.active)
  const layout = useApp((s) => s.layout)
  const sync = useApp((s) => s.sync)
  const canUndo = useApp((s) => s.past.length > 0)
  const canRedo = useApp((s) => s.future.length > 0)
  const templates = useApp((s) => s.templates)
  const profileName = useApp((s) => s.profileName)
  const open = useUi((s) => s.open)
  const replay = useUi((s) => s.replay)
  const syncState = useSyncState()
  const [menu, setMenu] = useState<null | 'tf' | 'type' | 'tpl' | 'layout' | 'save' | 'profile'>(null)
  const [saveName, setSaveName] = useState('')
  const [tplName, setTplName] = useState('')
  const [fs, setFs] = useState(!!document.fullscreenElement)
  const [anchors, setAnchors] = useState<Record<string, HTMLButtonElement | null>>({})
  const anchorRef = (k: string) => (el: HTMLButtonElement | null) => {
    if (el && anchors[k] !== el) setAnchors((a) => ({ ...a, [k]: el }))
  }
  const close = () => setMenu(null)
  const app = useApp.getState
  const { symbol } = parseKey(slot.key)
  const tfs = FAVORITE_TFS.includes(slot.timeframe) ? FAVORITE_TFS : [...FAVORITE_TFS, slot.timeframe]
  const chartType = CHART_TYPES.find((c) => c.id === slot.chartType) ?? CHART_TYPES[1]

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
      setFs(!!document.fullscreenElement)
    } catch {
      toast('Fullscreen is not available in this browser context', 'error')
    }
  }

  const screenshot = () => {
    const c = controllers.get(active)
    if (!c) return
    const canvas = c.takeScreenshot()
    canvas.toBlob((blob) => {
      if (!blob) return
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `${symbol}_${slot.timeframe}_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      toast('Chart image downloaded', 'success')
    })
  }

  const startReplay = () => {
    const c = controllers.get(active)
    if (!c) return
    if (replay) {
      controllers.get(replay.slot)?.setReplay(null)
      useUi.getState().setReplay(null)
      return
    }
    c.startReplayPick()
    useUi.getState().setReplay({ slot: active, phase: 'pick', playing: false, speed: 1 })
  }

  return (
    <header className="flex h-[38px] shrink-0 items-center border-b border-tv-border bg-tv-bg pr-1">
      <Logo />
      <div className="flex min-w-0 flex-1 items-center overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
        <TBtn tip="Symbol search" onClick={() => open({ kind: 'symbol', mode: 'chart' })} className="min-w-[110px] font-semibold">
          <Search size={16} className="text-tv-muted" />
          <span>{symbol}</span>
        </TBtn>
        <Divider />
        {tfs.map((tf) => (
          <TBtn key={tf} active={slot.timeframe === tf} onClick={() => app().setTimeframe(tf)} className="px-1.5 text-[13px]" tip={`${TF_BY_ID[tf].label} interval`}>
            {TF_BY_ID[tf].label}
          </TBtn>
        ))}
        <TBtn btnRef={anchorRef('tf')} tip="All intervals" onClick={() => setMenu(menu === 'tf' ? null : 'tf')} className="px-1">
          <ChevronDown size={14} />
        </TBtn>
        <Divider />
        <TBtn btnRef={anchorRef('type')} tip={`Chart type: ${chartType.label}`} onClick={() => setMenu(menu === 'type' ? null : 'type')}>
          {chartType.icon}
        </TBtn>
        <Divider />
        <TBtn tip="Indicators, metrics & strategies (/)" onClick={() => open({ kind: 'indicators' })}>
          <span className="font-serif text-[15px] italic">fx</span>
          <span className="hidden text-[13px] lg:inline">Indicators</span>
        </TBtn>
        <TBtn btnRef={anchorRef('tpl')} tip="Indicator templates" onClick={() => setMenu(menu === 'tpl' ? null : 'tpl')}>
          <LayoutTemplate size={18} />
        </TBtn>
        <Divider />
        <TBtn tip="Create alert (Alt+A)" onClick={() => open({ kind: 'alert', alert: { key: slot.key } })}>
          <AlarmClock size={18} />
          <span className="hidden text-[13px] lg:inline">Alert</span>
        </TBtn>
        <TBtn tip={replay ? 'Exit bar replay' : 'Bar replay'} onClick={startReplay} active={!!replay}>
          <Rewind size={18} />
          <span className="hidden text-[13px] lg:inline">Replay</span>
        </TBtn>
        <Divider />
        <TBtn tip="Undo (Ctrl+Z)" onClick={() => app().undo()} disabled={!canUndo}>
          <Undo2 size={18} />
        </TBtn>
        <TBtn tip="Redo (Ctrl+Y)" onClick={() => app().redo()} disabled={!canRedo}>
          <Redo2 size={18} />
        </TBtn>
      </div>

      <div className="flex shrink-0 items-center">
        <DataStatus />
        <Divider />
        <TBtn btnRef={anchorRef('layout')} tip="Chart layout & sync" onClick={() => setMenu(menu === 'layout' ? null : 'layout')}>
          {LAYOUTS.find((l) => l.id === layout)?.icon}
          <ChevronDown size={12} className="text-tv-muted" />
        </TBtn>
        <TBtn btnRef={anchorRef('save')} tip={syncState === 'server' ? 'Save layout (synced to server)' : 'Save layout (stored in this browser)'} onClick={() => setMenu(menu === 'save' ? null : 'save')}>
          {syncState === 'server' ? <Cloud size={17} /> : <CloudOff size={17} />}
          <span className="hidden text-[13px] lg:inline">Save</span>
          <ChevronDown size={12} className="text-tv-muted" />
        </TBtn>
        <TBtn tip="Chart settings" onClick={() => open({ kind: 'settings' })} className="hidden sm:flex">
          <Settings size={18} />
        </TBtn>
        <TBtn tip="Take a snapshot" onClick={screenshot} className="hidden sm:flex">
          <Camera size={18} />
        </TBtn>
        <TBtn tip={fs ? 'Exit fullscreen' : 'Fullscreen (Shift+F)'} onClick={toggleFullscreen} className="hidden sm:flex">
          {fs ? <Minimize size={18} /> : <Maximize size={18} />}
        </TBtn>
        <TBtn btnRef={anchorRef('profile')} tip="Profile" onClick={() => setMenu(menu === 'profile' ? null : 'profile')}>
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-[#2962ff] to-[#7e57c2] text-[12px] font-bold text-white">
            {profileName.slice(0, 1).toUpperCase() || <User size={14} />}
          </span>
        </TBtn>
      </div>

      <Popover anchor={anchors.tf ?? null} open={menu === 'tf'} onClose={close} className="w-[200px]">
        {(['minutes', 'hours', 'days'] as const).map((g) => (
          <div key={g}>
            <MenuTitle>{g}</MenuTitle>
            {TIMEFRAMES.filter((t) => t.group === g).map((t) => (
              <MenuItem
                key={t.id}
                label={t.label}
                active={slot.timeframe === t.id}
                hint={t.factor > 1 ? `built from ${t.source}` : undefined}
                onClick={() => {
                  app().setTimeframe(t.id)
                  close()
                }}
              />
            ))}
          </div>
        ))}
      </Popover>

      <Popover anchor={anchors.type ?? null} open={menu === 'type'} onClose={close}>
        {CHART_TYPES.map((c) => (
          <MenuItem
            key={c.id}
            icon={c.icon}
            label={c.label}
            active={slot.chartType === c.id}
            onClick={() => {
              app().setChartType(c.id)
              close()
            }}
          />
        ))}
      </Popover>

      <Popover anchor={anchors.tpl ?? null} open={menu === 'tpl'} onClose={close} className="w-[260px]">
        <MenuTitle>Save current indicators</MenuTitle>
        <form
          className="flex gap-1 px-3 pb-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!tplName.trim()) return
            app().saveTemplate(tplName.trim())
            toast(`Template "${tplName.trim()}" saved`, 'success')
            setTplName('')
          }}
        >
          <input className="tf-input min-w-0 flex-1" placeholder="Template name" value={tplName} onChange={(e) => setTplName(e.target.value)} />
          <button className="rounded bg-tv-blue px-2 text-[12px] font-medium text-white" type="submit">
            Save
          </button>
        </form>
        <MenuDivider />
        <MenuTitle>Apply template</MenuTitle>
        {templates.length === 0 && <div className="px-3 py-2 text-[12px] text-tv-muted">No templates yet. Add indicators, then save them here.</div>}
        {templates.map((t) => (
          <div key={t.id} className="group flex items-center hover:bg-tv-hover">
            <button
              className="h-8 flex-1 truncate px-3 text-left text-[13px]"
              onClick={() => {
                app().applyTemplate(t.id)
                close()
              }}
            >
              {t.name} <span className="text-tv-muted">· {t.indicators.length}</span>
            </button>
            <button className="mr-2 hidden text-tv-muted hover:text-tv-down group-hover:block" onClick={() => app().deleteTemplate(t.id)} aria-label="Delete template">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </Popover>

      <Popover anchor={anchors.layout ?? null} open={menu === 'layout'} onClose={close} placement="bottom-end" className="w-[240px]">
        <MenuTitle>Layout</MenuTitle>
        <div className="grid grid-cols-5 gap-1 px-3 pb-2">
          {LAYOUTS.map((l) => (
            <button
              key={l.id}
              data-tip={l.label}
              onClick={() => app().setLayout(l.id)}
              className={`flex h-8 items-center justify-center rounded border ${layout === l.id ? 'border-tv-blue text-[#5b8cff]' : 'border-tv-border hover:bg-tv-hover'}`}
            >
              {l.icon}
            </button>
          ))}
        </div>
        <MenuDivider />
        <MenuTitle>Sync in layout</MenuTitle>
        {(
          [
            ['symbol', 'Symbol'],
            ['interval', 'Interval'],
            ['crosshair', 'Crosshair'],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="flex h-8 cursor-pointer items-center gap-2 px-3 text-[13px] hover:bg-tv-hover">
            <input type="checkbox" checked={sync[k]} onChange={(e) => app().setSync({ [k]: e.target.checked })} className="accent-tv-blue" />
            {label}
          </label>
        ))}
        <div className="px-3 pb-2 pt-1 text-[11px] text-tv-muted">{LAYOUT_COUNT[layout] > 1 ? 'Click a chart to make it active.' : 'Pick a multi-chart layout to compare symbols or timeframes.'}</div>
      </Popover>

      <Popover anchor={anchors.save ?? null} open={menu === 'save'} onClose={close} placement="bottom-end" className="w-[270px]">
        <MenuTitle>Save layout as</MenuTitle>
        <form
          className="flex gap-1 px-3 pb-2"
          onSubmit={(e) => {
            e.preventDefault()
            const name = saveName.trim() || `${symbol} ${TF_BY_ID[slot.timeframe].label}`
            app().saveLayout(name)
            toast(`Layout "${name}" saved${syncState === 'server' ? ' to the server' : ' in this browser'}`, 'success')
            setSaveName('')
            close()
          }}
        >
          <input className="tf-input min-w-0 flex-1" placeholder={`${symbol} ${TF_BY_ID[slot.timeframe].label}`} value={saveName} onChange={(e) => setSaveName(e.target.value)} />
          <button className="rounded bg-tv-blue px-2 text-[12px] font-medium text-white" type="submit">
            <Save size={14} />
          </button>
        </form>
        <MenuDivider />
        <MenuItem
          label="Open saved layouts…"
          onClick={() => {
            open({ kind: 'layouts' })
            close()
          }}
        />
        <div className="px-3 pb-2 pt-1 text-[11px] text-tv-muted">
          Drawings, indicators and settings auto-save {syncState === 'server' ? 'to the Tickframe server.' : 'in this browser. Start the server to sync them to PostgreSQL.'}
        </div>
      </Popover>

      <Popover anchor={anchors.profile ?? null} open={menu === 'profile'} onClose={close} placement="bottom-end" className="w-[260px]">
        <div className="px-3 py-2">
          <div className="mb-1 text-[11px] text-tv-muted">Display name</div>
          <input className="tf-input w-full" value={profileName} onChange={(e) => app().setProfileName(e.target.value)} />
        </div>
        <MenuDivider />
        <MenuItem icon={<Keyboard size={15} />} label="Keyboard shortcuts" hint="?" onClick={() => { open({ kind: 'shortcuts' }); close() }} />
        <MenuItem icon={<Settings size={15} />} label="Chart settings" onClick={() => { open({ kind: 'settings' }); close() }} />
        <MenuItem
          icon={<BarChart3 size={15} />}
          label="Reset paper trading account"
          onClick={() => {
            useTrading.getState().reset()
            toast('Paper account reset to 100,000 USD', 'success')
            close()
          }}
        />
        <MenuDivider />
        <div className="px-3 py-2 text-[11px] leading-relaxed text-tv-muted">
          Local profile, no sign-in. Paper trading only: no real orders are sent to any exchange.
        </div>
      </Popover>
    </header>
  )
}
