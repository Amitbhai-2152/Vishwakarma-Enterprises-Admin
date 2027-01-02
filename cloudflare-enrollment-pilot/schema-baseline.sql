-- Baseline documentation only: the owner already created this table manually.
-- Do not reapply or modify the live schema without a separate review.
CREATE TABLE pilot_enrollments (
 device_key TEXT PRIMARY KEY NOT NULL CHECK(length(device_key)=64 AND device_key NOT GLOB '*[^0-9a-f]*'),
 state TEXT NOT NULL CHECK(state IN ('pending_verification','revoked')),
 eligible INTEGER NOT NULL DEFAULT 0 CHECK(eligible=0),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 consent_version TEXT, consented_at_ms INTEGER,
 token_fingerprint TEXT UNIQUE, token_iv BLOB, token_ciphertext BLOB,
 updated_at_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL,
 CHECK(updated_at_ms>0), CHECK(expires_at_ms=updated_at_ms+2592000000),
 CHECK((state='pending_verification' AND consent_version IS NOT NULL AND consent_version='shop-offers-v1'
 AND consented_at_ms IS NOT NULL AND consented_at_ms=updated_at_ms
 AND token_fingerprint IS NOT NULL AND length(token_fingerprint)=64 AND token_fingerprint NOT GLOB '*[^0-9a-f]*'
 AND typeof(token_iv)='blob' AND length(token_iv)=12
 AND typeof(token_ciphertext)='blob' AND length(token_ciphertext) BETWEEN 56 AND 4112)
 OR (state='revoked' AND consent_version IS NULL AND consented_at_ms IS NULL
 AND token_fingerprint IS NULL AND token_iv IS NULL AND token_ciphertext IS NULL))
);
CREATE INDEX idx_pilot_expiration ON pilot_enrollments(expires_at_ms);
