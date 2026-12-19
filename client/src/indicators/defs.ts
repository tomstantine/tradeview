import type { IndicatorInstance } from '../types'
import { INDICATOR_BY_TYPE } from './registry'
import type { IndicatorDef } from './registry'
import { describeScript, runScript } from '../script/engine'

const scriptDefs = new Map<string, IndicatorDef | null>()

/** Definition for an instance: built-in, or compiled from a user script. */
export function getIndicatorDef(inst: IndicatorInstance): IndicatorDef | undefined {
  if (inst.type !== 'script') return INDICATOR_BY_TYPE[inst.type]
  const code = String(inst.inputs.code ?? '')
  if (!scriptDefs.has(code)) {
    try {
      const meta = describeScript(code)
      scriptDefs.set(code, {
        type: 'script',
        name: meta.name,
        short: meta.name,
        category: 'Trend',
        description: 'User script',
        pane: meta.overlay ? 'overlay' : 'separate',
        inputs: [],
        plots: meta.plots.map((p) => ({ key: p.key, label: p.title, color: p.color, lineWidth: p.width, kind: p.style })),
        levels: () => meta.hlines,
        calc: (bars) => {
          const r = runScript(code, bars)
          return Object.fromEntries(r.plots.map((p) => [p.key, p.values]))
        },
      })
    } catch {
      scriptDefs.set(code, null)
    }
  }
  return scriptDefs.get(code) ?? undefined
}

export function indicatorLabel(inst: IndicatorInstance): string {
  const def = getIndicatorDef(inst)
  if (!def) return inst.type === 'script' ? 'Script (error)' : inst.type
  const args = def.inputs.filter((i) => i.type === 'int' || i.type === 'float' || i.type === 'source').map((i) => inst.inputs[i.key])
  return args.length ? `${def.short} ${args.join(' ')}` : def.short
}
