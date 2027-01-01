-- Selling contract mirror: one row per tier, read by GET /api/pay/plan.
CREATE TABLE IF NOT EXISTS pay_plans (
  id TEXT PRIMARY KEY,
  price_usd REAL NOT NULL,
  billing_period TEXT NOT NULL,
  cloud_generations INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
INSERT INTO pay_plans (id, price_usd, billing_period, cloud_generations, active)
  VALUES ('free', 0, 'none', 0, 0)
  ON CONFLICT(id) DO NOTHING;
INSERT INTO pay_plans (id, price_usd, billing_period, cloud_generations, active)
  VALUES
    ('pro', 9, 'month', 660, 1),
    ('pro-annual', 90, 'year', 660, 1),
    ('pack', 4.99, 'once', 160, 1)
  ON CONFLICT(id) DO NOTHING;
