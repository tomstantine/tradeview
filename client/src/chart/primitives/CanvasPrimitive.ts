import type {
  IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, ISeriesPrimitiveAxisView,
  PrimitivePaneViewZOrder, SeriesAttachedParameter, Time,
} from 'lightweight-charts'
import type { CanvasRenderingTarget2D } from 'fancy-canvas'

export type DrawFn = (ctx: CanvasRenderingContext2D, size: { width: number; height: number }) => void

/**
 * A series primitive that hands the pane canvas (in CSS pixels) to a callback.
 * The chart calls it on every repaint, so overlays stay in sync with scrolling and scaling.
 */
export class CanvasPrimitive implements ISeriesPrimitive<Time> {
  private requestUpdate: (() => void) | null = null
  private readonly view: IPrimitivePaneView
  private axisViews: ISeriesPrimitiveAxisView[] = []

  private background?: DrawFn

  constructor(draw: DrawFn, z: PrimitivePaneViewZOrder = 'top', background?: DrawFn) {
    this.background = background
    const renderer: IPrimitivePaneRenderer = {
      draw: (target: CanvasRenderingTarget2D) => {
        target.useMediaCoordinateSpace(({ context, mediaSize }) => draw(context, mediaSize))
      },
      drawBackground: this.background
        ? (target: CanvasRenderingTarget2D) => {
            target.useMediaCoordinateSpace(({ context, mediaSize }) => this.background?.(context, mediaSize))
          }
        : undefined,
    }
    this.view = { zOrder: () => z, renderer: () => renderer }
  }

  attached(p: SeriesAttachedParameter<Time>): void {
    this.requestUpdate = p.requestUpdate
  }

  detached(): void {
    this.requestUpdate = null
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.view]
  }

  setAxisViews(v: ISeriesPrimitiveAxisView[]) {
    this.axisViews = v
  }

  priceAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this.axisViews
  }

  update(): void {
    this.requestUpdate?.()
  }
}
