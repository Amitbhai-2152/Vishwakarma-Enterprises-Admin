-- Additive only: keep existing campaign controls and daily ledger intact.
CREATE TABLE IF NOT EXISTS customer_campaign_batch_runs (
 approval_hash TEXT PRIMARY KEY CHECK(length(approval_hash)=64),
 owner_hash TEXT NOT NULL CHECK(length(owner_hash)=64),
 draft_hash TEXT NOT NULL CHECK(length(draft_hash)=64),
 snapshot TEXT NOT NULL CHECK(json_valid(snapshot) AND json_type(snapshot)='array' AND length(snapshot)<=50000),
 audience_count INTEGER NOT NULL CHECK(audience_count BETWEEN 1 AND 500),
 state TEXT NOT NULL CHECK(state IN ('prepared','ready','processing','completed')),
 created_at_ms INTEGER NOT NULL,
 expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms=created_at_ms+300000),
 claimed_at_ms INTEGER,
 next_offset INTEGER NOT NULL DEFAULT 0 CHECK(next_offset BETWEEN 0 AND audience_count),
 accepted INTEGER NOT NULL DEFAULT 0 CHECK(accepted>=0),
 uncertain INTEGER NOT NULL DEFAULT 0 CHECK(uncertain>=0),
 skipped INTEGER NOT NULL DEFAULT 0 CHECK(skipped>=0),
 CHECK(accepted+uncertain+skipped=next_offset),
 CHECK((state='prepared' AND claimed_at_ms IS NULL AND next_offset=0) OR (state<>'prepared' AND claimed_at_ms IS NOT NULL)),
 CHECK((state='completed' AND next_offset=audience_count AND snapshot='[]') OR (state<>'completed' AND json_array_length(snapshot)=audience_count))
);
CREATE INDEX IF NOT EXISTS idx_customer_campaign_batch_created ON customer_campaign_batch_runs(created_at_ms);
