-- Proposed additive migration; apply only after review, with pilot disabled.
CREATE TABLE fid_owner_rate_windows (
 scope TEXT NOT NULL CHECK(scope='global' OR (length(scope)=67 AND substr(scope,1,3)='ip/' AND substr(scope,4) NOT GLOB '*[^0-9a-f]*')),
 bucket INTEGER NOT NULL CHECK(bucket>=0),
 hits INTEGER NOT NULL CHECK(hits BETWEEN 1 AND 30),
 PRIMARY KEY(scope,bucket)
);
CREATE INDEX idx_pilot_rate_bucket ON fid_owner_rate_windows(bucket);
