import { useState } from 'react'
import { Modal, Button } from '../ui/Modal'
import { useUi } from '../../store/ui'
import { DEFAULT_SETTINGS, useApp } from '../../store/app'
import type { ChartSettings } from '../../types'
import { ColorField } from '../ui/ColorField'

type Tab = 'symbol' | 'scales' | 'canvas' | 'trading'

export function SettingsDialog() {
  const close = useUi((s) => s.close)
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const [tab, setTab] = useState<Tab>('symbol')
  const set = (p: Partial<ChartSettings>) => setSettings(p)
  const check = (k: keyof ChartSettings, label: string) => (
    <label key={k} className="flex h-8 items-center gap-3">
      <input type="checkbox" className="h-4 w-4 accent-tv-blue" checked={!!settings[k]} onChange={(e) => set({ [k]: e.target.checked } as Partial<ChartSettings>)} />
      {label}
    </label>
  )
  const color = (k: keyof ChartSettings, label: string) => (
    <div key={k} className="flex h-9 items-center gap-3">
      <span className="flex-1">{label}</span>
      <ColorField value={String(settings[k])} onChange={(v) => set({ [k]: v } as Partial<ChartSettings>)} label={label} />
    </div>
  )

  return (
    <Modal
      title="Chart settings"
      onClose={close}
      width={620}
      bodyClass="flex min-h-[360px] p-0"
      footer={
        <>
          <Button className="mr-auto" onClick={() => setSettings(DEFAULT_SETTINGS)}>Reset to defaults</Button>
          <Button primary onClick={close}>Ok</Button>
        </>
      }
    >
      <nav className="w-[170px] shrink-0 border-r border-tv-border py-2">
        {(
          [
            ['symbol', 'Symbol'],
            ['scales', 'Scales'],
            ['canvas', 'Canvas'],
            ['trading', 'Events & levels'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`flex h-9 w-full items-center px-4 text-left text-[13px] ${tab === id ? 'bg-tv-hover text-tv-text' : 'text-tv-muted hover:bg-tv-hover hover:text-tv-text'}`}>
            {label}
          </button>
        ))}
      </nav>
      <div className="flex-1 p-4 text-[13px]">
        {tab === 'symbol' && (
          <>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-tv-muted">Candles</div>
            {color("upColor", "Body up")}
            {color("downColor", "Body down")}
            {color("wickUp", "Wick up")}
            {color("wickDown", "Wick down")}
            {check("showVolume", "Volume bars on the price pane")}
            {check("showCountdown", "Countdown to bar close")}
          </>
        )}
        {tab === 'scales' && (
          <>
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-tv-muted">Price scale mode</div>
            {(
              [
                ['normal', 'Regular'],
                ['log', 'Logarithmic'],
                ['percent', 'Percent'],
              ] as const
            ).map(([m, label]) => (
              <label key={m} className="flex h-8 items-center gap-3">
                <input type="radio" name="scale" className="accent-tv-blue" checked={settings.priceScaleMode === m} onChange={() => set({ priceScaleMode: m })} />
                {label}
              </label>
            ))}
          </>
        )}
        {tab === 'canvas' && (
          <>
            {color("background", "Background")}
            {check("gridVisible", "Grid lines")}
            {color("gridColor", "Grid color")}
            {check("watermark", "Symbol watermark")}
          </>
        )}
        {tab === 'trading' && (
          <>
            {check("sessionBreaks", "Session breaks (day separators, intraday)")}
            {check("prevDayHighLow", "Previous day high / low")}
            {check("dailyOpen", "Daily open line")}
            <div className="mt-3 text-[11px] text-tv-muted">Session levels use UTC days, the same boundary crypto exchanges use for daily candles.</div>
          </>
        )}
      </div>
    </Modal>
  )
}
