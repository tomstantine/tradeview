import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AlertEvent, AlertRule } from '../types'
import { uid } from '../lib/id'

interface AlertState {
  rules: AlertRule[]
  events: AlertEvent[]
  upsert: (r: Omit<AlertRule, 'id' | 'createdAt'> & { id?: string }) => AlertRule
  remove: (id: string) => void
  setActive: (id: string, active: boolean) => void
  trigger: (rule: AlertRule, price: number, message: string) => void
  clearEvents: () => void
  setAll: (rules: AlertRule[], events: AlertEvent[]) => void
}

export const useAlerts = create<AlertState>()(
  persist(
    (set, get) => ({
      rules: [],
      events: [],
      upsert: (r) => {
        const existing = r.id ? get().rules.find((x) => x.id === r.id) : undefined
        const rule: AlertRule = { ...existing, ...r, id: existing?.id ?? uid('al_'), createdAt: existing?.createdAt ?? Date.now() } as AlertRule
        set((s) => ({ rules: existing ? s.rules.map((x) => (x.id === rule.id ? rule : x)) : [...s.rules, rule] }))
        return rule
      },
      remove: (id) => set((s) => ({ rules: s.rules.filter((r) => r.id !== id) })),
      setActive: (id, active) => set((s) => ({ rules: s.rules.map((r) => (r.id === id ? { ...r, active } : r)) })),
      trigger: (rule, price, message) => {
        const ev: AlertEvent = { id: uid('ev_'), alertId: rule.id, key: rule.key, message, price, time: Date.now() }
        set((s) => ({
          events: [ev, ...s.events].slice(0, 300),
          rules: s.rules.map((r) => (r.id === rule.id ? { ...r, lastTriggered: ev.time, active: r.once ? false : r.active } : r)),
        }))
      },
      clearEvents: () => set({ events: [] }),
      setAll: (rules, events) => set({ rules, events }),
    }),
    { name: 'tickframe-alerts', version: 1 },
  ),
)
