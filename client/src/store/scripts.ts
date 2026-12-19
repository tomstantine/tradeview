import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { SCRIPT_EXAMPLE } from '../script/engine'
import { uid } from '../lib/id'

export interface SavedScript {
  id: string
  name: string
  code: string
}

interface ScriptState {
  code: string
  saved: SavedScript[]
  setCode: (c: string) => void
  save: (name: string) => void
  remove: (id: string) => void
}

export const useScripts = create<ScriptState>()(
  persist(
    (set, get) => ({
      code: SCRIPT_EXAMPLE,
      saved: [],
      setCode: (code) => set({ code }),
      save: (name) => {
        const existing = get().saved.find((s) => s.name === name)
        const entry = { id: existing?.id ?? uid('scr_'), name, code: get().code }
        set((s) => ({ saved: [...s.saved.filter((x) => x.id !== entry.id), entry] }))
      },
      remove: (id) => set((s) => ({ saved: s.saved.filter((x) => x.id !== id) })),
    }),
    { name: 'tickframe-scripts', version: 1 },
  ),
)
