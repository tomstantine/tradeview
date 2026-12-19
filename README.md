# Tickframe

Trading terminal บน browser ที่ทำงานเหมือนโปรแกรม desktop: กราฟ candlestick จาก Binance แบบ live, indicator และเครื่องมือ
price action มากกว่า 20 ตัว, drawing toolbar ครบชุด, multi-chart layout, alert, paper trading, strategy tester และภาษา
script ขนาดเล็ก รูปแบบ layout และการใช้งานอิงตาม charting terminal ระดับมืออาชีพ แต่ code, ชื่อ และ visual asset ทั้งหมด
เขียนขึ้นใหม่เอง

> **ความโปร่งใสของข้อมูล** กราฟของ symbol จาก Binance หรือ Binance.US แสดงข้อมูลจริงจาก exchange ที่ stream ผ่าน
> WebSocket และมีป้าย **LIVE** ถ้าเชื่อมต่อ exchange ไม่ได้ (บางประเทศและบาง network บล็อกไว้) Tickframe จะสลับไปใช้
> provider **DEMO DATA** ซึ่งเป็นราคาจำลองแบบ deterministic ที่สร้างใน browser ข้อมูล demo มีป้ายกำกับที่ top bar,
> legend ของกราฟ, watermark บนกราฟ, watchlist และตาราง trading ทุกตาราง และจะไม่ถูกแสดงว่าเป็นข้อมูลจริงเด็ดขาด

