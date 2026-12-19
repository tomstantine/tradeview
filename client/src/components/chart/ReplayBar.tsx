import { useEffect } from 'react'
import { Pause, Play, SkipForward, X, MousePointerClick } from 'lucide-react'
import type { ChartController } from '../../chart/ChartController'
import { useUi } from '../../store/ui'

const SPEEDS = [1, 2, 5, 10]

/** Bar replay controls: pick a start bar, then play or step through history. */
export function ReplayBar({ ctrl, index }: { ctrl: ChartController; index: number }) {
  const replay = useUi((s) => (s.replay?.slot === index ? s.replay : null))
  const setReplay = useUi((s) => s.setReplay)

  useEffect(() => {
    if (!replay?.playing) return
    const id = setInterval(() => {
      if (!ctrl.replayStep(1)) {
        const r = useUi.getState().replay
        if (r) setReplay({ ...r, playing: false })
      }
    }, 1000 / replay.speed)
    return () => clearInterval(id)
  }, [replay?.playing, replay?.speed, ctrl, setReplay])

  if (!replay) return null
  const exit = () => {
    ctrl.setReplay(null)
    setReplay(null)
  }

  return (
    <div className="absolute bottom-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-md border border-tv-border bg-tv-panel px-2 py-1 shadow-xl">
      {replay.phase === 'pick' ? (
        <span className="flex items-center gap-2 px-2 text-[13px] text-tv-text">
          <MousePointerClick size={15} className="text-tv-blue" /> Click a bar on the chart to start the replay
        </span>
      ) : (
        <>
          <button
            className="flex h-8 items-center gap-1 rounded px-2 text-[12px] hover:bg-tv-hover"
            data-tip="Select a different start bar"
            onClick={() => {
              ctrl.startReplayPick()
              setReplay({ ...replay, phase: 'pick', playing: false })
            }}
          >
            <MousePointerClick size={15} /> Select bar
          </button>
          <button className="flex h-8 w-8 items-center justify-center rounded hover:bg-tv-hover" data-tip={replay.playing ? 'Pause' : 'Play'} onClick={() => setReplay({ ...replay, playing: !replay.playing })}>
            {replay.playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button className="flex h-8 w-8 items-center justify-center rounded hover:bg-tv-hover" data-tip="Forward one bar (Shift+→)" onClick={() => ctrl.replayStep(1)}>
            <SkipForward size={16} />
          </button>
          <select
            className="h-7 rounded border border-tv-border bg-tv-bg px-1 text-[12px]"
            value={replay.speed}
            onChange={(e) => setReplay({ ...replay, speed: Number(e.target.value) })}
            aria-label="Replay speed"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}x
              </option>
            ))}
          </select>
        </>
      )}
      <button className="ml-1 flex h-8 w-8 items-center justify-center rounded text-tv-muted hover:bg-tv-hover hover:text-tv-text" data-tip="Exit replay" onClick={exit}>
        <X size={16} />
      </button>
    </div>
  )
}
