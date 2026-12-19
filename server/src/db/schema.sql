-- Tickframe database schema (PostgreSQL 13+).
-- Applied automatically at server start; safe to run repeatedly.

CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  display_name  TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Single local user until authentication is added.
INSERT INTO users (id, display_name) VALUES ('local', 'Local user') ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS watchlists (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  symbols     TEXT[] NOT NULL DEFAULT '{}',      -- symbol keys, e.g. 'binance:BTCUSDT', in display order
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS watchlists_user_idx ON watchlists (user_id);

CREATE TABLE IF NOT EXISTS chart_layouts (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  layout      TEXT NOT NULL CHECK (layout IN ('1', '2v', '2h', '3', '4')),
  slots       JSONB NOT NULL,                     -- [{key, timeframe, chartType, indicators[]}]
  saved_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chart_layouts_user_idx ON chart_layouts (user_id, saved_at DESC);

CREATE TABLE IF NOT EXISTS indicator_templates (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  indicators  JSONB NOT NULL,                     -- [{type, inputs, plots, visible}]
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Drawings are kept per symbol, like a trading terminal: they appear on every timeframe.
CREATE TABLE IF NOT EXISTS drawings (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol_key  TEXT NOT NULL,
  items       JSONB NOT NULL,                     -- [{id, type, points[{time, price}], style, locked}]
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, symbol_key)
);

CREATE TABLE IF NOT EXISTS alerts (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol_key      TEXT NOT NULL,
  timeframe       TEXT NOT NULL,
  condition       TEXT NOT NULL,
  value           DOUBLE PRECISION NOT NULL,
  length          INTEGER,
  message         TEXT NOT NULL DEFAULT '',
  once            BOOLEAN NOT NULL DEFAULT TRUE,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_triggered  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS alerts_user_idx ON alerts (user_id, active);

CREATE TABLE IF NOT EXISTS alert_events (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alert_id      TEXT NOT NULL,
  symbol_key    TEXT NOT NULL,
  message       TEXT NOT NULL,
  price         DOUBLE PRECISION NOT NULL,
  triggered_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS alert_events_user_time_idx ON alert_events (user_id, triggered_at DESC);

-- Small JSON documents: workspace (open charts, settings), paper trading account, scripts.
CREATE TABLE IF NOT EXISTS user_state (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doc         TEXT NOT NULL,
  data        JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, doc)
);
