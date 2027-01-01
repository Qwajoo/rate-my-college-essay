-- Aggregate analytics events (components/SiteEvents.tsx posts to
-- POST /api/_site/events; backend/trial-task.mjs records trial_task here).
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name ON shipsite_events(name);
