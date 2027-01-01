-- Opaque orders bound to the buyer session before the checkout redirect.
-- provider_order_id is the Waffo checkout session id; session_id keeps the
-- gateway session too. status: pending | paid | refunded.
CREATE TABLE IF NOT EXISTS pay_orders (
  id TEXT PRIMARY KEY,
  account_email TEXT,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL,
  provider_order_id TEXT,
  created_at TEXT,
  mode TEXT,
  session_id TEXT,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_pay_orders_provider ON pay_orders(provider_order_id);
CREATE INDEX IF NOT EXISTS idx_pay_orders_email ON pay_orders(account_email);
