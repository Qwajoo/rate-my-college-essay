-- Site visitor sessions. Layout is the one lib/shipsite-auth.mjs creates
-- lazily; declaring it here keeps the schema explicit and migration 0001
-- satisfies the backend contract's session store.
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_shipsite_sessions_token_hash ON shipsite_sessions(token_hash);
