import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type {
  ChartSettings, ChartSlot, ChartType, Drawing, DrawingStyle, DrawingType, IndicatorInstance,
  LayoutId, SymbolKey, TimeframeId, ToolId,
} from '../types'
import { createIndicator, normalizeIndicator } from '../indicators/registry'
import { uid } from '../lib/id'

export type RightPanel = 'watchlist' | 'details' | 'overview' | 'news' | 'alerts' | null
export type BottomTab = 'watchlist' | 'alerts' | 'history' | 'orders' | 'positions' | 'strategy' | 'script'

export interface Watchlist {
  id: string
  name: string
  keys: SymbolKey[]
}

export interface Template {
  id: string
  name: string
  indicators: IndicatorInstance[]
}

export interface SavedLayout {
  id: string
  name: string
  savedAt: number
  layout: LayoutId
  slots: ChartSlot[]
}

interface Snapshot {
  drawings: Record<SymbolKey, Drawing[]>
  indicators: IndicatorInstance[][]
}

export const DEFAULT_SETTINGS: ChartSettings = {
  upColor: '#089981',
  downColor: '#f23645',
  wickUp: '#089981',
  wickDown: '#f23645',
  background: '#131722',
  gridVisible: true,
  gridColor: 'rgba(42,46,57,0.6)',
  showVolume: true,
  priceScaleMode: 'normal',
  sessionBreaks: false,
  prevDayHighLow: false,
  dailyOpen: false,
  showCountdown: true,
  watermark: true,
}

export const DEFAULT_STYLE: DrawingStyle = {
  color: '#2962ff',
  lineWidth: 2,
  lineStyle: 'solid',
  fill: 'rgba(41,98,255,0.15)',
  text: '',
  fontSize: 14,
}

const STYLE_OVERRIDES: Partial<Record<DrawingType, Partial<DrawingStyle>>> = {
  fib: { color: '#787b86', lineWidth: 1 },
  fibext: { color: '#787b86', lineWidth: 1 },
  rect: { color: '#9c27b0', fill: 'rgba(156,39,176,0.15)' },
  ellipse: { color: '#ff9800', fill: 'rgba(255,152,0,0.12)' },
  brush: { color: '#f23645', lineWidth: 2 },
  highlighter: { color: '#ffeb3b', lineWidth: 16 },
  arrowmarker: { color: '#2962ff', fill: '#2962ff' },
  arrowup: { color: '#089981', fill: '#089981' },
  arrowdown: { color: '#f23645', fill: '#f23645' },
  rotrect: { color: '#9c27b0', fill: 'rgba(156,39,176,0.15)' },
  circle: { color: '#ff9800', fill: 'rgba(255,152,0,0.12)' },
  polyline: { fill: 'rgba(41,98,255,0.12)' },
  triangle: { color: '#089981', fill: 'rgba(8,153,129,0.15)' },
  arc: { color: '#9c27b0', fill: 'rgba(156,39,176,0.15)' },
  text: { color: '#d1d4dc', text: 'Text' },
  hline: { color: '#ff9800', lineWidth: 1 },
  vline: { color: '#ff9800', lineWidth: 1 },
  channel: { fill: 'rgba(41,98,255,0.08)' },
  measure: { color: '#2962ff', fill: 'rgba(41,98,255,0.2)' },
  pricerange: { color: '#2962ff', fill: 'rgba(41,98,255,0.2)' },
}

export function defaultStyle(type: DrawingType): DrawingStyle {
  return { ...DEFAULT_STYLE, ...STYLE_OVERRIDES[type] }
}

function newSlot(key: SymbolKey, timeframe: TimeframeId): ChartSlot {
  return { key, timeframe, chartType: 'candles', indicators: [] }
}

interface AppState {
  layout: LayoutId
  slots: ChartSlot[]
  active: number
  sync: { symbol: boolean; interval: boolean; crosshair: boolean }
  tool: ToolId
  magnet: boolean
  drawingsLocked: boolean
  drawingsHidden: boolean
  keepDrawing: boolean
  /** Starred drawing tools, shown in the floating favorites toolbar. */
  favoriteTools: ToolId[]
  /** Favorites toolbar position inside the chart area (px from top-left); null = default spot. */
  favBarPos: { x: number; y: number } | null
  drawings: Record<SymbolKey, Drawing[]>
  selectedDrawing: string | null
  watchlists: Watchlist[]
  activeWatchlist: string
  favorites: SymbolKey[]
  rightPanel: RightPanel
  bottomOpen: boolean
  bottomTab: BottomTab
  bottomHeight: number
  settings: ChartSettings
  templates: Template[]
  savedLayouts: SavedLayout[]
  profileName: string
  /** Whether first-run data source selection has happened. */
  initialized: boolean
  past: Snapshot[]
  future: Snapshot[]

