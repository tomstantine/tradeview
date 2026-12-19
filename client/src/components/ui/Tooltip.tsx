import { useEffect, useState } from 'react'

/**
 * One global tooltip for every element with a `data-tip` attribute.
 * Cheaper than a component per button and matches the terminal's dark style.
 */
export function TooltipLayer() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; side: 'bottom' | 'right' | 'top' } | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let current: HTMLElement | null = null
    const over = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-tip]')
      if (el === current) return
      current = el
      if (timer) clearTimeout(timer)
      setTip(null)
      if (!el) return
      timer = setTimeout(() => {
        const r = el.getBoundingClientRect()
        const side = (el.dataset.tipSide as 'bottom' | 'right' | 'top') ?? 'bottom'
        const x = side === 'right' ? r.right + 8 : r.left + r.width / 2
        const y = side === 'right' ? r.top + r.height / 2 : side === 'top' ? r.top - 8 : r.bottom + 8
        setTip({ text: el.dataset.tip ?? '', x, y, side })
      }, 350)
    }
    const hide = () => {
      if (timer) clearTimeout(timer)
      current = null
      setTip(null)
    }
    document.addEventListener('mouseover', over)
    document.addEventListener('mousedown', hide)
    window.addEventListener('blur', hide)
    return () => {
      document.removeEventListener('mouseover', over)
      document.removeEventListener('mousedown', hide)
      window.removeEventListener('blur', hide)
    }
  }, [])

  if (!tip || !tip.text) return null
  const transform = tip.side === 'right' ? 'translateY(-50%)' : tip.side === 'top' ? 'translate(-50%,-100%)' : 'translateX(-50%)'
  return (
    <div
      className="pointer-events-none fixed z-[60] max-w-[260px] whitespace-pre-line rounded bg-[#131722] px-2 py-1 text-[12px] text-tv-text shadow-lg ring-1 ring-tv-border"
      style={{ left: tip.x, top: tip.y, transform }}
    >
      {tip.text}
    </div>
  )
}