ลองใช้ได้ทันทีโดยไม่ต้องติดตั้งที่ [Tickframe บน Claude](https://claude.ai/artifact/ENN8HRAoYy6UHwGysrJQK8)
(เวอร์ชันนี้ใช้ DEMO DATA เท่านั้น เพราะ Claude artifact บล็อกการเชื่อมต่อออกไปยังเว็บภายนอก เช่น Binance)

---

## สารบัญ

1. [ฟีเจอร์ (Features)](#features)
2. [โครงสร้างโปรเจกต์ (Project structure)](#project-structure)
3. [การติดตั้ง (Installation)](#installation)
4. [การ deploy ขึ้น server จริง (Deployment)](#deployment)
5. [การตั้งค่า environment](#environment-configuration)
6. [สถาปัตยกรรม (Architecture)](#architecture)
7. [API documentation](#api-documentation)
8. [Database schema](#database-schema)
9. [การทดสอบ (Testing)](#testing)
10. [Keyboard shortcuts](#keyboard-shortcuts)
11. [ข้อจำกัดที่ทราบ (Known limitations)](#known-limitations)

---

<a id="features"></a>

## ฟีเจอร์ (Features)

| ส่วน | สิ่งที่ใช้งานได้ |
| --- | --- |
| **Chart** | Candles, hollow candles, bars, line, area, Heikin Ashi · volume · OHLC legend · price/time scale · crosshair · grid · zoom ด้วย wheel, ลากเพื่อ scroll, pinch · log และ percent scale · countdown ถึงปิดแท่ง · symbol watermark · โหลดประวัติย้อนหลังเพิ่มอัตโนมัติเมื่อ scroll ไปทางซ้าย |
| **Timeframes** | 1m 3m 5m 15m 30m **45m** 1H 2H 4H 1D 1W 1M (45m สร้างจากแท่ง 15m เพราะ Binance ไม่มี interval 45m) · พิมพ์ตัวเลขเพื่อเปลี่ยน interval ได้ |
| **Indicators** | SMA, EMA, Bollinger Bands, Supertrend, Ichimoku Cloud, Parabolic SAR, RSI, MACD, Stochastic, CCI, Williams %R, Volume, Volume SMA, OBV, VWAP ทุกตัว add/remove ได้, ใส่ได้หลาย instance, ปรับ input, สี, ความหนา และซ่อน/แสดงทีละ plot หรือทั้ง indicator ได้ คำนวณจากแท่ง OHLCV ที่โหลดมาจริงทั้งหมด |
| **Price action** | Market structure (HH/HL/LH/LL, BOS, CHoCH), order blocks, fair value gaps, supply & demand zones, support & resistance, auto trendlines, auto Fibonacci, volume profile ของช่วงที่มองเห็น (POC + value area) ตั้งค่าได้เหมือน indicator |
| **Drawings** | Cross / arrow cursor, trend line, ray, extended line, horizontal และ vertical line, parallel channel, Fib retracement, trend-based Fib extension, brush, highlighter, arrow marker, arrow, arrow mark up และ down, rectangle, rotated rectangle, path, circle, ellipse, polyline (คลิกจุดแรกเพื่อปิดรูป), triangle, arc, curve, double curve, text, price range, long และ short position, measure (path และ polyline จบด้วย double-click หรือ Enter) · กดดาวที่เครื่องมือในเมนูกลุ่มเพื่อเพิ่มเข้า favorites toolbar แบบลอยที่ลากย้ายได้ · magnet (หรือกด Ctrl ค้าง) · stay-in-drawing mode · lock · hide · remove all · เลือก, ลาก, ปรับขนาด, clone, lock ทีละชิ้น, หน้าต่าง settings, ปุ่ม Delete · บันทึกแยกตาม symbol และแสดงทุก timeframe |
| **Layouts** | 1, 2 (ซ้าย-ขวา หรือ บน-ล่าง), 3 และ 4 กราฟ · sync symbol, interval และ crosshair · save, load และลบ layout ที่ตั้งชื่อไว้ · indicator templates |
| **Levels** | Session (day) separators, high/low ของวันก่อน, daily open, เส้น alert, เส้น order และ position พร้อม TP/SL |
| **Market data** | Provider abstraction (`MarketProvider`) มี provider Binance, Binance.US และ Demo · REST สำหรับประวัติ + WebSocket streaming · symbol search ข้ามหลาย source และ asset class · request de-duplication และ caching (ทั้ง browser และ server) |
| **Watchlist** | หลายรายการ, add/remove, ลากเพื่อเรียงลำดับ, favourites, ราคาล่าสุด/การเปลี่ยนแปลง/volume แบบ live พร้อม tick flash, symbol details, market overview (gainers, losers, most active, breadth), news headlines (ผ่าน server) |
| **Alerts** | Price crossing / crossing up / down / above / below, RSI overbought/oversold, MACD signal cross, ราคาตัด SMA/EMA · แจ้งครั้งเดียว หรือครั้งเดียวต่อแท่ง · toast, เสียง และ desktop notification · history log |
| **Paper trading** | Market, limit และ stop order พร้อม TP/SL · BUY/SELL คลิกเดียวบนกราฟ · position พร้อม P&L แบบ live, close, แก้ bracket · trade history · บัญชีเสมือน 100,000 USD |
| **Strategy tester** | MA crossover, RSI reversal, MACD cross, Supertrend flip, Bollinger reversion หรือ signal จาก script ของคุณ · fill ที่ราคาเปิดแท่งถัดไป (ไม่มี look-ahead) · commission, sizing, short · net profit, win rate, profit factor, drawdown, Sharpe, equity curve, trade list และ plot เทรดบนกราฟ |
| **Script editor** | *Tickscript*: JavaScript ที่ทำงานกับ series ทั้งชุด มี `sma ema rsi macd bb atr highest lowest crossover crossunder plot hline signal study …` เพิ่มลงกราฟ, อัปเดต และบันทึก script ได้ ไม่ compatible กับ Pine Script |
| **Bar replay** | เลือกแท่ง แล้วกด play (1–10×) หรือเลื่อนไปทีละแท่ง |
| **UX** | Dark terminal theme · tooltips · context menus · keyboard shortcuts · undo/redo สำหรับ drawing และ indicator · toasts · สถานะ loading, empty และ error · snapshot เป็น PNG · fullscreen · responsive ถึงขนาดจอมือถือ |
| **Persistence** | ทุกอย่างบันทึกใน browser และเมื่อรัน server ด้วยจะ sync ไปยัง PostgreSQL (หรือไฟล์ JSON) |

---

<a id="project-structure"></a>

## โครงสร้างโปรเจกต์ (Project structure)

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
│   │   │   └── prices.ts        latest-price bus สำหรับ alert และ paper trading
│   │   ├── indicators/          calc.ts (pure maths), registry.ts (definitions), defs.ts
│   │   ├── analysis/            swings, market structure, OB, FVG, S/D, S/R, trendlines
│   │   ├── chart/
│   │   │   ├── ChartController.ts   imperative wrapper ครอบ Lightweight Charts
│   │   │   ├── primitives/      canvas primitive สำหรับ overlay และ drawing
│   │   │   ├── drawings/        tool metadata, rendering, hit testing
│   │   │   └── registry.ts      live controllers + crosshair sync bus
│   │   ├── alerts/engine.ts     ประมวลผล alert และ notification
│   │   ├── trading/             paper-trading engine, backtester
│   │   ├── script/engine.ts     Tickscript runtime
│   │   ├── store/               Zustand stores (app, alerts, trading, scripts, ui, toast)
│   │   └── components/          layout/, chart/, sidebar/, bottom/, dialogs/, ui/
│   └── test/                    indicator และ analysis tests
└── server/                      Node + Express + ws + pg
    ├── src/
    │   ├── index.ts             HTTP server, routes, serve client ที่ build แล้วใน production
    │   ├── config.ts            environment
    │   ├── cache.ts             TTL cache พร้อม in-flight de-duplication
    │   ├── routes/              market proxy, news, user data
    │   ├── ws/relay.ts          Binance stream relay (upstream เดียว, หลาย client)
    │   └── db/                  schema.sql, repo.ts (PostgreSQL + JSON file), migrate.ts
    ├── test/                    REST API tests (file store, PostgreSQL แบบ optional)
    └── .env.example
```

---

<a id="installation"></a>

## การติดตั้ง (Installation)

ต้องมี **Node.js 20+** (แนะนำ 22) ส่วน PostgreSQL 13+ จะมีหรือไม่มีก็ได้

```bash
# 1. ติดตั้งทั้งสอง package
npm run install:all

# 2. (optional) ตั้งค่า server
cp server/.env.example server/.env      # แก้ DATABASE_URL ถ้าใช้ PostgreSQL

# 3. รันโหมด development: เปิดสอง terminal
npm run dev:server                      # API + WebSocket relay ที่ :8787
npm run dev:client                      # UI ที่ http://localhost:5173 (proxy /api และ /ws ให้)
```

Client รันได้ **โดยไม่ต้องมี server** ในกรณีนั้นจะดึงข้อมูลจาก Binance ตรงจาก browser และเก็บข้อมูลไว้ใน localStorage
ส่วน news และการ sync ฝั่ง server ต้องมี server

**Production build** (process เดียว serve ทั้ง API และ UI ที่ build แล้ว):

```bash
npm run build
npm start                                # http://localhost:8787
```

**เริ่มต้นใช้ PostgreSQL แบบเร็ว**

```bash
createuser tickframe -P                  # password: tickframe
createdb tickframe -O tickframe
echo "DATABASE_URL=postgres://tickframe:tickframe@localhost:5432/tickframe" >> server/.env
npm --prefix server run db:migrate       # server จะ apply schema ให้เองตอน start ด้วย
```

---

<a id="deployment"></a>

## การ deploy ขึ้น server จริง (Deployment)

เลือกได้สองแบบ ขึ้นกับว่าต้องการ backend หรือไม่

### แบบที่ 1: Frontend อย่างเดียว (shared hosting / static hosting)

เหมาะกับ shared hosting ทั่วไป (cPanel, DirectAdmin) หรือ static host เช่น Netlify, Vercel, Cloudflare Pages, GitHub Pages
ไม่ต้องมี Node.js บน server

```bash
cd client
npm install
npm run build -- --base ./               # ใช้ relative path เพื่อวางในโฟลเดอร์ย่อยได้
```

จากนั้น upload ทุกไฟล์ใน `client/dist/` ขึ้น `public_html/` (หรือโฟลเดอร์ย่อย) ได้เลย

- Browser ของผู้ใช้จะดึงข้อมูลจาก Binance โดยตรง ถ้า network ของผู้ใช้บล็อก Binance จะสลับเป็น DEMO DATA อัตโนมัติ
- Drawing, layout, alert และบัญชี paper trading เก็บใน browser ของผู้ใช้แต่ละคน (localStorage)
- ไม่มี news panel และไม่มีการ sync ข้ามเครื่อง เพราะต้องใช้ backend
- ควรเปิด HTTPS เพื่อให้ desktop notification ทำงาน

### แบบที่ 2: Frontend + Backend (Node.js host)

เหมาะกับ VPS (Ubuntu + Nginx), Render, Railway, Fly.io หรือ host ที่รัน Node.js ได้ ได้ครบทุกฟีเจอร์: caching proxy,
WebSocket relay, news และการเก็บข้อมูลใน PostgreSQL

```bash
git clone https://github.com/tomstantine/tradeview.git tickframe && cd tickframe
npm run install:all
cp server/.env.example server/.env       # ตั้ง PORT และ DATABASE_URL
npm run build
npm start                                # serve ทั้ง API และ UI ที่ PORT (ค่าเริ่มต้น 8787)
```

ให้ process ทำงานตลอดด้วย process manager เช่น `pm2 start "npm start" --name tickframe` หรือ systemd

ถ้าใช้ Nginx เป็น reverse proxy ต้องเปิด WebSocket upgrade สำหรับ `/ws/` ด้วย:

```nginx
server {
  listen 443 ssl;
  server_name chart.example.com;
  # ssl_certificate ... (เช่นจาก certbot)

  location /ws/ {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 3600s;
  }
  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

> **คำเตือน** ตอนนี้ server ยังไม่มีระบบ login ทุกคนที่เปิดเว็บจะใช้ข้อมูลของ user `local` ชุดเดียวกัน
> ถ้าจะเปิดให้คนอื่นใช้บน internet ควรเพิ่ม authentication ก่อน หรือจำกัดการเข้าถึง (เช่น basic auth ที่ Nginx)

> **ที่ตั้ง server มีผล** Binance บล็อกบางประเทศ (เช่น binance.com บล็อก IP จาก US) ถ้า server อยู่ใน region ที่ถูกบล็อก
> ให้เลือก region อื่น หรือใช้ source `binanceus` แทน

---

<a id="environment-configuration"></a>

## การตั้งค่า environment

`server/.env` (ดูตัวอย่างใน `server/.env.example`):

| Variable | ค่าเริ่มต้น | หน้าที่ |
| --- | --- | --- |
| `PORT` | `8787` | Port ของ API โดย Vite dev server จะ proxy `/api` และ `/ws` มาที่นี่ (เปลี่ยนได้ด้วย `TICKFRAME_API` ตอนรัน Vite) |
| `DATABASE_URL` | *(ว่าง)* | URL ของ PostgreSQL ถ้าว่างจะเก็บเป็นไฟล์ JSON |
| `DATA_FILE` | `./data/store.json` | ไฟล์ JSON store เมื่อไม่ได้ตั้งค่า database |
| `BINANCE_REST`, `BINANCE_WS` | endpoint ของ Binance global | Upstream ของ source `binance` |
| `BINANCEUS_REST`, `BINANCEUS_WS` | endpoint ของ Binance.US | Upstream ของ source `binanceus` |
| `NEWS_FEEDS` | RSS ของ CoinDesk, Cointelegraph, Decrypt | RSS feed สำหรับ news panel คั่นด้วย comma |
| `SERVE_CLIENT` | `true` | ให้ API server serve `client/dist` ด้วย |

ฝั่ง client ไม่มี variable ที่ต้องตั้งค่า

---

<a id="architecture"></a>

## สถาปัตยกรรม (Architecture)

### Component hierarchy

```
App
├── TopBar ─ symbol search · intervals · chart type · indicators · templates · alert · replay · undo/redo
│            data status · layout & sync · save/load · settings · snapshot · fullscreen · profile
├── LeftToolbar ─ tool groups with fly-outs (+ favorites stars) · zoom · magnet · stay-in-draw · lock · hide · remove
├── ChartGrid ─ ChartPane × (1–4)
│   └── ChartPane ─ ChartController (canvas) · Legend (OHLC, BUY/SELL, indicator rows)
│                   ChartContextMenu · ReplayBar · loading / error overlays
├── FavoritesBar ─ floating, draggable toolbar of starred drawing tools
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

**แนวทางด้าน performance**

- กราฟถูกควบคุมแบบ imperative: React ไม่ re-render ทุก tick แท่งที่ stream เข้ามาเรียก `series.update()`
  และอัปเดตเฉพาะจุดท้ายของแต่ละ indicator plot
- Drawing และ analysis overlay เป็น canvas *series primitive* ที่วาดใน render loop ของกราฟเอง จึงขยับตาม zoom และ
  scroll โดยไม่เสียแรงเพิ่ม การลาก drawing จะอัปเดตสำเนาใน controller และเขียนลง store ครั้งเดียวตอนปล่อยเมาส์
- Ticker update ของ symbol หลายพันตัวถูกรวมเป็น batch และ broadcast ไม่เกิน 4 ครั้งต่อวินาที การอัปเดต legend
  re-render เฉพาะ legend
- โหลดประวัติครั้งละ 1,000 แท่ง และดึงหน้าที่เก่ากว่าเมื่อ scroll ใกล้ขอบซ้าย
- Strategy tester และ script editor เป็น lazy-load ส่วน Lightweight Charts แยกเป็น chunk ของตัวเอง
- Request ถูก de-duplicate และ cache ทั้งสองฝั่ง (client 60 วินาทีสำหรับช่วงล่าสุด, server 2 วินาทีสำหรับช่วงล่าสุด /
  1 ชั่วโมงสำหรับช่วงในอดีต)

### การเพิ่ม market data provider

Implement `MarketProvider` ใน `client/src/services/market/types.ts` (ping, listSymbols, fetchBars, fetchTickers,
subscribeKline, subscribeTickers) ตั้งค่า `live` ตามความจริง, register ใน `PROVIDERS` ที่ `services/market/index.ts`
และเพิ่ม `ExchangeId` ใน `types/index.ts` ตอนนี้มี `assetClass` รองรับหุ้น, forex, commodities และ indices แล้ว
และ demo provider มีตัวอย่างจำลองของแต่ละประเภท

---

<a id="api-documentation"></a>

## API documentation

ทุก endpoint เป็น JSON ยังไม่มี authentication: ทุก request เป็นของ user `local` คนเดียว

### Health

`GET /api/health` → `{ ok: true, storage: "postgres" | "file", streams: { binance: n, binanceus: n }, time }`

### Market data proxy

`GET /api/market/{binance|binanceus}/api/v3/{path}` ส่งต่อ endpoint แบบอ่านอย่างเดียวของ Binance พร้อม caching:

| Path | Cache |
| --- | --- |
| `ping` | 10 s |
| `ticker/24hr` | 3 s |
| `klines?symbol=BTCUSDT&interval=1h&limit=1000[&endTime=ms]` | 2 s สำหรับช่วงล่าสุด, 1 h สำหรับช่วงในอดีต |
| `exchangeInfo` | 1 h |

Error: `{ error, msg }` พร้อม status จาก upstream หรือ `502` เมื่อเชื่อมต่อ exchange ไม่ได้

### Streaming relay

`ws://host/ws/{binance|binanceus}` ใช้ protocol combined-stream แบบเดียวกับ Binance ดังนั้น code ฝั่ง client
จึงเหมือนกันไม่ว่าจะมี server หรือไม่:

```jsonc
// client → server
{ "method": "SUBSCRIBE", "params": ["btcusdt@kline_1m", "!miniTicker@arr"], "id": 1 }
{ "method": "UNSUBSCRIBE", "params": ["btcusdt@kline_1m"], "id": 2 }
// server → client
{ "stream": "btcusdt@kline_1m", "data": { "k": { "t": 1700000000000, "o": "…", "h": "…", "l": "…", "c": "…", "v": "…", "x": false } } }
```

Server เปิด upstream connection เดียวต่อ exchange, นับ reference ของแต่ละ stream, รวม subscription change เป็น batch
(Binance อนุญาต 5 message ต่อวินาที) และ reconnect พร้อม back-off

### News

`GET /api/news` → `{ items: [{ title, link, source, published }] }` (RSS, cache 5 นาที)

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

`PUT` คืนค่า `204` และ `id` ใน body ต้องตรงกับใน URL

---

<a id="database-schema"></a>

## Database schema

DDL ทั้งหมดอยู่ใน [`server/src/db/schema.sql`](server/src/db/schema.sql) และถูก apply อัตโนมัติ

| Table | Column หลัก |
| --- | --- |
| `users` | `id`, `display_name` (สร้าง row `local` ให้) |
| `watchlists` | `id`, `user_id`, `name`, `symbols TEXT[]` (symbol key เรียงตามลำดับ) |
| `chart_layouts` | `id`, `user_id`, `name`, `layout` (`1/2v/2h/3/4`), `slots JSONB`, `saved_at` |
| `indicator_templates` | `id`, `user_id`, `name`, `indicators JSONB` |
| `drawings` | `(user_id, symbol_key)` PK, `items JSONB` — drawing แยกตาม symbol และแสดงทุก timeframe |
| `alerts` | `id`, `user_id`, `symbol_key`, `timeframe`, `condition`, `value`, `length`, `message`, `once`, `active`, `created_at`, `last_triggered` |
| `alert_events` | `id`, `user_id`, `alert_id`, `symbol_key`, `message`, `price`, `triggered_at` |
| `user_state` | `(user_id, doc)` PK, `data JSONB` — `workspace` (กราฟที่เปิด, settings, favorite tools), `paper` (บัญชี paper trading), `scripts` |

Symbol key มีรูปแบบ `exchange:SYMBOL` เช่น `binance:BTCUSDT` หรือ `demo:AAPL`

---

<a id="testing"></a>

## การทดสอบ (Testing)

```bash
npm test                                  # unit tests ของ client + server
npm --prefix client test                  # indicators, analysis, backtester, scripts, data
TEST_DATABASE_URL=postgres://… npm --prefix server test   # รัน API test กับ PostgreSQL ด้วย
npm run typecheck                         # TypeScript ทั้งสอง package
npm --prefix client run lint              # oxlint
```

สิ่งที่ test ครอบคลุม: SMA/EMA/RSI (เทียบกับ reference data ของ Wilder), Bollinger, MACD, Stochastic, Williams %R, CCI,
OBV, VWAP session reset, Supertrend flip, Parabolic SAR, Heikin Ashi, cross detection, fair value gap และการ fill,
swing pivot และ break of structure, การไม่มี look-ahead ใน backtester, script ตัวอย่าง, การรวมแท่ง 45 นาที และความ
deterministic ของ demo data รวมถึง REST API แบบ end to end บน storage ทั้งสองแบบ

**Manual checklist** (ทดสอบแล้วใน headless Chrome กับ demo data และ backend PostgreSQL ระหว่างพัฒนา แต่เส้นทาง Binance
แบบ live เชื่อมต่อจาก sandbox ที่ใช้ build ไม่ได้ จึงควรทดสอบบน network ของคุณเองก่อน):

1. เพิ่ม indicator ทุกตัวจาก **Indicators** (`/`) เปิด settings จาก legend เปลี่ยน input และสี ซ่อน ลบ แล้ว undo
2. ใช้ drawing tool ทุกตัว แล้วลองเลือก ลาก ปรับขนาด double-click เพื่อเปิด settings คลิกขวา → clone / lock / remove และกด `Delete`
3. กดดาวเครื่องมือในเมนูกลุ่ม ตรวจว่าขึ้นใน favorites toolbar ลองลากย้าย toolbar แล้วรีโหลดหน้า
4. เปลี่ยน chart type และทุก interval แล้ว scroll ไปทางซ้ายเพื่อโหลดประวัติเพิ่ม
5. เปลี่ยนเป็น layout 4 กราฟ เปิด sync symbol/interval แล้วขยับ crosshair
6. สร้าง price alert เหนือราคาล่าสุดเล็กน้อย รอให้แจ้งเตือน แล้วดู log
7. กด BUY บนกราฟ เพิ่ม TP/SL ใน Positions วาง limit order ผ่านคลิกขวา แล้วดูว่าถูก fill
8. รันทุก strategy ใน **Strategy Tester** และเปิด/ปิดการแสดงเทรดบนกราฟ
9. ใน **Script Editor** กด **Add to chart** แก้ไข กด **Update on chart** แล้ว backtest ด้วย *Script signals*
10. เริ่ม **Replay** คลิกเลือกแท่ง แล้วกด play และ step
11. รีโหลดหน้า: layout, drawing, indicator, alert และบัญชี paper ต้องยังอยู่ครบ

---

<a id="keyboard-shortcuts"></a>

## Keyboard shortcuts

| ปุ่ม | การทำงาน |
| --- | --- |
| ตัวอักษรใดก็ได้ | Symbol search |
| ตัวเลข แล้ว Enter | เปลี่ยน interval (`5`, `15`, `1h`, `D`, `W`) |
| `/` | Indicators |
| `Alt+T` / `Alt+H` / `Alt+V` / `Alt+F` / `Alt+Shift+R` | Trend line / horizontal / vertical / Fib / rectangle |
| `Alt+A` | สร้าง alert |
| `Alt+R` | Reset มุมมองกราฟ |
| `Enter` | จบการวาด path / polyline |
| `Esc` | ยกเลิกการวาด กลับไปที่ cursor |
| `Delete` / `Backspace` | ลบ drawing ที่เลือก |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+S` | Save layout |
| `Shift+F` | Fullscreen |
| `Shift+→` | Replay: แท่งถัดไป |
| กด `Ctrl` ค้างระหว่างวาด | Magnet ชั่วคราว |
| `?` | รายการ shortcut |

---

<a id="known-limitations"></a>

## ข้อจำกัดที่ทราบ (Known limitations)

- **การบล็อกตาม region และ network** Binance บล็อกบางประเทศ (รวมถึง US สำหรับ binance.com ให้ใช้ Binance.US แทน)
  และบาง network บล็อกทั้งคู่ ในกรณีนั้น Tickframe จะแสดง demo data ที่มีป้ายกำกับ ถ้ามี mirror ให้ตั้ง
  `BINANCE_REST/WS` ชี้ไปที่ mirror นั้น
- **มี user เดียวแบบ local** ยังไม่มีระบบ sign-in server เก็บข้อมูลของ user คนเดียว ควรเพิ่ม authentication ก่อนเปิด
  server ให้เข้าถึงจาก internet
- **Alert ทำงานใน browser** เฉพาะตอนที่เปิด Tickframe อยู่ ยังไม่มีการประมวลผล alert ฝั่ง server (สำหรับแจ้งเตือนตอนปิด tab)
- **Paper trading เท่านั้น** ไม่มีการส่ง order ไปยัง exchange ใดๆ
- **Tickscript ไม่ใช่ Pine Script** เป็นภาษาเล็กๆ บนพื้นฐาน JavaScript ที่มี building block คล้ายกัน script รันใน browser
  ของคุณพร้อมสิทธิ์เข้าถึงหน้าเว็บเต็มที่ จึงควรรันเฉพาะ code ที่ไว้ใจได้
- **News** ต้องใช้ server (browser อ่าน RSS feed ตรงไม่ได้เพราะติด CORS)
- **หุ้น, forex, commodities และ indices** มีเฉพาะ symbol แบบ demo จนกว่าจะเพิ่ม provider จริง
- Market structure, order blocks, supply/demand และ auto-trendline เป็น heuristic ตามกฎ (rule-based) เหมือนทุก platform
  ควรปรับ input ให้เหมาะกับแต่ละตลาด
