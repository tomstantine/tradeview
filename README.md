# Tickframe

A desktop-style trading terminal for the browser: live Binance candlestick charts, 20+ indicators and price-action
tools, a full drawing toolbar, multi-chart layouts, alerts, paper trading, a strategy tester and a small scripting
language. The layout and interaction model follow professional charting terminals; the code, name and visual assets
are original.

> **Data honesty.** Charts on Binance or Binance.US symbols show real exchange data streamed over WebSocket and are
> marked **LIVE**. If those exchanges cannot be reached (some countries and networks block them), Tickframe switches to
> its **DEMO DATA** provider: deterministic synthetic prices generated in the browser. Demo data is labelled in the top
> bar, the chart legend, a chart watermark, the watchlist and every trading table. It is never presented as real.

---

## Contents

1. [Features](#features)
2. [Project structure](#project-structure)
3. [Installation](#installation)
4. [Environment configuration](#environment-configuration)
5. [Architecture](#architecture)
6. [API documentation](#api-documentation)
7. [Database schema](#database-schema)
8. [Testing](#testing)
9. [Keyboard shortcuts](#keyboard-shortcuts)
10. [Known limitations](#known-limitations)

---

## Features

| Area | What works |
| --- | --- |
| **Chart** | Candles, hollow candles, bars, line, area, Heikin Ashi · volume · OHLC legend · price/time scales · crosshair · grid · wheel zoom, drag scroll, pinch · log and percent scales · bar-close countdown · symbol watermark · lazy loading of older history when you scroll left |
| **Timeframes** | 1m 3m 5m 15m 30m **45m** 1H 2H 4H 1D 1W 1M (45m is built from 15m bars because Binance has no 45m interval) · type a number to switch |
| **Indicators** | SMA, EMA, Bollinger Bands, Supertrend, Ichimoku Cloud, Parabolic SAR, RSI, MACD, Stochastic, CCI, Williams %R, Volume, Volume SMA, OBV, VWAP. Each: add/remove, multiple instances, inputs, colours, thickness, per-plot and whole-indicator visibility. All computed from the loaded OHLCV bars. |
| **Price action** | Market structure (HH/HL/LH/LL, BOS, CHoCH), order blocks, fair value gaps, supply & demand zones, support & resistance, auto trendlines, auto Fibonacci, volume profile of the visible range (POC + value area). Configurable like indicators. |
| **Drawings** | Cross / arrow cursor, trend line, ray, extended line, horizontal and vertical line, parallel channel, Fib retracement, trend-based Fib extension, brush, highlighter, arrow marker, arrow, arrow mark up and down, rectangle, rotated rectangle, path, circle, ellipse, polyline (click the first point to close it), triangle, arc, curve, double curve, text, price range, long and short position, measure (path and polyline finish with a double-click or Enter) · star tools in the group menus to add them to a floating, draggable favorites toolbar · magnet (or hold Ctrl) · stay-in-drawing mode · lock · hide · remove all · select, drag, resize, clone, per-drawing lock, settings dialog, Delete key · saved per symbol across timeframes |
| **Layouts** | 1, 2 (side by side or stacked), 3 and 4 charts · sync symbol, interval and crosshair · save, load and delete named layouts · indicator templates |
| **Levels** | Session (day) separators, previous day high/low, daily open, alert lines, order and position lines with TP/SL |
| **Market data** | Provider abstraction (`MarketProvider`) with Binance, Binance.US and Demo providers · REST history + WebSocket streaming · symbol search across sources and asset classes · request de-duplication and caching (browser and server) |
| **Watchlist** | Multiple lists, add/remove, drag to reorder, favourites, live last/change/volume with tick flashes, symbol details, market overview (gainers, losers, most active, breadth), news headlines (via server) |
| **Alerts** | Price crossing / crossing up / down / above / below, RSI overbought/oversold, MACD signal crosses, price crossing SMA/EMA · once or once per bar · toast, sound and desktop notification · history log |
| **Paper trading** | Market, limit and stop orders with TP/SL · one-click BUY/SELL on the chart · positions with live P&L, close, edit brackets · trade history · 100,000 USD virtual account |
| **Strategy tester** | MA crossover, RSI reversal, MACD cross, Supertrend flip, Bollinger reversion, or your script's signals · next-bar-open fills (no look-ahead) · commission, sizing, shorts · net profit, win rate, profit factor, drawdown, Sharpe, equity curve, trade list, trades plotted on the chart |
| **Script editor** | *Tickscript*: JavaScript over whole series with `sma ema rsi macd bb atr highest lowest crossover crossunder plot hline signal study …`. Add to chart, update, save scripts. Not Pine Script compatible. |
| **Bar replay** | Pick a bar, then play (1–10×) or step forward through history |
| **UX** | Dark terminal theme · tooltips · context menus · keyboard shortcuts · undo/redo for drawings and indicators · toasts · loading, empty and error states · snapshot to PNG · fullscreen · responsive down to phone width |
| **Persistence** | Everything is saved in the browser. With the server running it also syncs to PostgreSQL (or a JSON file). |

---

## Project structure

```
tickframe/
├── package.json                 root scripts (install:all, build, test, …)
├── client/                      React + TypeScript + Vite + Tailwind + Zustand
│   ├── src/
│   │   ├── App.tsx              shell: top bar, toolbars, chart grid, panels, engines
│   │   ├── types/               domain types (Bar, Drawing, IndicatorInstance, AlertRule, Order…)
│   │   ├── lib/                 formatting, timeframes, symbol keys, ids, shortcuts, emitter
│   │   ├── services/
│   │   │   ├── market/          MarketProvider interface, Binance + Demo providers,
│   │   │   │                    stream client, caching, aggregation, ticker store
│   │   │   ├── api.ts           backend client (optional)
│   │   │   ├── sync.ts          browser ⇄ server persistence
│   │   │   └── prices.ts        latest-price bus for alerts and paper trading
│   │   ├── indicators/          calc.ts (pure maths), registry.ts (definitions), defs.ts
│   │   ├── analysis/            swings, market structure, OB, FVG, S/D, S/R, trendlines
│   │   ├── chart/
│   │   │   ├── ChartController.ts   imperative wrapper around Lightweight Charts
│   │   │   ├── primitives/      canvas primitive for overlays and drawings
│   │   │   ├── drawings/        tool metadata, rendering, hit testing
│   │   │   └── registry.ts      live controllers + crosshair sync bus
│   │   ├── alerts/engine.ts     alert evaluation and notifications
│   │   ├── trading/             paper-trading engine, backtester
│   │   ├── script/engine.ts     Tickscript runtime
│   │   ├── store/               Zustand stores (app, alerts, trading, scripts, ui, toast)
│   │   └── components/          layout/, chart/, sidebar/, bottom/, dialogs/, ui/
│   └── test/                    indicator, analysis, backtest, script, data tests
└── server/                      Node + Express + ws + pg
    ├── src/
    │   ├── index.ts             HTTP server, routes, static client in production
    │   ├── config.ts            environment
    │   ├── cache.ts             TTL cache with in-flight de-duplication
    │   ├── routes/              market proxy, news, user data
    │   ├── ws/relay.ts          Binance stream relay (one upstream, many clients)
    │   └── db/                  schema.sql, repo.ts (PostgreSQL + JSON file), migrate.ts
    ├── test/                    REST API tests (file store, optional PostgreSQL)
    └── .env.example
```

---

## Installation

Requirements: **Node.js 20+** (22 recommended). PostgreSQL 13+ is optional.

```bash
# 1. Install both packages
npm run install:all

# 2. (optional) configure the server
cp server/.env.example server/.env      # edit DATABASE_URL if you use PostgreSQL

# 3. Run in development: two terminals
npm run dev:server                      # API + WebSocket relay on :8787
npm run dev:client                      # UI on http://localhost:5173 (proxies /api and /ws)
```

The client also runs **without the server**: it then talks to Binance directly from the browser and keeps data in
localStorage. News and server-side sync need the server.

**Production build** (one process serves the API and the built UI):

```bash
npm run build
npm start                                # http://localhost:8787
```

**PostgreSQL quick start**

```bash
createuser tickframe -P                  # password: tickframe
createdb tickframe -O tickframe
echo "DATABASE_URL=postgres://tickframe:tickframe@localhost:5432/tickframe" >> server/.env
npm --prefix server run db:migrate       # the server also applies the schema on start
```

---

## Environment configuration

`server/.env` (see `server/.env.example`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `8787` | API port. The Vite dev server proxies `/api` and `/ws` here (override with `TICKFRAME_API` when starting Vite). |
| `DATABASE_URL` | *(empty)* | PostgreSQL URL. Empty = JSON file storage. |
| `DATA_FILE` | `./data/store.json` | JSON store when no database is configured. |
| `BINANCE_REST`, `BINANCE_WS` | Binance global endpoints | Upstream for the `binance` source. |
| `BINANCEUS_REST`, `BINANCEUS_WS` | Binance.US endpoints | Upstream for the `binanceus` source. |
| `NEWS_FEEDS` | CoinDesk, Cointelegraph, Decrypt RSS | Comma-separated RSS feeds for the news panel. |
| `SERVE_CLIENT` | `true` | Serve `client/dist` from the API server. |

The client has no required variables.

---

## Architecture

### Component hierarchy

```
App
├── TopBar ─ symbol search · intervals · chart type · indicators · templates · alert · replay · undo/redo
│            data status · layout & sync · save/load · settings · snapshot · fullscreen · profile
├── LeftToolbar ─ tool groups with fly-outs · zoom · magnet · stay-in-draw · lock · hide · remove
├── ChartGrid ─ ChartPane × (1–4)
│   └── ChartPane ─ ChartController (canvas) · Legend (OHLC, BUY/SELL, indicator rows)
│                   ChartContextMenu · ReplayBar · loading / error overlays
├── BottomPanel ─ Watchlist details · Alerts · Trading history · Orders · Positions
│                 Strategy tester (lazy) · Script editor (lazy)
├── RightSidebar ─ Watchlist (+ details) · Alerts · Symbol details · Market overview · News
├── Dialogs ─ symbol search · indicators · indicator settings · drawing settings · alert
│             chart settings · layouts · shortcuts · interval
└── TooltipLayer · Toasts
```

### Data flow

```
MarketProvider (Binance | Binance.US | Demo)
   │  REST klines ──► loadBars() ── cache + 45m aggregation ──► ChartController.setBars()
   │  WS kline    ──► subscribeBars() ─────────────────────────► ChartController.pushBar()
   │                                          └─► priceBus ──► alert engine, paper trading
   │  WS !miniTicker@arr ──► tickerStore (throttled 250 ms) ──► watchlist, overview, details
   ▼
(optional) Tickframe server: caching REST proxy + one upstream WebSocket per exchange

Zustand stores ── React components (layout, settings, drawings, indicators, alerts, orders)
      │                  │
      │                  └── ChartPane effects push changes into ChartController (imperative)
      └── persist → localStorage, and sync.ts → REST → PostgreSQL / JSON file
```

**Performance choices**

- The chart is driven imperatively: React never re-renders on ticks. Streaming bars call `series.update()` and only
  the last points of each indicator plot are updated.
- Drawings and analysis overlays are canvas *series primitives* painted inside the chart's own render loop, so they
  move with zoom and scroll at no extra cost. Dragging a drawing updates the controller's local copy and writes to the
  store once on release.
- Ticker updates for thousands of symbols are batched and broadcast at most four times a second; legend updates
  re-render only the legend.
- History is loaded 1,000 bars at a time, with older pages fetched when you scroll near the left edge.
- Strategy tester and script editor are lazy-loaded; Lightweight Charts is split into its own chunk.
- Requests are de-duplicated and cached on both sides (client 60 s for the latest window, server 2 s latest / 1 h
  historical windows).

### Adding a market data provider

Implement `MarketProvider` in `client/src/services/market/types.ts` (ping, listSymbols, fetchBars, fetchTickers,
subscribeKline, subscribeTickers), set `live` honestly, register it in `PROVIDERS` in `services/market/index.ts`
and add its `ExchangeId` in `types/index.ts`. Stocks, forex, commodities and indices are modelled by `assetClass`
already; the demo provider includes synthetic examples of each.

---

## API documentation

All endpoints are JSON. There is no authentication yet: every request belongs to the single `local` user.

### Health

`GET /api/health` → `{ ok: true, storage: "postgres" | "file", streams: { binance: n, binanceus: n }, time }`

### Market data proxy

`GET /api/market/{binance|binanceus}/api/v3/{path}` forwards read-only Binance endpoints with caching:

| Path | Cache |
| --- | --- |
| `ping` | 10 s |
| `ticker/24hr` | 3 s |
| `klines?symbol=BTCUSDT&interval=1h&limit=1000[&endTime=ms]` | 2 s for the latest window, 1 h for past windows |
| `exchangeInfo` | 1 h |

Errors: `{ error, msg }` with the upstream status, or `502` when the exchange is unreachable.

### Streaming relay

`ws://host/ws/{binance|binanceus}` speaks Binance's combined-stream protocol, so the client code is the same with or
without the server:

```jsonc
// client → server
{ "method": "SUBSCRIBE", "params": ["btcusdt@kline_1m", "!miniTicker@arr"], "id": 1 }
{ "method": "UNSUBSCRIBE", "params": ["btcusdt@kline_1m"], "id": 2 }
// server → client
{ "stream": "btcusdt@kline_1m", "data": { "k": { "t": 1700000000000, "o": "…", "h": "…", "l": "…", "c": "…", "v": "…", "x": false } } }
```

The server keeps one upstream connection per exchange, reference-counts streams, batches subscription changes
(Binance allows 5 messages/s) and reconnects with back-off.

### News

`GET /api/news` → `{ items: [{ title, link, source, published }] }` (RSS, cached 5 minutes).

### User data

| Method | Path | Body |
| --- | --- | --- |
| `GET` | `/api/watchlists` | – → `[{ id, name, keys[] }]` |
| `PUT` / `DELETE` | `/api/watchlists/:id` | `{ id, name, keys[] }` |
| `GET` | `/api/layouts` | – → `[{ id, name, layout, slots[], savedAt }]` |
| `PUT` / `DELETE` | `/api/layouts/:id` | layout object |
| `GET` | `/api/templates` | – → `[{ id, name, indicators[] }]` |
| `PUT` / `DELETE` | `/api/templates/:id` | template object |
| `GET` | `/api/alerts` | – → `[{ id, key, timeframe, condition, value, length?, message, once, active, createdAt, lastTriggered? }]` |
| `PUT` / `DELETE` | `/api/alerts/:id` | alert object |
| `GET` | `/api/alert-events` | – → `[{ id, alertId, key, message, price, time }]` |
| `PUT` / `DELETE` | `/api/alert-events/:id` | event object |
| `GET` | `/api/drawings` | – → `{ "binance:BTCUSDT": [drawing…] }` |
| `PUT` | `/api/drawings/:symbolKey` | `[drawing…]` |
| `GET` / `PUT` | `/api/state/{workspace\|paper\|scripts}` | `{ data }` |

`PUT` returns `204`; the body's `id` must match the URL.

---

## Database schema

The full DDL is in [`server/src/db/schema.sql`](server/src/db/schema.sql) and is applied automatically.

| Table | Key columns |
| --- | --- |
| `users` | `id`, `display_name` (a `local` row is created) |
| `watchlists` | `id`, `user_id`, `name`, `symbols TEXT[]` (ordered symbol keys) |
| `chart_layouts` | `id`, `user_id`, `name`, `layout` (`1/2v/2h/3/4`), `slots JSONB`, `saved_at` |
| `indicator_templates` | `id`, `user_id`, `name`, `indicators JSONB` |
| `drawings` | `(user_id, symbol_key)` PK, `items JSONB` — drawings are per symbol, shown on every timeframe |
| `alerts` | `id`, `user_id`, `symbol_key`, `timeframe`, `condition`, `value`, `length`, `message`, `once`, `active`, `created_at`, `last_triggered` |
| `alert_events` | `id`, `user_id`, `alert_id`, `symbol_key`, `message`, `price`, `triggered_at` |
| `user_state` | `(user_id, doc)` PK, `data JSONB` — `workspace` (open charts, settings), `paper` (paper account), `scripts` |

Symbol keys are `exchange:SYMBOL`, for example `binance:BTCUSDT` or `demo:AAPL`.

---

## Testing

```bash
npm test                                  # client + server unit tests
npm --prefix client test                  # indicators, analysis, backtester, scripts, data
TEST_DATABASE_URL=postgres://… npm --prefix server test   # also runs the API against PostgreSQL
npm run typecheck                         # TypeScript, both packages
npm --prefix client run lint              # oxlint
```

What the tests cover: SMA/EMA/RSI (against Wilder's reference data), Bollinger, MACD, Stochastic, Williams %R, CCI,
OBV, VWAP session reset, Supertrend flips, Parabolic SAR, Heikin Ashi, cross detection, fair value gaps and their
fill, swing pivots and break of structure, no look-ahead in the backtester, the example script, 45-minute
aggregation and demo-data determinism; and the REST API end to end on both storage back ends.

**Manual checklist** (verified in headless Chrome against demo data and the Postgres backend during development; the live Binance path could not be reached from the build sandbox, so check it on your own network first):

1. Add each indicator from **Indicators** (`/`); open its settings from the legend, change inputs and colours, hide it, remove it, undo.
2. Use every drawing tool, then select, drag, resize, double-click for settings, right-click → clone / lock / remove, `Delete`.
3. Switch chart types and all intervals; scroll left to load older history.
4. Switch to the 4-chart layout, turn on symbol/interval sync, move the crosshair.
5. Create a price alert just above the last price and wait for it to fire; check the log.
6. BUY on the chart, add TP/SL in Positions, place a limit order via right-click, watch it fill.
7. Run each strategy in **Strategy Tester**; toggle trades on the chart.
8. In **Script Editor**, click **Add to chart**, edit, **Update on chart**, then backtest *Script signals*.
9. Start **Replay**, click a bar, play and step.
10. Reload the page: layout, drawings, indicators, alerts and the paper account persist.

---

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| any letter | Symbol search |
| a number, Enter | Change interval (`5`, `15`, `1h`, `D`, `W`) |
| `/` | Indicators |
| `Alt+T` / `Alt+H` / `Alt+V` / `Alt+F` / `Alt+Shift+R` | Trend line / horizontal / vertical / Fib / rectangle |
| `Alt+A` | Create alert |
| `Alt+R` | Reset chart view |
| `Esc` | Cancel drawing, back to cursor |
| `Delete` / `Backspace` | Remove selected drawing |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+S` | Save layout |
| `Shift+F` | Fullscreen |
| `Shift+→` | Replay: next bar |
| hold `Ctrl` while drawing | Temporary magnet |
| `?` | Shortcut list |

---

## Known limitations

- **Region and network blocks.** Binance blocks some countries (including the US for binance.com; use Binance.US)
  and some networks block both. Tickframe then shows labelled demo data. Point `BINANCE_REST/WS` at a mirror if you
  have one.
- **Single local user.** There is no sign-in yet; the server stores one user's data. Add authentication before
  exposing the server to the internet.
- **Alerts run in the browser** while Tickframe is open. Server-side alert evaluation (for alerts while the tab is
  closed) is not implemented.
- **Paper trading only.** No orders are sent to any exchange.
- **Tickscript is not Pine Script.** It is a small JavaScript-based language with similar building blocks. Scripts run
  in your own browser with full page access, so only run code you trust.
- **News** needs the server (browsers cannot read the RSS feeds directly because of CORS).
- **Stocks, forex, commodities and indices** exist only as demo symbols until a real provider is added.
- Market structure, order blocks, supply/demand and auto-trendline detection are rule-based heuristics, as on any
  platform; tune their inputs per market.
