// Core domain types shared across the app.

/** One OHLCV bar. `time` is the bar open time in UNIX seconds (UTC). */
export interface Bar {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type TimeframeId =
  | '1m' | '3m' | '5m' | '15m' | '30m' | '45m'
  | '1h' | '2h' | '4h' | '1d' | '1w' | '1M'

export type ChartType = 'candles' | 'hollow' | 'bars' | 'line' | 'area' | 'heikin'

export type AssetClass = 'crypto' | 'stock' | 'forex' | 'commodity' | 'index'

/** Identifies a data source. `binance` and `binanceus` are live; `demo` is synthetic. */
export type ExchangeId = 'binance' | 'binanceus' | 'demo'

export interface SymbolInfo {
  /** Exchange-native symbol, e.g. BTCUSDT */
  symbol: string
  exchange: ExchangeId
  base: string
  quote: string
  description: string
  assetClass: AssetClass
}

/** A fully qualified symbol key: "binance:BTCUSDT". */
export type SymbolKey = string

export interface Ticker {
  key: SymbolKey
  last: number
  open: number
  high: number
  low: number
  change: number
  changePct: number
  volume: number
  quoteVolume: number
  updated: number
}

export type LayoutId = '1' | '2v' | '2h' | '3' | '4'

// ---- Indicators ----------------------------------------------------------
export interface PlotStyle {
  color: string
  lineWidth: number
  visible: boolean
}

export interface IndicatorInstance {
  id: string
  type: string
  inputs: Record<string, number | string | boolean>
  plots: Record<string, PlotStyle>
  visible: boolean
}

// ---- Drawings -------------------------------------------------------------
export type DrawingType =
  | 'trendline' | 'hline' | 'vline' | 'ray' | 'extended' | 'channel'
  | 'fib' | 'fibext' | 'rect' | 'ellipse' | 'brush' | 'text'
  | 'pricerange' | 'long' | 'short' | 'measure'
  | 'highlighter' | 'arrowmarker' | 'arrow' | 'arrowup' | 'arrowdown'
  | 'rotrect' | 'path' | 'circle' | 'polyline' | 'triangle' | 'arc' | 'curve' | 'doublecurve'

export type ToolId = 'cursor' | 'cross' | DrawingType

export interface Anchor {
  time: number
  price: number
}

export interface DrawingStyle {
  color: string
  lineWidth: number
  lineStyle: 'solid' | 'dashed' | 'dotted'
  fill: string
  text: string
  fontSize: number
}

export interface Drawing {
  id: string
  type: DrawingType
  points: Anchor[]
  style: DrawingStyle
  locked?: boolean
}

// ---- Alerts ---------------------------------------------------------------
export type AlertCondition =
  | 'crossing' | 'crossing_up' | 'crossing_down' | 'greater' | 'less'
  | 'rsi_overbought' | 'rsi_oversold' | 'macd_cross_up' | 'macd_cross_down'
  | 'price_cross_sma' | 'price_cross_ema'

export interface AlertRule {
  id: string
  key: SymbolKey
  timeframe: TimeframeId
  condition: AlertCondition
  /** Price level for price conditions; RSI level for RSI conditions; MA length for MA conditions. */
  value: number
  /** RSI length for RSI conditions. */
  length?: number
  message: string
  once: boolean
  active: boolean
  createdAt: number
  lastTriggered?: number
}

export interface AlertEvent {
  id: string
  alertId: string
  key: SymbolKey
  message: string
  price: number
  time: number
}

// ---- Paper trading -------------------------------------------------------
export type Side = 'buy' | 'sell'
export type OrderType = 'market' | 'limit' | 'stop'

export interface Order {
  id: string
  key: SymbolKey
  side: Side
  type: OrderType
  qty: number
  price?: number
  takeProfit?: number
  stopLoss?: number
  status: 'open' | 'filled' | 'cancelled'
  createdAt: number
  filledAt?: number
  fillPrice?: number
}

export interface Position {
  key: SymbolKey
  qty: number // signed: >0 long, <0 short
  avgPrice: number
  takeProfit?: number
  stopLoss?: number
  openedAt: number
}

export interface Fill {
  id: string
  orderId: string
  key: SymbolKey
  side: Side
  qty: number
  price: number
  time: number
  realizedPnl: number
}

// ---- Chart slots ----------------------------------------------------------
export interface ChartSlot {
  key: SymbolKey
  timeframe: TimeframeId
  chartType: ChartType
  indicators: IndicatorInstance[]
}

export interface ChartSettings {
  upColor: string
  downColor: string
  wickUp: string
  wickDown: string
  background: string
  gridVisible: boolean
  gridColor: string
  showVolume: boolean
  priceScaleMode: 'normal' | 'log' | 'percent'
  sessionBreaks: boolean
  prevDayHighLow: boolean
  dailyOpen: boolean
  showCountdown: boolean
  watermark: boolean
}

export type DataMode = 'connecting' | 'live' | 'demo' | 'error'
