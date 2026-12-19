import { useState } from 'react'
import { Popover } from './Popover'

const PALETTE = [
  '#ffffff', '#d1d4dc', '#b2b5be', '#9598a1', '#787b86', '#5d606b', '#434651', '#2a2e39', '#131722', '#000000',
  '#f23645', '#ff9800', '#ffeb3b', '#4caf50', '#089981', '#00bcd4', '#2962ff', '#673ab7', '#9c27b0', '#e91e63',
  '#fccbcd', '#ffe0b2', '#fff9c4', '#c8e6c9', '#ace5dc', '#b2ebf2', '#bbd9fb', '#d1c4e9', '#e1bee7', '#f8bbd0',
  '#b22833', '#e65100', '#f57f17', '#1b5e20', '#056656', '#006064', '#0c3299', '#311b92', '#4a148c', '#880e4f',
]

function parse(c: string): { hex: string; a: number } {
  const m = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\)/)
  if (m) {
    const hex = '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('')
    return { hex, a: m[4] != null ? Number(m[4]) : 1 }
  }
  return { hex: /^#[0-9a-f]{6}$/i.test(c) ? c : '#2962ff', a: 1 }
}

function format(hex: string, a: number): string {
  if (a >= 1) return hex
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.round(a * 100) / 100})`
}

/** Swatch button that opens a palette with custom colour and opacity. */
export function ColorField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label?: string }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const { hex, a } = parse(value)
  return (
    <>
      <button
        ref={setAnchor}
        type="button"
        aria-label={label ?? 'Color'}
        onClick={() => setOpen(!open)}
        className="h-7 w-7 rounded border border-tv-border bg-[linear-gradient(45deg,#555_25%,transparent_25%,transparent_75%,#555_75%),linear-gradient(45deg,#555_25%,transparent_25%,transparent_75%,#555_75%)] bg-[length:8px_8px] bg-[position:0_0,4px_4px]"
      >
        <span className="block h-full w-full rounded-[3px]" style={{ background: value }} />
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} className="w-[236px] p-2">
        <div className="grid grid-cols-10 gap-1">
          {PALETTE.map((c) => (
            <button key={c} type="button" onClick={() => onChange(format(c, a))} className={`h-5 w-5 rounded-sm border ${c === hex ? 'border-white' : 'border-transparent'}`} style={{ background: c }} aria-label={c} />
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2 text-[12px]">
          <input type="color" value={hex} onChange={(e) => onChange(format(e.target.value, a))} className="h-7 w-9 cursor-pointer rounded border border-tv-border bg-transparent" aria-label="Custom color" />
          <span className="text-tv-muted">Opacity</span>
          <input type="range" min={0} max={100} value={Math.round(a * 100)} onChange={(e) => onChange(format(hex, Number(e.target.value) / 100))} className="flex-1 accent-tv-blue" />
          <span className="tabular w-8 text-right">{Math.round(a * 100)}%</span>
        </div>
      </Popover>
    </>
  )
}