  // chart slots
  setLayout: (l: LayoutId) => void
  setActive: (i: number) => void
  setSymbol: (key: SymbolKey, slot?: number) => void
  setTimeframe: (tf: TimeframeId, slot?: number) => void
  setChartType: (t: ChartType, slot?: number) => void
  setSync: (s: Partial<AppState['sync']>) => void
  // indicators
  addIndicator: (type: string, slot?: number) => void
  updateIndicator: (id: string, patch: Partial<IndicatorInstance>, slot?: number) => void
  removeIndicator: (id: string, slot?: number) => void
  setIndicators: (list: IndicatorInstance[], slot?: number) => void
  // drawings
  setTool: (t: ToolId) => void
  toggleFavoriteTool: (t: ToolId) => void
  setFavBarPos: (p: { x: number; y: number } | null) => void
  toggle: (k: 'magnet' | 'drawingsLocked' | 'drawingsHidden' | 'keepDrawing') => void
  addDrawing: (key: SymbolKey, d: Drawing) => void
  updateDrawing: (key: SymbolKey, id: string, patch: Partial<Drawing>, record?: boolean) => void
  removeDrawing: (key: SymbolKey, id: string) => void
  clearDrawings: (key: SymbolKey) => void
  selectDrawing: (id: string | null) => void
  /** Saves the current state to the undo history (call before a continuous edit). */
  checkpoint: () => void
  undo: () => void
  redo: () => void
  // watchlists
  addToWatchlist: (key: SymbolKey) => void
  removeFromWatchlist: (key: SymbolKey) => void
  moveInWatchlist: (from: number, to: number) => void
  createWatchlist: (name: string) => void
  renameWatchlist: (id: string, name: string) => void
  deleteWatchlist: (id: string) => void
  setActiveWatchlist: (id: string) => void
  toggleFavorite: (key: SymbolKey) => void
  // panels & settings
  setRightPanel: (p: RightPanel) => void
  setBottom: (p: Partial<Pick<AppState, 'bottomOpen' | 'bottomTab' | 'bottomHeight'>>) => void
  setSettings: (s: Partial<ChartSettings>) => void
  setProfileName: (n: string) => void
  // templates & layouts
  saveTemplate: (name: string) => void
  applyTemplate: (id: string) => void
  deleteTemplate: (id: string) => void
  saveLayout: (name: string) => SavedLayout
  loadLayout: (l: SavedLayout) => void
  deleteLayout: (id: string) => void
  setSavedLayouts: (l: SavedLayout[]) => void
  initDefaults: (exchange: 'binance' | 'binanceus' | 'demo') => void
}

const HISTORY_LIMIT = 100

