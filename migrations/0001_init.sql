-- Job Application Tracker: the site's own first-party tables.
-- Contact messages (POST /api/_site/contact) and the payment checkout
-- ledger the Worker persists before redirecting a buyer.

-- The kit's event sink: one row per accepted event. In aggregate mode the
-- session column stays empty; nothing identifying is stored.
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  path TEXT NOT NULL DEFAULT '/',
  props_json TEXT NOT NULL DEFAULT '{}',
  sid TEXT NOT NULL DEFAULT '',
  site_version_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_name_created ON events (name, created_at);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS checkouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,
  provider_order_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  amount_usd INTEGER NOT NULL,
  currency TEXT NOT NULL,
  mode TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  UNIQUE (provider, provider_order_id)
);

CREATE TABLE IF NOT EXISTS checkout_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_order_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload_digest TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (provider_order_id, kind)
);

-- What a signed-in buyer holds: one row per purchase, revoked on refund or
-- cancellation, granted atomically by the webhook and the return path.
CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_order_id TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  granted_at TEXT NOT NULL,
  expires_at TEXT,
  revoked_at TEXT,
  UNIQUE (provider, provider_order_id)
);
