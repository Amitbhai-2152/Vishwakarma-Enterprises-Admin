-- New FID owner pilot database ONLY. Never apply to the 35G/H database.
CREATE TABLE fid_owner_enrollments (
 device_key TEXT PRIMARY KEY NOT NULL CHECK(length(device_key)=64 AND device_key NOT GLOB '*[^0-9a-f]*'),
 state TEXT NOT NULL CHECK(state IN ('pending_verification','revoked')),
 eligible INTEGER NOT NULL DEFAULT 0 CHECK(eligible=0),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>=1),
 consent_version TEXT, consented_at_ms INTEGER,
 fid_fingerprint TEXT UNIQUE, fid_iv BLOB, fid_ciphertext BLOB,
 updated_at_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL,
 CHECK(updated_at_ms>0), CHECK(expires_at_ms=updated_at_ms+2592000000),
 CHECK((state='pending_verification' AND consent_version IS NOT NULL AND consent_version='fid-owner-test-v1'
 AND consented_at_ms IS NOT NULL AND consented_at_ms=updated_at_ms
 AND fid_fingerprint IS NOT NULL AND length(fid_fingerprint)=64 AND fid_fingerprint NOT GLOB '*[^0-9a-f]*'
 AND typeof(fid_iv)='blob' AND length(fid_iv)=12
 AND typeof(fid_ciphertext)='blob' AND length(fid_ciphertext) BETWEEN 17 AND 1040)
 OR (state='revoked' AND consent_version IS NULL AND consented_at_ms IS NULL
 AND fid_fingerprint IS NULL AND fid_iv IS NULL AND fid_ciphertext IS NULL))
);
CREATE INDEX idx_fid_owner_expiration ON fid_owner_enrollments(expires_at_ms);
