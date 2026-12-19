import { useEffect, useState } from 'react'
import { TopBar, Logo } from './components/layout/TopBar'
import { LeftToolbar } from './components/layout/LeftToolbar'
import { ChartGrid } from './components/chart/ChartGrid'
import { FavoritesBar } from './components/chart/FavoritesBar'
import { RightSidebar } from './components/sidebar/RightSidebar'
import { BottomPanel } from './components/bottom/BottomPanel'
import { Dialogs } from './components/dialogs/Dialogs'
import { TooltipLayer } from './components/ui/Tooltip'
import { Toasts } from './components/ui/Toasts'
import { Spinner } from './components/ui/Spinner'
import { useApp } from './store/app'
import { probeExchange } from './services/market'
import { startSync } from './services/sync'
import { useAlertEngine } from './alerts/engine'
import { useTradingEngine } from './trading/engine'
import { useShortcuts } from './lib/shortcuts'
import { toast } from './store/toast'

/** First run: pick the first reachable live source, otherwise fall back to clearly labelled demo data. */
function useFirstRun() {
  const initialized = useApp((s) => s.initialized)
  const [status, setStatus] = useState('Connecting to market data…')
  useEffect(() => {
    if (initialized) return
    let alive = true
    ;(async () => {
      if (await probeExchange('binance')) {
        if (alive) useApp.getState().initDefaults('binance')
        return
      }
      setStatus('Binance is unreachable. Trying Binance.US…')
      if (await probeExchange('binanceus')) {
        if (alive) useApp.getState().initDefaults('binanceus')
        return
      }
      if (!alive) return
      useApp.getState().initDefaults('demo')
      toast('Live exchanges are unreachable from this network, so Tickframe is showing DEMO DATA. Prices are synthetic, not real market data.', 'info', undefined, 12000)
    })()
    return () => {
      alive = false
    }
  }, [initialized])
  return { initialized, status }
}

export default function App() {
  const { initialized, status } = useFirstRun()
  useShortcuts()
  useAlertEngine()
  useTradingEngine()
  useEffect(() => {
    void startSync()
    if (window.innerWidth < 768) useApp.setState({ rightPanel: null })
  }, [])

  if (!initialized) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <Logo />
        <Spinner />
        <div className="text-[13px] text-tv-muted">{status}</div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="relative flex min-h-0 flex-1">
        <LeftToolbar />
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <ChartGrid />
            <FavoritesBar />
          </div>
          <BottomPanel />
        </main>
        <RightSidebar />
      </div>
      <Dialogs />
      <TooltipLayer />
      <Toasts />
    </div>
  )
}
