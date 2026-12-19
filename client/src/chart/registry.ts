// Live chart controllers by layout slot, plus the crosshair bus used to sync charts.
import { Emitter } from '../lib/emitter'
import type { ChartController } from './ChartController'

export const controllers = new Map<number, ChartController>()
export const controllerChanged = new Emitter<number>()

export const crosshairBus = new Emitter<{ from: number; time: number | null; price: number | null }>()

export function activeController(active: number): ChartController | undefined {
  return controllers.get(active)
}

// Exposed in development builds only, for debugging and automated UI checks.
if (import.meta.env.DEV) (window as unknown as { __tickframe: unknown }).__tickframe = { controllers }
