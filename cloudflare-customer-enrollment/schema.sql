-- Separate customer database only. Never run on the owner pilot database.
CREATE TABLE customer_devices (
 device_key TEXT PRIMARY KEY NOT NULL CHECK(length(device_key)=64 AND device_key NOT GLOB '*[^0-9a-f]*'),
 state TEXT NOT NULL CHECK(state IN ('reserved','pending_verification','verified','revoked')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 consent_version TEXT,
 consented_at_ms INTEGER,
 fid_fingerprint TEXT UNIQUE,
 fid_iv BLOB,
 fid_ciphertext BLOB,
 challenge_hash TEXT,
 challenge_requested_at_ms INTEGER,
 challenge_expires_at_ms INTEGER,
 verified_at_ms INTEGER,
 eligible INTEGER NOT NULL DEFAULT 0 CHECK(eligible=0),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>0),
 updated_at_ms INTEGER NOT NULL CHECK(updated_at_ms>=created_at_ms),
 expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms>=updated_at_ms),
 CHECK(
 (state IN ('reserved','revoked') AND consent_version IS NULL AND consented_at_ms IS NULL AND fid_fingerprint IS NULL AND fid_iv IS NULL AND fid_ciphertext IS NULL)
 OR
 (state IN ('pending_verification','verified') AND consent_version IS NOT NULL AND consent_version='shop-offers-fcm-v1'
  AND consented_at_ms IS NOT NULL AND consented_at_ms>=created_at_ms AND consented_at_ms<=updated_at_ms
  AND fid_fingerprint IS NOT NULL AND length(fid_fingerprint)=64 AND fid_fingerprint NOT GLOB '*[^0-9a-f]*'
  AND fid_iv IS NOT NULL AND typeof(fid_iv)='blob' AND length(fid_iv)=12
  AND fid_ciphertext IS NOT NULL AND typeof(fid_ciphertext)='blob' AND length(fid_ciphertext) BETWEEN 17 AND 1040)
 ),
 CHECK(
 (state IN ('reserved','revoked') AND challenge_hash IS NULL AND challenge_requested_at_ms IS NULL AND challenge_expires_at_ms IS NULL AND verified_at_ms IS NULL)
 OR (state='pending_verification' AND verified_at_ms IS NULL AND (
  (challenge_hash IS NULL AND challenge_requested_at_ms IS NULL AND challenge_expires_at_ms IS NULL)
  OR (challenge_hash IS NOT NULL AND length(challenge_hash)=64 AND challenge_hash NOT GLOB '*[^0-9a-f]*'
   AND challenge_requested_at_ms IS NOT NULL AND challenge_requested_at_ms>=consented_at_ms
   AND challenge_expires_at_ms IS NOT NULL AND challenge_expires_at_ms=challenge_requested_at_ms+120000)))
 OR (state='verified' AND challenge_hash IS NULL AND challenge_requested_at_ms IS NOT NULL
  AND challenge_expires_at_ms IS NULL AND verified_at_ms IS NOT NULL
  AND verified_at_ms>=challenge_requested_at_ms AND verified_at_ms<=updated_at_ms)
 )
);
CREATE INDEX idx_customer_expiry ON customer_devices(state,expires_at_ms);
CREATE TABLE customer_captcha_claims (
 captcha_key TEXT PRIMARY KEY NOT NULL CHECK(length(captcha_key)=64 AND captcha_key NOT GLOB '*[^0-9a-f]*'),
 attempt_key TEXT NOT NULL UNIQUE CHECK(length(attempt_key)=32 AND attempt_key NOT GLOB '*[^0-9a-f]*'),
 claimed_at_ms INTEGER NOT NULL CHECK(claimed_at_ms>0)
);
CREATE INDEX idx_customer_claim_time ON customer_captcha_claims(claimed_at_ms);
CREATE TABLE customer_rate_windows (
 scope TEXT NOT NULL,
 bucket INTEGER NOT NULL CHECK(bucket>=0),
 hits INTEGER NOT NULL CHECK(hits>0),
 PRIMARY KEY(scope,bucket)
);
CREATE INDEX idx_customer_rate_bucket ON customer_rate_windows(bucket);

-- Durable daily claim: one verification dispatch/FID/day, independent of capability churn.
CREATE TABLE customer_verification_claims (
 fid_fingerprint TEXT NOT NULL CHECK(length(fid_fingerprint)=64 AND fid_fingerprint NOT GLOB '*[^0-9a-f]*'),
 day_bucket INTEGER NOT NULL CHECK(day_bucket>=0),
 attempt_key TEXT NOT NULL UNIQUE CHECK(length(attempt_key)=32 AND attempt_key NOT GLOB '*[^0-9a-f]*'),
 claimed_at_ms INTEGER NOT NULL CHECK(claimed_at_ms>0),
 PRIMARY KEY(fid_fingerprint,day_bucket)
);
CREATE INDEX idx_customer_verification_day ON customer_verification_claims(day_bucket);
