-- Entitlements in the layout /api/auth/me reads (lib/shipsite-auth.mjs
-- accountTier path). user_id is "usr_" + the visitor's stable user_sub.
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  tier_id TEXT,
  tier TEXT,
  status TEXT,
  stripe_session_id TEXT,
  amount_paid_usd REAL,
  currency TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS plans (
  user_id TEXT NOT NULL,
  tier TEXT NOT NULL,
  order_id TEXT NOT NULL,
  tier_id TEXT NOT NULL,
  expires_at INTEGER,
  source TEXT,
  PRIMARY KEY (user_id, order_id)
);
CREATE INDEX IF NOT EXISTS idx_plans_user ON plans(user_id);
