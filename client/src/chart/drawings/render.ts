import type { Anchor, Drawing } from '../../types'
import { fmtDuration } from '../../lib/format'
import { FIB_EXT_LEVELS, FIB_RETRACE_LEVELS } from './tools'

/** Coordinate helpers supplied by the chart controller (media/CSS pixels). */
export interface Conv {
  x(time: number): number
  y(price: number): number
  w: number
  h: number
  fmt(price: number): string
  /** Signed bar count between two times. */
  bars(t1: number, t2: number): number
}

interface Pt {
  x: number
  y: number
}

const HANDLE_R = 5

function dash(ctx: CanvasRenderingContext2D, style: Drawing['style']['lineStyle'], w: number) {
  ctx.setLineDash(style === 'dashed' ? [6 * Math.max(1, w / 2), 4] : style === 'dotted' ? [w, w * 2] : [])
}

function line(ctx: CanvasRenderingContext2D, a: Pt, b: Pt) {
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
}

/** Extends segment a→b to the pane edges (forward only for rays). */
function extendLine(a: Pt, b: Pt, w: number, h: number, both: boolean): [Pt, Pt] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return [a, b]
  const far = (w + h) * 4 / Math.hypot(dx, dy)
  const end = { x: b.x + dx * far, y: b.y + dy * far }
  const start = both ? { x: a.x - dx * far, y: a.y - dy * far } : a
  return [start, end]
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, bg?: string, align: CanvasTextAlign = 'left', baseline: CanvasTextBaseline = 'middle') {
  ctx.font = '12px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, sans-serif'
  ctx.textAlign = align
  ctx.textBaseline = baseline
  if (bg) {
    const lines = text.split('\n')
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12
    const lh = 16
    const h = lines.length * lh + 6
    const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x
    const top = baseline === 'bottom' ? y - h : baseline === 'top' ? y : y - h / 2
    ctx.fillStyle = bg
    roundRect(ctx, left, top, w, h, 3)
    ctx.fill()
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    lines.forEach((l, i) => ctx.fillText(l, left + w / 2, top + 3 + lh * i + lh / 2))
    return
  }
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function pts(d: Drawing, c: Conv): Pt[] {
  return d.points.map((p) => ({ x: c.x(p.time), y: c.y(p.price) }))
}

/** Handle positions (drag targets) for a drawing, indexed like `points` where applicable. */
export function handles(d: Drawing, c: Conv): Pt[] {
  const p = pts(d, c)
  switch (d.type) {
    case 'hline':
      return [{ x: c.w / 2, y: p[0].y }]
    case 'vline':
      return [{ x: p[0].x, y: c.h / 2 }]
    case 'brush':
      return p.length ? [p[0], p[p.length - 1]] : []
    case 'channel': {
      if (p.length < 3) return p
      const dy = p[2].y - p[0].y
      return [p[0], p[1], { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 + dy }]
    }
    case 'rect':
    case 'ellipse':
      return p
    case 'long':
    case 'short':
      if (p.length < 3) return p
      return [p[0], { x: p[1].x, y: p[1].y }, { x: p[2].x, y: p[2].y }]
    default:
      return p
  }
}

function strokeStyle(ctx: CanvasRenderingContext2D, d: Drawing, hovered: boolean) {
  ctx.strokeStyle = d.style.color
  ctx.lineWidth = d.style.lineWidth + (hovered ? 1 : 0)
  dash(ctx, d.style.lineStyle, d.style.lineWidth)
}

export function drawDrawing(ctx: CanvasRenderingContext2D, d: Drawing, c: Conv, selected: boolean, hovered: boolean) {
  const p = pts(d, c)
  if (!p.length) return
  ctx.save()
  strokeStyle(ctx, d, hovered)
  switch (d.type) {
    case 'trendline':
      if (p[1]) line(ctx, p[0], p[1])
      break
    case 'ray':
    case 'extended': {
      if (!p[1]) break
      const [a, b] = extendLine(p[0], p[1], c.w, c.h, d.type === 'extended')
      line(ctx, a, b)
      break
    }
    case 'hline':
      line(ctx, { x: 0, y: p[0].y }, { x: c.w, y: p[0].y })
      ctx.setLineDash([])
      label(ctx, c.fmt(d.points[0].price), c.w - 4, p[0].y, '#fff', d.style.color, 'right')
      break
    case 'vline':
      line(ctx, { x: p[0].x, y: 0 }, { x: p[0].x, y: c.h })
      break
    case 'channel': {
      if (!p[1]) break
      const dy = p[2] ? p[2].y - p[0].y : 0
      const a2 = { x: p[0].x, y: p[0].y + dy }
      const b2 = { x: p[1].x, y: p[1].y + dy }
      ctx.fillStyle = d.style.fill
      ctx.beginPath()
      ctx.moveTo(p[0].x, p[0].y)
      ctx.lineTo(p[1].x, p[1].y)
      ctx.lineTo(b2.x, b2.y)
      ctx.lineTo(a2.x, a2.y)
      ctx.closePath()
      ctx.fill()
      line(ctx, p[0], p[1])
      line(ctx, a2, b2)
      ctx.setLineDash([4, 4])
      ctx.lineWidth = 1
      line(ctx, { x: p[0].x, y: p[0].y + dy / 2 }, { x: p[1].x, y: p[1].y + dy / 2 })
      break
    }
    case 'fib': {
      if (!p[1]) break
      const x1 = Math.min(p[0].x, p[1].x)
      const x2 = Math.max(p[0].x, p[1].x)
      const p0 = d.points[0].price
      const p1 = d.points[1].price
      ctx.lineWidth = 1
      let prevY: number | null = null
      for (const lv of FIB_RETRACE_LEVELS) {
        const price = p1 + (p0 - p1) * lv.l
        const y = c.y(price)
        if (prevY != null) {
          ctx.fillStyle = hexAlpha(lv.c, 0.08)
          ctx.fillRect(x1, Math.min(prevY, y), x2 - x1, Math.abs(y - prevY))
        }
        prevY = y
        ctx.strokeStyle = lv.c
        ctx.setLineDash([])
        line(ctx, { x: x1, y }, { x: x2, y })
        label(ctx, `${lv.l} (${c.fmt(price)})`, x1 - 4, y, lv.c, undefined, 'right')
      }
      ctx.strokeStyle = d.style.color
      ctx.setLineDash([4, 4])
      line(ctx, p[0], p[1])
      break
    }
    case 'fibext': {
      if (p[1]) {
        ctx.setLineDash([4, 4])
        ctx.lineWidth = 1
        line(ctx, p[0], p[1])
        if (p[2]) line(ctx, p[1], p[2])
      }
      if (!p[2]) break
      const move = d.points[1].price - d.points[0].price
      const x1 = p[2].x
      const x2 = Math.max(p[2].x + Math.abs(p[1].x - p[0].x), p[2].x + 60)
      ctx.setLineDash([])
      let prevY: number | null = null
      for (const lv of FIB_EXT_LEVELS) {
        const price = d.points[2].price + move * lv.l
        const y = c.y(price)
        if (prevY != null) {
          ctx.fillStyle = hexAlpha(lv.c, 0.08)
          ctx.fillRect(x1, Math.min(prevY, y), x2 - x1, Math.abs(y - prevY))
        }
        prevY = y
        ctx.strokeStyle = lv.c
        line(ctx, { x: x1, y }, { x: x2, y })
        label(ctx, `${lv.l} (${c.fmt(price)})`, x2 + 4, y, lv.c)
      }
      break
    }
    case 'rect': {
      if (!p[1]) break
      const x = Math.min(p[0].x, p[1].x)
      const y = Math.min(p[0].y, p[1].y)
      ctx.fillStyle = d.style.fill
      ctx.fillRect(x, y, Math.abs(p[1].x - p[0].x), Math.abs(p[1].y - p[0].y))
      ctx.strokeRect(x, y, Math.abs(p[1].x - p[0].x), Math.abs(p[1].y - p[0].y))
      break
    }
    case 'ellipse': {
      if (!p[1]) break
      ctx.beginPath()
      ctx.ellipse((p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2, Math.abs(p[1].x - p[0].x) / 2, Math.abs(p[1].y - p[0].y) / 2, 0, 0, Math.PI * 2)
      ctx.fillStyle = d.style.fill
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'brush': {
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.beginPath()
      p.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)))
      ctx.stroke()
      break
    }
    case 'text': {
      ctx.font = `${d.style.fontSize}px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, sans-serif`
      ctx.fillStyle = d.style.color
      ctx.textBaseline = 'top'
      ctx.textAlign = 'left'
      const lines = (d.style.text || 'Text').split('\n')
      lines.forEach((l, i) => ctx.fillText(l, p[0].x, p[0].y + i * d.style.fontSize * 1.25))
      if (selected || hovered) {
        const w = Math.max(...lines.map((l) => ctx.measureText(l).width))
        ctx.strokeStyle = 'rgba(41,98,255,0.6)'
        ctx.setLineDash([3, 3])
        ctx.lineWidth = 1
        ctx.strokeRect(p[0].x - 3, p[0].y - 3, w + 6, lines.length * d.style.fontSize * 1.25 + 6)
      }
      break
    }
    case 'pricerange':
    case 'measure': {
      if (!p[1]) break
      const up = d.points[1].price >= d.points[0].price
      const color = d.type === 'measure' ? (up ? '#2962ff' : '#f23645') : d.style.color
      const x = Math.min(p[0].x, p[1].x)
      const y = Math.min(p[0].y, p[1].y)
      const w = Math.abs(p[1].x - p[0].x)
      const h = Math.abs(p[1].y - p[0].y)
      ctx.fillStyle = hexAlpha(color, 0.18)
      ctx.fillRect(x, y, w, h)
      ctx.setLineDash([])
      ctx.strokeStyle = color
      ctx.lineWidth = 1
      const mx = (p[0].x + p[1].x) / 2
      arrow(ctx, { x: mx, y: p[0].y }, { x: mx, y: p[1].y })
      if (d.type === 'measure') {
        const my = (p[0].y + p[1].y) / 2
        arrow(ctx, { x: p[0].x, y: my }, { x: p[1].x, y: my })
      } else {
        line(ctx, { x, y: p[0].y }, { x: x + w, y: p[0].y })
        line(ctx, { x, y: p[1].y }, { x: x + w, y: p[1].y })
      }
      const diff = d.points[1].price - d.points[0].price
      const pct = (diff / d.points[0].price) * 100
      let text = `${diff >= 0 ? '+' : ''}${c.fmt(diff)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`
      if (d.type === 'measure') {
        const bars = c.bars(d.points[0].time, d.points[1].time)
        text += `\n${bars} bars, ${fmtDuration(d.points[1].time - d.points[0].time)}`
      }
      label(ctx, text, mx, up ? y - 6 : y + h + 6, '#fff', color, 'center', up ? 'bottom' : 'top')
      break
    }
    case 'long':
    case 'short': {
      if (d.points.length < 3) break
      const entry = d.points[0].price
      const target = d.points[1].price
      const stop = d.points[2].price
      const x1 = p[0].x
      const x2 = p[1].x
      const ye = p[0].y
      const yt = p[1].y
      const ys = p[2].y
      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(8,153,129,0.22)'
      ctx.fillRect(Math.min(x1, x2), Math.min(ye, yt), Math.abs(x2 - x1), Math.abs(yt - ye))
      ctx.fillStyle = 'rgba(242,54,69,0.22)'
      ctx.fillRect(Math.min(x1, x2), Math.min(ye, ys), Math.abs(x2 - x1), Math.abs(ys - ye))
      ctx.strokeStyle = '#787b86'
      ctx.lineWidth = 1
      line(ctx, { x: x1, y: ye }, { x: x2, y: ye })
      const reward = Math.abs(target - entry)
      const risk = Math.abs(entry - stop)
      const mx = (x1 + x2) / 2
      const tPct = ((target - entry) / entry) * 100
      const sPct = ((stop - entry) / entry) * 100
      label(ctx, `Target: ${c.fmt(target)} (${tPct.toFixed(2)}%)`, mx, yt + (d.type === 'long' ? -4 : 4), '#fff', '#089981', 'center', d.type === 'long' ? 'bottom' : 'top')
      label(ctx, `Stop: ${c.fmt(stop)} (${sPct.toFixed(2)}%)`, mx, ys + (d.type === 'long' ? 4 : -4), '#fff', '#f23645', 'center', d.type === 'long' ? 'top' : 'bottom')
      if (selected || hovered) {
        label(ctx, `Entry ${c.fmt(entry)}  ·  R:R ${risk ? (reward / risk).toFixed(2) : '∞'}`, mx, ye, '#fff', 'rgba(120,123,134,0.9)', 'center')
      }
      break
    }
  }
  if (d.style.text && d.type !== 'text' && p[1]) {
    label(ctx, d.style.text, (p[0].x + p[1].x) / 2, (p[0].y + p[1].y) / 2 - 8, d.style.color, undefined, 'center', 'bottom')
  }
  ctx.restore()
  if (selected) drawHandles(ctx, handles(d, c))
}

