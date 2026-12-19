import type { DrawingType } from '../../types'

export interface ToolMeta {
  type: DrawingType
  label: string
  /** Points placed by clicks. 0 = freehand (brush). */
  points: number
  shortcut?: string
}

export const DRAWING_TOOLS: Record<DrawingType, ToolMeta> = {
  trendline: { type: 'trendline', label: 'Trend Line', points: 2, shortcut: 'Alt+T' },
  ray: { type: 'ray', label: 'Ray', points: 2 },
  extended: { type: 'extended', label: 'Extended Line', points: 2 },
  hline: { type: 'hline', label: 'Horizontal Line', points: 1, shortcut: 'Alt+H' },
  vline: { type: 'vline', label: 'Vertical Line', points: 1, shortcut: 'Alt+V' },
  channel: { type: 'channel', label: 'Parallel Channel', points: 3 },
  fib: { type: 'fib', label: 'Fib Retracement', points: 2, shortcut: 'Alt+F' },
  fibext: { type: 'fibext', label: 'Trend-Based Fib Extension', points: 3 },
  rect: { type: 'rect', label: 'Rectangle', points: 2, shortcut: 'Alt+Shift+R' },
  ellipse: { type: 'ellipse', label: 'Ellipse', points: 2 },
  brush: { type: 'brush', label: 'Brush', points: 0 },
  text: { type: 'text', label: 'Text', points: 1 },
  pricerange: { type: 'pricerange', label: 'Price Range', points: 2 },
  long: { type: 'long', label: 'Long Position', points: 1 },
  short: { type: 'short', label: 'Short Position', points: 1 },
  measure: { type: 'measure', label: 'Measure', points: 2 },
}

export const FIB_RETRACE_LEVELS = [
  { l: 0, c: '#787b86' },
  { l: 0.236, c: '#f23645' },
  { l: 0.382, c: '#ff9800' },
  { l: 0.5, c: '#4caf50' },
  { l: 0.618, c: '#089981' },
  { l: 0.786, c: '#00bcd4' },
  { l: 1, c: '#787b86' },
  { l: 1.618, c: '#2962ff' },
  { l: 2.618, c: '#f23645' },
]

export const FIB_EXT_LEVELS = [
  { l: 0, c: '#787b86' },
  { l: 0.618, c: '#ff9800' },
  { l: 1, c: '#089981' },
  { l: 1.618, c: '#2962ff' },
  { l: 2, c: '#9c27b0' },
  { l: 2.618, c: '#f23645' },
]
