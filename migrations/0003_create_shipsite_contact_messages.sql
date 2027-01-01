-- Contact form inbox. Exact Studio-inbox shape (owner-accounts.md):
-- payload is the JSON the form sent; path is the page it was sent from.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);