function arrow(ctx: CanvasRenderingContext2D, a: Pt, b: Pt) {
  line(ctx, a, b)
  const ang = Math.atan2(b.y - a.y, b.x - a.x)
  const s = 7
  ctx.beginPath()
  ctx.moveTo(b.x, b.y)
  ctx.lineTo(b.x - s * Math.cos(ang - 0.45), b.y - s * Math.sin(ang - 0.45))
  ctx.moveTo(b.x, b.y)
  ctx.lineTo(b.x - s * Math.cos(ang + 0.45), b.y - s * Math.sin(ang + 0.45))
  ctx.stroke()
}

function drawHandles(ctx: CanvasRenderingContext2D, hs: Pt[]) {
  ctx.save()
  ctx.setLineDash([])
  for (const h of hs) {
    ctx.beginPath()
    ctx.arc(h.x, h.y, HANDLE_R, 0, Math.PI * 2)
    ctx.fillStyle = '#131722'
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#2962ff'
    ctx.stroke()
  }
  ctx.restore()
}

export function hexAlpha(color: string, a: number): string {
  if (color.startsWith('#') && color.length === 7) {
    const n = parseInt(color.slice(1), 16)
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
  }
  return color
}

function distSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

function inRect(p: Pt, a: Pt, b: Pt, pad = 0): boolean {
  return p.x >= Math.min(a.x, b.x) - pad && p.x <= Math.max(a.x, b.x) + pad && p.y >= Math.min(a.y, b.y) - pad && p.y <= Math.max(a.y, b.y) + pad
}

