import { useMemo, useState } from 'react'
import { Search, Star } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { useUi } from '../../store/ui'
import { useApp } from '../../store/app'
import { INDICATORS, type Category } from '../../indicators/registry'
import { toast } from '../../store/toast'

type Section = 'all' | Category | 'templates'

export function IndicatorsDialog() {
  const close = useUi((s) => s.close)
  const [q, setQ] = useState('')
  const [section, setSection] = useState<Section>('all')
  const templates = useApp((s) => s.templates)
  const list = useMemo(
    () =>
      INDICATORS.filter((d) => (section === 'all' || d.category === section) && (d.name + d.short + d.description).toLowerCase().includes(q.toLowerCase())),
    [q, section],
  )
  const sections: Section[] = ['all', 'Trend', 'Momentum', 'Volume', 'Price action', 'templates']

  return (
    <Modal title="Indicators, metrics & strategies" onClose={close} width={760} bodyClass="flex min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-tv-border px-4 py-2">
        <Search size={18} className="text-tv-muted" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-9 flex-1 bg-transparent text-[15px] outline-none placeholder:text-tv-dim" aria-label="Search indicators" />
      </div>
      <div className="flex h-[460px] min-h-0">
        <nav className="w-[180px] shrink-0 border-r border-tv-border py-2">
          {sections.map((s) => (
            <button key={s} onClick={() => setSection(s)} className={`flex h-9 w-full items-center px-4 text-left text-[13px] ${section === s ? 'bg-tv-hover text-tv-text' : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'}`}>
              {s === 'all' ? 'Technicals' : s === 'templates' ? 'Templates' : s}
            </button>
          ))}
        </nav>
        <div className="min-w-0 flex-1 overflow-y-auto">
          {section === 'templates' ? (
            templates.length === 0 ? (
              <div className="p-6 text-[13px] text-tv-muted">No templates. Add indicators to a chart, then save them with the templates button in the top bar.</div>
            ) : (
              templates.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    useApp.getState().applyTemplate(t.id)
                    toast(`Applied template "${t.name}"`, 'success')
                    close()
                  }}
                  className="flex h-10 w-full items-center gap-2 px-4 text-left hover:bg-tv-hover"
                >
                  <Star size={14} className="text-tv-muted" /> {t.name} <span className="text-tv-muted">· {t.indicators.length} indicators</span>
                </button>
              ))
            )
          ) : (
            <>
              <div className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-tv-muted">Script name</div>
              {list.map((d) => (
                <button
                  key={d.type}
                  onClick={() => {
                    useApp.getState().addIndicator(d.type)
                    toast(`${d.name} added`, 'success', undefined, 1800)
                  }}
                  className="group flex min-h-10 w-full items-center gap-3 px-4 py-1.5 text-left hover:bg-tv-hover"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px]">{d.name}</span>
                    <span className="block truncate text-[12px] text-tv-muted">{d.description}</span>
                  </span>
                  <span className="text-[11px] text-tv-muted">{d.category}</span>
                </button>
              ))}
              {list.length === 0 && <div className="p-6 text-tv-muted">Nothing matches "{q}"</div>}
            </>
          )}
        </div>
      </div>
      <div className="border-t border-tv-border px-4 py-2 text-[11px] text-tv-muted">Click to add to the active chart. Add the same indicator more than once to compare settings.</div>
    </Modal>
  )
}
