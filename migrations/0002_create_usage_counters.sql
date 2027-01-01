-- Cloud-generation usage. One row per account and billing period:
-- "YYYY-MM" for monthly subscriptions, "pack" for the lifetime pack counter.
CREATE TABLE IF NOT EXISTS usage_counters (
  account_email TEXT NOT NULL,
  period TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_email, period)
);
