-- Session rows read by the site's /api/auth/me and /api/auth/logout and
-- written by the Shipsite auth module (lib/shipsite-auth.mjs): token_hash is
-- the SHA-256 hex of the shipsite_session cookie token, expires_at is ISO.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT,
  user_email TEXT,
  user_name TEXT,
  user_picture TEXT,
  host TEXT,
  created_at TEXT,
  expires_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_token_hash ON shipsite_sessions (token_hash);

-- Stripe event ids already fulfilled, shared by the signed webhook and the
-- Shipsite relay so a replay through either entry point is acknowledged
-- without a second business effect.
CREATE TABLE IF NOT EXISTS stripe_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT,
  processed_at TEXT
);
