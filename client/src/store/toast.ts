import { create } from 'zustand'
import { uid } from '../lib/id'

export interface Toast {
  id: string
  text: string
  kind: 'info' | 'success' | 'error' | 'alert'
  action?: { label: string; run: () => void }
}

interface ToastState {
  toasts: Toast[]
  push: (t: Omit<Toast, 'id'>, ms?: number) => void
  dismiss: (id: string) => void
}

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t, ms = 4000) => {
    const id = uid('t_')
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...t, id }] }))
    if (ms > 0) setTimeout(() => get().dismiss(id), ms)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}))

export const toast = (text: string, kind: Toast['kind'] = 'info', action?: Toast['action'], ms?: number) =>
  useToasts.getState().push({ text, kind, action }, ms)