export const LAYOUT_COUNT: Record<LayoutId, number> = { '1': 1, '2v': 2, '2h': 2, '3': 3, '4': 4 }

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      const snapshot = (): Snapshot => ({ drawings: get().drawings, indicators: get().slots.map((s) => s.indicators) })
      const record = () => set((s) => ({ past: [...s.past.slice(-HISTORY_LIMIT + 1), snapshot()], future: [] }))
      const slotIndex = (slot?: number) => slot ?? get().active
      const targets = (slot: number, flag: boolean) => {
        const n = LAYOUT_COUNT[get().layout]
        return flag ? Array.from({ length: n }, (_, i) => i) : [slot]
      }
      const patchSlots = (idx: number[], fn: (s: ChartSlot) => ChartSlot) =>
        set((s) => ({ slots: s.slots.map((sl, i) => (idx.includes(i) ? fn(sl) : sl)) }))

      return {
        layout: '1',
        slots: [newSlot('binance:BTCUSDT', '1h'), newSlot('binance:ETHUSDT', '1h'), newSlot('binance:SOLUSDT', '1h'), newSlot('binance:BNBUSDT', '1h')],
        active: 0,
        sync: { symbol: false, interval: false, crosshair: true },
        tool: 'cross',
        magnet: false,
        drawingsLocked: false,
        drawingsHidden: false,
        keepDrawing: false,
        favoriteTools: ['path', 'arrowmarker', 'arrow'],
        favBarPos: null,
        drawings: {},
        selectedDrawing: null,
        watchlists: [],
        activeWatchlist: '',
        favorites: [],
        rightPanel: 'watchlist',
        bottomOpen: false,
        bottomTab: 'positions',
        bottomHeight: 260,
        settings: DEFAULT_SETTINGS,
        templates: [],
        savedLayouts: [],
        profileName: 'Trader',
        initialized: false,
        past: [],
        future: [],

        setLayout: (layout) => set((s) => ({ layout, active: Math.min(s.active, LAYOUT_COUNT[layout] - 1) })),
        setActive: (active) => set({ active }),
        setSymbol: (key, slot) => patchSlots(targets(slotIndex(slot), get().sync.symbol), (s) => ({ ...s, key })),
        setTimeframe: (timeframe, slot) => patchSlots(targets(slotIndex(slot), get().sync.interval), (s) => ({ ...s, timeframe })),
        setChartType: (chartType, slot) => patchSlots([slotIndex(slot)], (s) => ({ ...s, chartType })),
        setSync: (p) => set((s) => ({ sync: { ...s.sync, ...p } })),

        addIndicator: (type, slot) => {
          record()
          patchSlots([slotIndex(slot)], (s) => ({ ...s, indicators: [...s.indicators, createIndicator(type)] }))
        },
        updateIndicator: (id, patch, slot) => {
          record()
          patchSlots([slotIndex(slot)], (s) => ({ ...s, indicators: s.indicators.map((i) => (i.id === id ? { ...i, ...patch } : i)) }))
        },
        removeIndicator: (id, slot) => {
          record()
          patchSlots([slotIndex(slot)], (s) => ({ ...s, indicators: s.indicators.filter((i) => i.id !== id) }))
        },
        setIndicators: (list, slot) => {
          record()
          patchSlots([slotIndex(slot)], (s) => ({ ...s, indicators: list }))
        },

        setTool: (tool) => set({ tool, selectedDrawing: tool === 'cross' || tool === 'cursor' ? get().selectedDrawing : null }),
        toggleFavoriteTool: (t) => set((s) => ({ favoriteTools: s.favoriteTools.includes(t) ? s.favoriteTools.filter((x) => x !== t) : [...s.favoriteTools, t] })),
        setFavBarPos: (favBarPos) => set({ favBarPos }),
        toggle: (k) => set((s) => ({ [k]: !s[k] }) as Partial<AppState>),
        addDrawing: (key, d) => {
          record()
          set((s) => ({ drawings: { ...s.drawings, [key]: [...(s.drawings[key] ?? []), d] } }))
        },
        updateDrawing: (key, id, patch, rec = true) => {
          if (rec) record()
          set((s) => ({ drawings: { ...s.drawings, [key]: (s.drawings[key] ?? []).map((d) => (d.id === id ? { ...d, ...patch } : d)) } }))
        },
        removeDrawing: (key, id) => {
          record()
          set((s) => ({
            drawings: { ...s.drawings, [key]: (s.drawings[key] ?? []).filter((d) => d.id !== id) },
            selectedDrawing: s.selectedDrawing === id ? null : s.selectedDrawing,
          }))
        },
        clearDrawings: (key) => {
          if (!(get().drawings[key]?.length)) return
          record()
          set((s) => ({ drawings: { ...s.drawings, [key]: [] }, selectedDrawing: null }))
        },
        selectDrawing: (selectedDrawing) => set({ selectedDrawing }),
        checkpoint: record,
        undo: () => {
          const { past } = get()
          if (!past.length) return
          const prev = past[past.length - 1]
          const cur = snapshot()
          set((s) => ({
            past: s.past.slice(0, -1),
            future: [...s.future, cur],
            drawings: prev.drawings,
            slots: s.slots.map((sl, i) => ({ ...sl, indicators: prev.indicators[i] ?? sl.indicators })),
            selectedDrawing: null,
          }))
        },
        redo: () => {
          const { future } = get()
          if (!future.length) return
          const next = future[future.length - 1]
          const cur = snapshot()
          set((s) => ({
            future: s.future.slice(0, -1),
            past: [...s.past, cur],
            drawings: next.drawings,
            slots: s.slots.map((sl, i) => ({ ...sl, indicators: next.indicators[i] ?? sl.indicators })),
            selectedDrawing: null,
          }))
        },

        addToWatchlist: (key) =>
          set((s) => ({
            watchlists: s.watchlists.map((w) => (w.id === s.activeWatchlist && !w.keys.includes(key) ? { ...w, keys: [...w.keys, key] } : w)),
          })),
        removeFromWatchlist: (key) =>
          set((s) => ({ watchlists: s.watchlists.map((w) => (w.id === s.activeWatchlist ? { ...w, keys: w.keys.filter((k) => k !== key) } : w)) })),
        moveInWatchlist: (from, to) =>
          set((s) => ({
            watchlists: s.watchlists.map((w) => {
              if (w.id !== s.activeWatchlist) return w
              const keys = [...w.keys]
              const [m] = keys.splice(from, 1)
              keys.splice(to, 0, m)
              return { ...w, keys }
            }),
          })),
        createWatchlist: (name) => {
          const id = uid('wl_')
          set((s) => ({ watchlists: [...s.watchlists, { id, name, keys: [] }], activeWatchlist: id }))
        },
        renameWatchlist: (id, name) => set((s) => ({ watchlists: s.watchlists.map((w) => (w.id === id ? { ...w, name } : w)) })),
        deleteWatchlist: (id) =>
          set((s) => {
            if (s.watchlists.length <= 1) return {}
            const watchlists = s.watchlists.filter((w) => w.id !== id)
            return { watchlists, activeWatchlist: s.activeWatchlist === id ? watchlists[0].id : s.activeWatchlist }
          }),
        setActiveWatchlist: (activeWatchlist) => set({ activeWatchlist }),
        toggleFavorite: (key) =>
          set((s) => ({ favorites: s.favorites.includes(key) ? s.favorites.filter((k) => k !== key) : [...s.favorites, key] })),

        setRightPanel: (rightPanel) => set((s) => ({ rightPanel: s.rightPanel === rightPanel ? null : rightPanel })),
        setBottom: (p) => set(p),
        setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
        setProfileName: (profileName) => set({ profileName }),

        saveTemplate: (name) => {
          const ind = get().slots[get().active].indicators
          set((s) => ({ templates: [...s.templates, { id: uid('tpl_'), name, indicators: ind.map((i) => ({ ...i })) }] }))
        },
        applyTemplate: (id) => {
          const t = get().templates.find((x) => x.id === id)
          if (!t) return
          get().setIndicators(t.indicators.map((i) => normalizeIndicator({ ...i, id: uid('ind_') })))
        },
        deleteTemplate: (id) => set((s) => ({ templates: s.templates.filter((t) => t.id !== id) })),
        saveLayout: (name) => {
          const existing = get().savedLayouts.find((l) => l.name === name)
          const l: SavedLayout = { id: existing?.id ?? uid('lay_'), name, savedAt: Date.now(), layout: get().layout, slots: get().slots }
          set((s) => ({ savedLayouts: [...s.savedLayouts.filter((x) => x.id !== l.id), l] }))
          return l
        },
        loadLayout: (l) => {
          record()
          set({ layout: l.layout, slots: l.slots.map((s) => ({ ...s, indicators: s.indicators.map(normalizeIndicator) })), active: 0 })
        },
        deleteLayout: (id) => set((s) => ({ savedLayouts: s.savedLayouts.filter((l) => l.id !== id) })),
        setSavedLayouts: (savedLayouts) => set({ savedLayouts }),
        initDefaults: (ex) => {
          const syms =
            ex === 'demo'
              ? ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'AAPL', 'NVDA', 'EURUSD', 'XAUUSD', 'SPX']
              : ex === 'binanceus'
                ? ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'LTCUSDT']
                : ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'AVAXUSDT', 'LINKUSDT', 'LTCUSDT', 'TRXUSDT', 'DOTUSDT']
          const keys = syms.map((s) => `${ex}:${s}`)
          const id = uid('wl_')
          const ema = createIndicator('ema')
          set({
            initialized: true,
            watchlists: [{ id, name: ex === 'demo' ? 'Demo list' : 'Crypto', keys }],
            activeWatchlist: id,
            slots: [
              { ...newSlot(keys[0], '1h'), indicators: [ema] },
              newSlot(keys[1], '1h'),
              newSlot(keys[2], '1h'),
              newSlot(keys[3], '1h'),
            ],
          })
        },
      }
    },
    {
      name: 'tickframe-app',
      version: 1,
      partialize: (s) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { past, future, selectedDrawing, tool, ...rest } = s
        return rest
      },
    },
  ),
)

export const activeSlot = () => {
  const s = useApp.getState()
  return s.slots[s.active]
}
