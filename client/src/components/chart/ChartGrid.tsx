import { ChartPane } from './ChartPane'
import { LAYOUT_COUNT, useApp } from '../../store/app'

const GRID: Record<string, string> = {
  '1': 'grid-cols-1 grid-rows-1',
  '2v': 'grid-cols-2 grid-rows-1',
  '2h': 'grid-cols-1 grid-rows-2',
  '3': 'grid-cols-2 grid-rows-2',
  '4': 'grid-cols-2 grid-rows-2',
}

export function ChartGrid() {
  const layout = useApp((s) => s.layout)
  const n = LAYOUT_COUNT[layout]
  return (
    <div className={`grid h-full min-h-0 w-full gap-px bg-tv-border ${GRID[layout]}`}>
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className={`min-h-0 min-w-0 ${layout === '3' && i === 0 ? 'row-span-2' : ''}`}>
          <ChartPane index={i} />
        </div>
      ))}
    </div>
  )
}