export type Hit = { part: 'handle'; index: number } | { part: 'body' }

/** Returns what part of a drawing (if any) lies under the pointer. */
export function hitTest(d: Drawing, c: Conv, m: Pt, ctx?: CanvasRenderingContext2D | null): Hit | null {
  const T = 6
  const hs = handles(d, c)
  for (let i = 0; i < hs.length; i++) if (Math.hypot(hs[i].x - m.x, hs[i].y - m.y) <= HANDLE_R + 3) return { part: 'handle', index: i }
  const p = pts(d, c)
  switch (d.type) {
    case 'trendline':
    case 'measure':
    case 'pricerange':
      if (d.type !== 'trendline' && p[1] && inRect(m, p[0], p[1])) return { part: 'body' }
      return p[1] && distSeg(m, p[0], p[1]) <= T ? { part: 'body' } : null
    case 'ray':
    case 'extended': {
      if (!p[1]) return null
      const [a, b] = extendLine(p[0], p[1], c.w, c.h, d.type === 'extended')
      return distSeg(m, a, b) <= T ? { part: 'body' } : null
    }
    case 'hline':
      return Math.abs(m.y - p[0].y) <= T ? { part: 'body' } : null
    case 'vline':
      return Math.abs(m.x - p[0].x) <= T ? { part: 'body' } : null
    case 'channel': {
      if (!p[1]) return null
      const dy = p[2] ? p[2].y - p[0].y : 0
      const a2 = { x: p[0].x, y: p[0].y + dy }
      const b2 = { x: p[1].x, y: p[1].y + dy }
      if (distSeg(m, p[0], p[1]) <= T || distSeg(m, a2, b2) <= T) return { part: 'body' }
      // inside the band
      const minX = Math.min(p[0].x, p[1].x)
      const maxX = Math.max(p[0].x, p[1].x)
      if (m.x < minX || m.x > maxX || maxX === minX) return null
      const t = (m.x - p[0].x) / (p[1].x - p[0].x)
      const y1 = p[0].y + t * (p[1].y - p[0].y)
      const y2 = y1 + dy
      return m.y >= Math.min(y1, y2) && m.y <= Math.max(y1, y2) ? { part: 'body' } : null
    }
    case 'fib':
      return p[1] && inRect(m, p[0], p[1], T) ? { part: 'body' } : null
    case 'fibext': {
      if (!p[2]) return null
      const move = d.points[1].price - d.points[0].price
      const ys = FIB_EXT_LEVELS.map((l) => c.y(d.points[2].price + move * l.l))
      const x2 = Math.max(p[2].x + Math.abs(p[1].x - p[0].x), p[2].x + 60)
      if (m.x >= p[2].x && m.x <= x2 && m.y >= Math.min(...ys) && m.y <= Math.max(...ys)) return { part: 'body' }
      return distSeg(m, p[0], p[1]) <= T || distSeg(m, p[1], p[2]) <= T ? { part: 'body' } : null
    }
    case 'rect':
      return p[1] && inRect(m, p[0], p[1], T) ? { part: 'body' } : null
    case 'ellipse': {
      if (!p[1]) return null
      const cx = (p[0].x + p[1].x) / 2
      const cy = (p[0].y + p[1].y) / 2
      const rx = Math.abs(p[1].x - p[0].x) / 2 + T
      const ry = Math.abs(p[1].y - p[0].y) / 2 + T
      return ((m.x - cx) / rx) ** 2 + ((m.y - cy) / ry) ** 2 <= 1 ? { part: 'body' } : null
    }
    case 'brush':
      for (let i = 1; i < p.length; i++) if (distSeg(m, p[i - 1], p[i]) <= T) return { part: 'body' }
      return null
    case 'text': {
      let w = 60
      const lines = (d.style.text || 'Text').split('\n')
      if (ctx) {
        ctx.font = `${d.style.fontSize}px sans-serif`
        w = Math.max(...lines.map((l) => ctx.measureText(l).width))
      }
      return inRect(m, p[0], { x: p[0].x + w, y: p[0].y + lines.length * d.style.fontSize * 1.25 }, 4) ? { part: 'body' } : null
    }
    case 'long':
    case 'short':
      if (p.length < 3) return null
      return inRect(m, { x: p[0].x, y: Math.min(p[1].y, p[2].y) }, { x: p[1].x, y: Math.max(p[1].y, p[2].y) }) ? { part: 'body' } : null
  }
  return null
}

