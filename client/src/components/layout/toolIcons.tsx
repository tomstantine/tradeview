/* oxlint-disable react/only-export-components -- icon constants module; the local <I> helper is not exported */
import type { ReactNode } from 'react'
import { Brush, Circle, Crosshair, MousePointer2, RectangleHorizontal, Ruler, Type } from 'lucide-react'
import type { ToolId } from '../../types'
import { DRAWING_TOOLS } from '../../chart/drawings/tools'

const I = ({ d, children }: { d?: string; children?: ReactNode }) => (
  <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
    {d && <path d={d} />}
    {children}
  </svg>
)

const dot = (x: number, y: number) => <circle cx={x} cy={y} r="1.8" fill="currentColor" stroke="none" />

export const ICONS: Record<ToolId, ReactNode> = {
  cross: <Crosshair size={20} strokeWidth={1.3} />,
  cursor: <MousePointer2 size={19} strokeWidth={1.3} />,
  trendline: <I d="M4 18L18 4">{dot(4, 18)}{dot(18, 4)}</I>,
  ray: <I d="M4 18L20 2">{dot(4, 18)}{dot(11, 11)}</I>,
  extended: <I d="M1 21L21 1">{dot(7, 15)}{dot(15, 7)}</I>,
  hline: <I d="M2 11h18">{dot(11, 11)}</I>,
  vline: <I d="M11 2v18">{dot(11, 11)}</I>,
  channel: <I d="M3 14L15 6M7 18L19 10">{dot(3, 14)}{dot(15, 6)}{dot(13, 14)}</I>,
  fib: <I d="M3 4h16M3 9h16M3 13h16M3 18h16"><path d="M5 18L17 4" strokeDasharray="2 2" /></I>,
  fibext: <I d="M3 18l5-12 4 7M12 6h8M12 10h8M12 14h8" />,
  rect: <RectangleHorizontal size={20} strokeWidth={1.3} />,
  ellipse: <Circle size={19} strokeWidth={1.3} />,
  brush: <Brush size={19} strokeWidth={1.3} />,
  text: <Type size={19} strokeWidth={1.3} />,
  pricerange: <I d="M11 3v16M8 6l3-3 3 3M8 16l3 3 3-3M4 3h14M4 19h14" />,
  long: <I d="M3 3h16v8H3zM3 11h16v8H3z"><path d="M3 7h16" opacity=".0" /><path d="M6 9l3-3 3 2 4-4" /></I>,
  short: <I d="M3 3h16v8H3zM3 11h16v8H3z"><path d="M6 13l3 3 3-2 4 4" /></I>,
  measure: <Ruler size={19} strokeWidth={1.3} />,
  highlighter: <I d="M5 19l3-1 9-9-3-3-9 9-1 3zM12 6l4 4M3 21h8" />,
  arrowmarker: <I d="M4 18l9-9-2-2h7v7l-2-2-9 9z" />,
  arrow: <I d="M4 18L17 5M10 5h7v7">{dot(4, 18)}</I>,
  arrowup: <I d="M11 3l7 8h-4v8H8v-8H4z" />,
  arrowdown: <I d="M11 19l7-8h-4V3H8v8H4z" />,
  rotrect: <I d="M11 2l9 9-9 9-9-9z">{dot(11, 2)}{dot(20, 11)}{dot(11, 20)}</I>,
  path: <I d="M3 15l5-5 5 5 6-8M15 7h4v4">{dot(3, 15)}{dot(8, 10)}{dot(13, 15)}</I>,
  circle: <I><circle cx="11" cy="11" r="8" />{dot(11, 11)}{dot(19, 11)}</I>,
  polyline: <I d="M5 6l7-2 6 5-3 8H5z">{dot(5, 6)}{dot(12, 4)}{dot(18, 9)}{dot(15, 17)}{dot(5, 17)}</I>,
  triangle: <I d="M5 4v14h13z">{dot(5, 4)}{dot(5, 18)}{dot(18, 18)}</I>,
  arc: <I d="M4 18C4 9 12 4 18 4L4 18z">{dot(4, 18)}{dot(18, 4)}</I>,
  curve: <I d="M4 18C5 9 10 5 18 4">{dot(4, 18)}{dot(18, 4)}</I>,
  doublecurve: <I d="M4 19C4 12 18 10 18 3">{dot(4, 19)}{dot(18, 3)}</I>,
}

export const NAMES: Record<ToolId, string> = {
  cross: 'Cross',
  cursor: 'Arrow',
  ...Object.fromEntries(Object.values(DRAWING_TOOLS).map((t) => [t.type, t.label + (t.shortcut ? ` (${t.shortcut})` : '')])),
} as Record<ToolId, string>

