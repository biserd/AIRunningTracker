-- Verified StoreKit observations only. The entitlement ledger remains authoritative.
CREATE TABLE IF NOT EXISTS apple_conversion_transactions (
  transaction_id TEXT PRIMARY KEY NOT NULL,
  original_id TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('trial','paid','unknown')),
  purchased_at INTEGER NOT NULL,
  signed_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL CHECK(revoked IN (0,1))
);
CREATE INDEX IF NOT EXISTS apple_conversion_chain
  ON apple_conversion_transactions(user_id,original_id,purchased_at);