/** Moves a handle of a drawing to a new anchor. */
export function moveHandle(d: Drawing, index: number, a: Anchor, lineAt?: (t: number) => number): Anchor[] {
  const pts = d.points.map((p) => ({ ...p }))
  switch (d.type) {
    case 'channel':
      if (index === 2 && lineAt) {
        const off = a.price - lineAt(a.time)
        pts[2] = { time: pts[0].time, price: pts[0].price + off }
        return pts
      }
      if (index < 2 && pts[2]) {
        // keep channel width
        const off = pts[2].price - pts[0].price
        pts[index] = a
        pts[2] = { time: pts[0].time, price: pts[0].price + off }
        return pts
      }
      break
    case 'long':
    case 'short':
      if (index === 0) {
        const dt = pts[1].time
        const dTarget = pts[1].price - pts[0].price
        const dStop = pts[2].price - pts[0].price
        pts[0] = a
        if (a.time >= dt) pts[1].time = pts[2].time = a.time + (dt - d.points[0].time)
        pts[1].price = a.price + dTarget
        pts[2].price = a.price + dStop
        return pts
      }
      pts[index] = { time: a.time, price: a.price }
      pts[1].time = pts[2].time = Math.max(a.time, pts[0].time)
      return pts
    case 'brush':
      return pts
  }
  pts[index] = a
  return pts
}

export function lineAtFactory(d: Drawing): (t: number) => number {
  const [a, b] = d.points
  return (t: number) => (b && b.time !== a.time ? a.price + ((t - a.time) * (b.price - a.price)) / (b.time - a.time) : a.price)
}
