-- Checkout bookkeeping the Waffo runtime writes before the redirect: the
-- merchant reference (order_ref), the provider session id, the approved
-- amount and currency, the plan's billing period and the store the product
-- lives in, plus the moment the entitlement was granted. The unique index
-- on order_ref is what makes the grant atomic and idempotent.
ALTER TABLE pay_orders ADD COLUMN order_ref TEXT;
ALTER TABLE pay_orders ADD COLUMN provider_session_id TEXT;
ALTER TABLE pay_orders ADD COLUMN amount_usd REAL;
ALTER TABLE pay_orders ADD COLUMN currency TEXT;
ALTER TABLE pay_orders ADD COLUMN period TEXT;
ALTER TABLE pay_orders ADD COLUMN store_id TEXT;
ALTER TABLE pay_orders ADD COLUMN granted_at TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS pay_orders_order_ref_idx ON pay_orders(order_ref);
CREATE INDEX IF NOT EXISTS pay_orders_provider_session_idx ON pay_orders(provider_session_id);

-- Idempotence for provider webhook deliveries: the event ids already applied.
CREATE TABLE IF NOT EXISTS shipsite_webhook_events (
  id TEXT PRIMARY KEY,
  kind TEXT,
  order_ref TEXT,
  processed_at TEXT NOT NULL
);

-- Per-visitor rate limiting for the contact form: a salted hash of the
-- visitor's IP and user agent, never the raw address.
ALTER TABLE shipsite_contact_messages ADD COLUMN visitor_hash TEXT;
CREATE INDEX IF NOT EXISTS contact_visitor_time_idx ON shipsite_contact_messages(visitor_hash, created_at);
