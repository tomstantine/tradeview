import { create } from 'zustand'
import type { AlertRule, SymbolKey } from '../types'

export type Dialog =
  | { kind: 'symbol'; mode: 'chart' | 'watchlist' | 'compare'; initial?: string }
  | { kind: 'indicators' }
  | { kind: 'indicatorSettings'; id: string; slot: number }
  | { kind: 'drawingSettings'; id: string; key: SymbolKey }
  | { kind: 'alert'; alert?: Partial<AlertRule> }
  | { kind: 'settings' }
  | { kind: 'layouts' }
  | { kind: 'shortcuts' }
  | { kind: 'interval'; initial: string }
  | null

export interface ReplayState {
  slot: number
  phase: 'pick' | 'active'
  playing: boolean
  speed: number
}

interface UiState {
  dialog: Dialog
  replay: ReplayState | null
  setReplay: (r: ReplayState | null) => void
  open: (d: Dialog) => void
  close: () => void
}

export const useUi = create<UiState>((set) => ({
  dialog: null,
  replay: null,
  setReplay: (replay) => set({ replay }),
  open: (dialog) => set({ dialog }),
  close: () => set({ dialog: null }),
}))
