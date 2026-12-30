-- Only on the NEW customer enrollment D1 database after customer schema.
-- The independent owner-controlled release latch starts OFF; no API toggles it.
CREATE TABLE customer_campaign_control (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1))
);
INSERT INTO customer_campaign_control(singleton,enabled) VALUES(1,0);
CREATE TABLE customer_campaign_approvals (
 approval_hash TEXT PRIMARY KEY CHECK(length(approval_hash)=64 AND approval_hash NOT GLOB '*[^0-9a-f]*'),
 owner_hash TEXT NOT NULL CHECK(length(owner_hash)=64),
 draft_hash TEXT NOT NULL CHECK(length(draft_hash)=64),
 audience_hash TEXT NOT NULL CHECK(length(audience_hash)=64),
 audience_count INTEGER NOT NULL CHECK(audience_count BETWEEN 1 AND 10),
 state TEXT NOT NULL CHECK(state IN ('prepared','claimed','completed')),
 created_at_ms INTEGER NOT NULL,
 expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms=created_at_ms+300000),
 claimed_at_ms INTEGER,
 accepted INTEGER NOT NULL DEFAULT 0 CHECK(accepted>=0),
 uncertain INTEGER NOT NULL DEFAULT 0 CHECK(uncertain>=0),
 skipped INTEGER NOT NULL DEFAULT 0 CHECK(skipped>=0),
 CHECK(accepted+uncertain+skipped<=audience_count),
 CHECK((state='prepared' AND claimed_at_ms IS NULL AND accepted+uncertain+skipped=0)
 OR (state='claimed' AND claimed_at_ms IS NOT NULL)
 OR (state='completed' AND claimed_at_ms IS NOT NULL AND accepted+uncertain+skipped=audience_count))
);
CREATE INDEX idx_customer_campaign_created ON customer_campaign_approvals(created_at_ms);
CREATE TABLE customer_campaign_daily_claims (
 day_bucket INTEGER PRIMARY KEY CHECK(day_bucket>=0),
 approval_hash TEXT NOT NULL UNIQUE CHECK(length(approval_hash)=64),
 claimed_at_ms INTEGER NOT NULL
);
