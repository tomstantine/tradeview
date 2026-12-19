import { useEffect } from 'react'
import { useApp } from '../store/app'
import { useUi } from '../store/ui'
import { controllers } from '../chart/registry'
import { toast } from '../store/toast'
import { parseKey } from './symbols'
import { TF_BY_ID } from './timeframes'
import type { ToolId } from '../types'

const ALT_TOOLS: Record<string, ToolId> = { KeyT: 'trendline', KeyH: 'hline', KeyV: 'vline', KeyF: 'fib' }

export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable="true"]')) return
      const ui = useUi.getState()
      if (ui.dialog) return
      const app = useApp.getState()
      const mod = e.ctrlKey || e.metaKey
      const ctrl = controllers.get(app.active)

      if (mod && e.code === 'KeyZ') {
        e.preventDefault()
        if (e.shiftKey) app.redo()
        else app.undo()
        return
      }
      if (mod && e.code === 'KeyY') {
        e.preventDefault()
        app.redo()
        return
      }
      if (mod && e.code === 'KeyS') {
        e.preventDefault()
        const s = app.slots[app.active]
        const l = app.saveLayout(`${parseKey(s.key).symbol} ${TF_BY_ID[s.timeframe].label}`)
        toast(`Layout "${l.name}" saved`, 'success')
        return
      }
      if (mod) return

      if (e.altKey) {
        if (e.shiftKey && e.code === 'KeyR') {
          e.preventDefault()
          app.setTool('rect')
          return
        }
        if (ALT_TOOLS[e.code]) {
          e.preventDefault()
          app.setTool(ALT_TOOLS[e.code])
          return
        }
        if (e.code === 'KeyA') {
          e.preventDefault()
          ui.open({ kind: 'alert', alert: { key: app.slots[app.active].key } })
          return
        }
        if (e.code === 'KeyR') {
          e.preventDefault()
          ctrl?.resetView()
          return
        }
        return
      }

      if (e.key === 'Enter' && [...controllers.values()].some((c) => c.finishDraft())) {
        e.preventDefault()
        return
      }
      if (e.key === 'Escape') {
        controllers.forEach((c) => c.cancelDraft())
        app.setTool('cross')
        app.selectDrawing(null)
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && app.selectedDrawing) {
        e.preventDefault()
        app.removeDrawing(app.slots[app.active].key, app.selectedDrawing)
        return
      }
      if (e.shiftKey && e.key === 'ArrowRight') {
        if (ui.replay) controllers.get(ui.replay.slot)?.replayStep(1)
        return
      }
      if (e.shiftKey && e.code === 'KeyF') {
        e.preventDefault()
        if (document.fullscreenElement) void document.exitFullscreen()
        else void document.documentElement.requestFullscreen().catch(() => {})
        return
      }
      if (e.key === '/') {
        e.preventDefault()
        ui.open({ kind: 'indicators' })
        return
      }
      if (e.key === '?') {
        ui.open({ kind: 'shortcuts' })
        return
      }
      if (/^[a-zA-Z]$/.test(e.key) && !e.shiftKey) {
        e.preventDefault()
        ui.open({ kind: 'symbol', mode: 'chart', initial: e.key.toUpperCase() })
        return
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        ui.open({ kind: 'interval', initial: e.key })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}
