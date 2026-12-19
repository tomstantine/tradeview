import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bell, Copy, Lock, LockOpen, Minus, RotateCcw, Settings, Trash2, Eye, ShoppingCart } from 'lucide-react'
import type { ChartController, ContextInfo } from '../../chart/ChartController'
import { MenuDivider, MenuItem } from '../ui/Popover'
import { defaultStyle, useApp } from '../../store/app'
import { useUi } from '../../store/ui'
import { useTrading } from '../../store/trading'
import { uid } from '../../lib/id'
import { toast } from '../../store/toast'
import { latestPrice } from '../../services/prices'

interface Props {
  info: ContextInfo
  ctrl: ChartController
  index: number
  priceText: string
  onClose: () => void
}

export function ChartContextMenu({ info, ctrl, index, priceText, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: info.clientX, top: info.clientY })
  const key = useApp((s) => s.slots[index].key)
  const drawing = useApp((s) => (info.drawingId ? s.drawings[key]?.find((d) => d.id === info.drawingId) : undefined))
  const app = useApp.getState()

  useLayoutEffect(() => {
    const m = ref.current?.getBoundingClientRect()
    if (!m) return
    setPos({
      left: Math.min(info.clientX, window.innerWidth - m.width - 4),
      top: Math.min(info.clientY, window.innerHeight - m.height - 4),
    })
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose()
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    setTimeout(() => window.addEventListener('mousedown', close), 0)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', esc)
    }
  }, [info, onClose])

  const run = (fn: () => void) => () => {
    fn()
    onClose()
  }

  const last = latestPrice(key) ?? ctrl.lastPrice ?? info.price
  const below = info.price < last

  return createPortal(
    <div ref={ref} className="fixed z-50 min-w-[240px] rounded-md border border-tv-border bg-tv-panel py-1 shadow-[0_4px_24px_rgba(0,0,0,0.5)]" style={pos} onContextMenu={(e) => e.preventDefault()}>
      {drawing ? (
        <>
          <MenuItem icon={<Settings size={15} />} label="Settings…" onClick={run(() => useUi.getState().open({ kind: 'drawingSettings', id: drawing.id, key }))} />
          <MenuItem
            icon={<Copy size={15} />}
            label="Clone"
            onClick={run(() => {
              const off = (ctrl.yToPrice(0) - ctrl.yToPrice(20)) || 0
              app.addDrawing(key, { ...drawing, id: uid('drw_'), points: drawing.points.map((p) => ({ ...p, price: p.price + off })) })
            })}
          />
          <MenuItem
            icon={drawing.locked ? <LockOpen size={15} /> : <Lock size={15} />}
            label={drawing.locked ? 'Unlock' : 'Lock'}
            onClick={run(() => app.updateDrawing(key, drawing.id, { locked: !drawing.locked }))}
          />
          <MenuDivider />
          <MenuItem icon={<Trash2 size={15} />} label="Remove" hint="Del" danger onClick={run(() => app.removeDrawing(key, drawing.id))} />
        </>
      ) : (
        <>
          <MenuItem icon={<RotateCcw size={15} />} label="Reset chart view" hint="Alt+R" onClick={run(() => ctrl.resetView())} />
          <MenuDivider />
          <MenuItem
            icon={<Bell size={15} />}
            label={`Add alert at ${priceText}`}
            hint="Alt+A"
            onClick={run(() => useUi.getState().open({ kind: 'alert', alert: { key, value: Number(info.price.toPrecision(8)), condition: 'crossing' } }))}
          />
          <MenuItem
            icon={<Minus size={15} />}
            label={`Draw horizontal line at ${priceText}`}
            onClick={run(() => app.addDrawing(key, { id: uid('drw_'), type: 'hline', points: [{ time: info.time, price: info.price }], style: defaultStyle('hline') }))}
          />
          <MenuItem
            icon={<ShoppingCart size={15} />}
            label={`${below ? 'Buy' : 'Sell'} ${useTrading.getState().quickQty} @ ${priceText} limit (paper)`}
            onClick={run(() => {
              const t = useTrading.getState()
              t.placeOrder({ key, side: below ? 'buy' : 'sell', type: 'limit', qty: t.quickQty, price: info.price })
              toast(`Paper ${below ? 'buy' : 'sell'} limit placed at ${priceText}`, 'success')
            })}
          />
          <MenuDivider />
          <MenuItem icon={<Eye size={15} />} label={app.drawingsHidden ? 'Show drawings' : 'Hide drawings'} onClick={run(() => app.toggle('drawingsHidden'))} />
          <MenuItem
            icon={<Trash2 size={15} />}
            label="Remove all drawings"
            danger
            onClick={run(() => {
              const n = app.drawings[key]?.length ?? 0
              app.clearDrawings(key)
              if (n) toast(`Removed ${n} drawing${n > 1 ? 's' : ''}`, 'info', { label: 'Undo', run: () => useApp.getState().undo() })
            })}
          />
          <MenuItem icon={<Settings size={15} />} label="Settings…" onClick={run(() => useUi.getState().open({ kind: 'settings' }))} />
        </>
      )}
    </div>,
    document.body,
  )
}
