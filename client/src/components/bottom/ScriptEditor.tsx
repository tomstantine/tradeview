import { useMemo, useRef, useState } from 'react'
import { Plus, RefreshCw, Save, Trash2, BookOpen } from 'lucide-react'
import { useScripts } from '../../store/scripts'
import { useApp } from '../../store/app'
import { controllers } from '../../chart/registry'
import { runScript, SCRIPT_EXAMPLE } from '../../script/engine'
import { uid } from '../../lib/id'
import { toast } from '../../store/toast'

export default function ScriptEditor() {
  const code = useScripts((s) => s.code)
  const saved = useScripts((s) => s.saved)
  const { setCode, save, remove } = useScripts.getState()
  const [name, setName] = useState('My script')
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => code.split('\n').length, [code])
  const active = useApp((s) => s.active)
  const indicators = useApp((s) => s.slots[s.active].indicators)
  const onChart = indicators.find((i) => i.type === 'script' && i.inputs.editorLinked)

  const check = (): boolean => {
    const bars = controllers.get(active)?.bars ?? []
    try {
      const r = runScript(code, bars)
      setStatus({ ok: true, text: `Compiled · ${r.plots.length} plot${r.plots.length === 1 ? '' : 's'}${r.longSignals ? ' · signals for Strategy Tester' : ''} · ran on ${bars.length} bars` })
      return true
    } catch (e) {
      setStatus({ ok: false, text: e instanceof Error ? `${e.name}: ${e.message}` : String(e) })
      return false
    }
  }

  const addToChart = () => {
    if (!check()) return
    const app = useApp.getState()
    if (onChart) {
      app.updateIndicator(onChart.id, { inputs: { ...onChart.inputs, code } })
      toast('Script updated on the chart', 'success')
      return
    }
    app.setIndicators([...indicators, { id: uid('ind_'), type: 'script', inputs: { code, editorLinked: true }, plots: {}, visible: true }])
    toast('Script added to the chart', 'success')
  }

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-1 border-b border-tv-border px-2 py-1 text-[12px]">
          <input className="tf-input h-7 w-[160px]" value={name} onChange={(e) => setName(e.target.value)} aria-label="Script name" />
          <button className="flex h-7 items-center gap-1 rounded px-2 hover:bg-tv-hover" onClick={() => { save(name.trim() || 'My script'); toast('Script saved', 'success') }}>
            <Save size={14} /> Save
          </button>
          <button className="flex h-7 items-center gap-1 rounded px-2 hover:bg-tv-hover" onClick={check}>
            <RefreshCw size={14} /> Compile
          </button>
          <button className="flex h-7 items-center gap-1 rounded bg-tv-blue px-2 font-medium text-white hover:bg-tv-blue-hover" onClick={addToChart}>
            <Plus size={14} /> {onChart ? 'Update on chart' : 'Add to chart'}
          </button>
          <button className="ml-auto flex h-7 items-center gap-1 rounded px-2 text-tv-muted hover:bg-tv-hover" onClick={() => setCode(SCRIPT_EXAMPLE)}>
            <BookOpen size={14} /> Example
          </button>
        </div>
        <div className="flex min-h-0 flex-1 overflow-hidden font-mono text-[12.5px] leading-[19px]">
          <div ref={gutter} className="w-10 shrink-0 select-none overflow-hidden bg-tv-bg py-2 pr-2 text-right text-tv-dim">
            {Array.from({ length: lines }, (_, i) => (
              <div key={i}>{i + 1}</div>
            ))}
          </div>
          <textarea
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onScroll={(e) => {
              if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
            }}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                e.preventDefault()
                const t = e.currentTarget
                const s = t.selectionStart
                setCode(code.slice(0, s) + '  ' + code.slice(t.selectionEnd))
                requestAnimationFrame(() => t.setSelectionRange(s + 2, s + 2))
              }
              if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault()
                save(name.trim() || 'My script')
                toast('Script saved', 'success')
              }
              e.stopPropagation()
            }}
            className="min-w-0 flex-1 resize-none bg-[#0f121a] p-2 text-[#c8ccd8] outline-none"
            aria-label="Script code"
          />
        </div>
        {status && <div className={`border-t border-tv-border px-3 py-1 text-[12px] ${status.ok ? 'text-tv-up' : 'text-tv-down'}`}>{status.text}</div>}
      </div>
      <div className="w-[200px] shrink-0 overflow-y-auto border-l border-tv-border text-[12px]">
        <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-tv-muted">Saved scripts</div>
        {saved.length === 0 && <div className="px-3 text-tv-muted">Nothing saved yet.</div>}
        {saved.map((s) => (
          <div key={s.id} className="group flex items-center hover:bg-tv-hover">
            <button className="h-8 flex-1 truncate px-3 text-left" onClick={() => { setCode(s.code); setName(s.name) }}>
              {s.name}
            </button>
            <button className="mr-2 hidden text-tv-muted hover:text-tv-down group-hover:block" onClick={() => remove(s.id)} aria-label={`Delete ${s.name}`}>
              <Trash2 size={13} />
            </button>
          </div>
        ))}
        <div className="mt-3 border-t border-tv-border px-3 py-2 text-[11px] leading-relaxed text-tv-muted">
          Tickscript is plain JavaScript over whole series. Use plot(), hline(), study() and signal(). Scripts run only in this browser.
        </div>
      </div>
    </div>
  )
}
