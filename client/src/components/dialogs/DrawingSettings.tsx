import { useState } from 'react'
import { Modal, Button } from '../ui/Modal'
import { useUi } from '../../store/ui'
import { useApp } from '../../store/app'
import type { Drawing, DrawingStyle, SymbolKey } from '../../types'
import { DRAWING_TOOLS } from '../../chart/drawings/tools'
import { ColorField } from '../ui/ColorField'
import { fmtDateTime } from '../../lib/format'

const HAS_FILL = new Set(['rect', 'ellipse', 'channel', 'pricerange', 'rotrect', 'circle', 'polyline', 'triangle', 'arc', 'arrowmarker', 'arrowup', 'arrowdown'])
const FREEHAND = new Set(['brush', 'highlighter'])

export function DrawingSettings({ id, keyName }: { id: string; keyName: SymbolKey }) {
  const close = useUi((s) => s.close)
  const d = useApp((s) => s.drawings[keyName]?.find((x) => x.id === id))
  const [draft, setDraft] = useState<Drawing | undefined>(d)
  if (!d || !draft) return null
  const st = draft.style
  const set = (p: Partial<DrawingStyle>) => setDraft({ ...draft, style: { ...st, ...p } })
  const apply = () => {
    useApp.getState().updateDrawing(keyName, id, { style: draft.style, points: draft.points, locked: draft.locked })
    close()
  }
  return (
    <Modal
      title={DRAWING_TOOLS[d.type].label}
      onClose={close}
      width={420}
      footer={
        <>
          <Button className="mr-auto" onClick={() => { useApp.getState().removeDrawing(keyName, id); close() }}>
            <span className="text-tv-down">Delete</span>
          </Button>
          <Button onClick={close}>Cancel</Button>
          <Button primary onClick={apply}>Ok</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-[13px]">
        {d.type === 'text' ? (
          <>
            <textarea autoFocus className="tf-input min-h-[80px] resize-y" value={st.text} onChange={(e) => set({ text: e.target.value })} onKeyDown={(e) => e.stopPropagation()} aria-label="Text" />
            <div className="flex items-center gap-3">
              <span className="flex-1">Color</span>
              <ColorField value={st.color} onChange={(color) => set({ color })} />
              <select className="tf-input w-[80px]" value={st.fontSize} onChange={(e) => set({ fontSize: Number(e.target.value) })} aria-label="Font size">
                {[10, 12, 14, 16, 20, 24, 28, 32, 40].map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <span className="flex-1">Line</span>
              <ColorField value={st.color} onChange={(color) => set({ color })} />
              <select className="tf-input w-[70px]" value={st.lineWidth} onChange={(e) => set({ lineWidth: Number(e.target.value) })} aria-label="Line width">
                {(d.type === 'highlighter' ? [8, 12, 16, 20, 28] : [1, 2, 3, 4]).map((w) => <option key={w} value={w}>{w}px</option>)}
              </select>
              <select className="tf-input w-[90px]" value={st.lineStyle} onChange={(e) => set({ lineStyle: e.target.value as DrawingStyle['lineStyle'] })} aria-label="Line style">
                <option value="solid">Solid</option>
                <option value="dashed">Dashed</option>
                <option value="dotted">Dotted</option>
              </select>
            </div>
            {HAS_FILL.has(d.type) && (
              <div className="flex items-center gap-3">
                <span className="flex-1">Background</span>
                <ColorField value={st.fill} onChange={(fill) => set({ fill })} />
              </div>
            )}
            <label className="flex items-center gap-3">
              <span className="flex-1">Label text</span>
              <input className="tf-input w-[200px]" value={st.text} onChange={(e) => set({ text: e.target.value })} onKeyDown={(e) => e.stopPropagation()} placeholder="optional" />
            </label>
          </>
        )}
        <div className="mt-1 border-t border-tv-border pt-3">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-tv-muted">Coordinates</div>
          {draft.points.slice(0, FREEHAND.has(d.type) ? 0 : 3).map((p, i) => (
            <div key={i} className="mb-1.5 flex items-center gap-2">
              <span className="w-14 text-tv-muted">#{i + 1}</span>
              <input
                className="tf-input tabular w-[130px] text-right"
                type="number"
                step="any"
                value={p.price}
                onChange={(e) => setDraft({ ...draft, points: draft.points.map((q, j) => (j === i ? { ...q, price: Number(e.target.value) } : q)) })}
                aria-label={`Point ${i + 1} price`}
              />
              <span className="text-[12px] text-tv-muted">{fmtDateTime(p.time)}</span>
            </div>
          ))}
        </div>
        <label className="flex items-center gap-2">
          <input type="checkbox" className="h-4 w-4 accent-tv-blue" checked={!!draft.locked} onChange={(e) => setDraft({ ...draft, locked: e.target.checked })} /> Lock this drawing
        </label>
      </div>
    </Modal>
  )
}
