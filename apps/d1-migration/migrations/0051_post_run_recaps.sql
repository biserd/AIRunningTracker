-- Opaque analytics references only. No bearer credentials, route points or email addresses.
CREATE TABLE IF NOT EXISTS post_run_recaps (
  id TEXT PRIMARY KEY NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  activity_id INTEGER NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  is_test INTEGER NOT NULL DEFAULT 0,
  free INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL CHECK(state IN ('requested','prepared','sending','accepted','failed','skipped')),
  tip TEXT,
  created_at INTEGER NOT NULL,
  accepted_at INTEGER,
  delivered INTEGER NOT NULL DEFAULT 0,
  provider_ref TEXT,
  opened_at INTEGER,
  ios_at INTEGER,
  viewed_at INTEGER,
  advanced_at INTEGER,
  unsubscribed_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS post_run_once ON post_run_recaps(user_id,activity_id) WHERE is_test=0;
CREATE INDEX IF NOT EXISTS post_run_window ON post_run_recaps(state,created_at);
CREATE INDEX IF NOT EXISTS post_run_tips ON post_run_recaps(user_id,activity_id,created_at);
