-- Additive only. Do not rebuild or modify fid_owner_enrollments.
CREATE TABLE fid_owner_verifications (
 device_key TEXT PRIMARY KEY NOT NULL REFERENCES fid_owner_enrollments(device_key),
 enrollment_revision INTEGER NOT NULL CHECK(enrollment_revision>=1),
 state TEXT NOT NULL CHECK(state IN ('issued','verified')),
 nonce_hash TEXT,
 challenge_expires_at_ms INTEGER NOT NULL,
 issued_at_ms INTEGER NOT NULL CHECK(issued_at_ms>0),
 verified_at_ms INTEGER,
 CHECK(challenge_expires_at_ms=issued_at_ms+120000),
 CHECK((state='issued' AND nonce_hash IS NOT NULL AND length(nonce_hash)=64 AND nonce_hash NOT GLOB '*[^0-9a-f]*' AND verified_at_ms IS NULL)
 OR (state='verified' AND nonce_hash IS NULL AND verified_at_ms IS NOT NULL AND verified_at_ms>=issued_at_ms AND verified_at_ms<challenge_expires_at_ms))
);
CREATE TABLE fid_owner_verification_claims (
 approval_id TEXT PRIMARY KEY NOT NULL CHECK(length(approval_id)=32 AND approval_id NOT GLOB '*[^0-9a-f]*'),
 bucket INTEGER NOT NULL UNIQUE CHECK(bucket>=0),
 attempt_key TEXT NOT NULL UNIQUE CHECK(length(attempt_key)=32 AND attempt_key NOT GLOB '*[^0-9a-f]*'),
 created_at_ms INTEGER NOT NULL CHECK(created_at_ms>0)
);
CREATE INDEX idx_fid_owner_claim_at ON fid_owner_verification_claims(created_at_ms);
