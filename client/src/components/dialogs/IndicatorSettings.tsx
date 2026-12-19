import { useState } from 'react'
import { Modal, Button } from '../ui/Modal'
import { useUi } from '../../store/ui'
import { useApp } from '../../store/app'
import { createIndicator } from '../../indicators/registry'
import { getIndicatorDef } from '../../indicators/defs'
import type { IndicatorInstance } from '../../types'
import { ColorField } from '../ui/ColorField'

const SOURCES = ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4']

export function IndicatorSettings({ id, slot }: { id: string; slot: number }) {
  const close = useUi((s) => s.close)
  const inst = useApp((s) => s.slots[slot]?.indicators.find((i) => i.id === id))
  const [draft, setDraft] = useState<IndicatorInstance | undefined>(inst)
  const [tab, setTab] = useState<'inputs' | 'style'>('inputs')
  if (!inst || !draft) return null
  const def = getIndicatorDef(inst)
  if (!def) return null
  const hasInputs = def.inputs.length > 0

  const apply = () => {
    useApp.getState().updateIndicator(id, { inputs: draft.inputs, plots: draft.plots, visible: draft.visible }, slot)
    close()
  }
  const defaults = () => {
    if (inst.type === 'script') return
    const fresh = createIndicator(inst.type)
    setDraft({ ...draft, inputs: fresh.inputs, plots: fresh.plots })
  }

  return (
    <Modal
      title={def.name}
      onClose={close}
      width={440}
      bodyClass="p-0"
      footer={
        <>
          {inst.type !== 'script' && (
            <Button onClick={defaults} className="mr-auto">
              Defaults
            </Button>
          )}
          <Button onClick={close}>Cancel</Button>
          <Button primary onClick={apply}>
            Ok
          </Button>
        </>
      }
    >
      <div className="flex gap-4 border-b border-tv-border px-4">
        {(hasInputs ? (['inputs', 'style'] as const) : (['style'] as const)).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`h-10 border-b-2 text-[14px] capitalize ${(hasInputs ? tab : 'style') === t ? 'border-tv-text text-tv-text' : 'border-transparent text-tv-muted hover:text-tv-text'}`}>
            {t}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-3 p-4 text-[13px]">
        {hasInputs && tab === 'inputs'
          ? def.inputs.map((inp) => {
              const v = draft.inputs[inp.key] ?? inp.default
              const set = (val: number | string | boolean) => setDraft({ ...draft, inputs: { ...draft.inputs, [inp.key]: val } })
              return (
                <label key={inp.key} className="flex items-center justify-between gap-4">
                  <span>{inp.label}</span>
                  {inp.type === 'bool' ? (
                    <input type="checkbox" className="h-4 w-4 accent-tv-blue" checked={!!v} onChange={(e) => set(e.target.checked)} />
                  ) : inp.type === 'source' || inp.type === 'select' ? (
                    <select className="tf-input w-[150px]" value={String(v)} onChange={(e) => set(e.target.value)}>
                      {(inp.type === 'source' ? SOURCES : inp.options ?? []).map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      className="tf-input tabular w-[150px] text-right"
                      min={inp.min}
                      max={inp.max}
                      step={inp.step ?? (inp.type === 'int' ? 1 : 0.1)}
                      value={String(v)}
                      onChange={(e) => {
                        let n = Number(e.target.value)
                        if (inp.type === 'int') n = Math.round(n)
                        if (inp.min != null) n = Math.max(inp.min, n)
                        if (inp.max != null) n = Math.min(inp.max, n)
                        set(n)
                      }}
                    />
                  )}
                </label>
              )
            })
          : (
            <>
              {def.plots.map((p) => {
                const st = draft.plots[p.key] ?? { color: p.color, lineWidth: p.lineWidth ?? 1, visible: true }
                const set = (patch: Partial<typeof st>) => setDraft({ ...draft, plots: { ...draft.plots, [p.key]: { ...st, ...patch } } })
                return (
                  <div key={p.key} className="flex items-center gap-3">
                    <input type="checkbox" className="h-4 w-4 accent-tv-blue" checked={st.visible} onChange={(e) => set({ visible: e.target.checked })} aria-label={`Show ${p.label}`} />
                    <span className="flex-1">{p.label}</span>
                    <ColorField value={st.color} onChange={(color) => set({ color })} label={`${p.label} color`} />
                    {!p.styleOnly && p.kind !== 'histogram' && (
                      <select className="tf-input w-[70px]" value={st.lineWidth} onChange={(e) => set({ lineWidth: Number(e.target.value) })} aria-label={`${p.label} thickness`}>
                        {[1, 2, 3, 4].map((w) => (
                          <option key={w} value={w}>
                            {w}px
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )
              })}
              <label className="mt-2 flex items-center gap-3 border-t border-tv-border pt-3">
                <input type="checkbox" className="h-4 w-4 accent-tv-blue" checked={draft.visible} onChange={(e) => setDraft({ ...draft, visible: e.target.checked })} />
                Visible on chart
              </label>
            </>
          )}
      </div>
    </Modal>
  )
}
