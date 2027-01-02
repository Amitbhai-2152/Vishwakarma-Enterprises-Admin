-- Isolated shadow catalogue only. Never run against an existing database.
-- No production binding, active version, write API, or automatic activation.
CREATE TABLE catalogue_versions (
  version_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('published_baseline','migration_candidate')),
  source_commit TEXT NOT NULL,
  source_document_sha256 TEXT NOT NULL CHECK(length(source_document_sha256)=64),
  product_count INTEGER NOT NULL CHECK(product_count>0),
  UNIQUE(kind)
);
CREATE TABLE catalogue_assets (
  sha256 TEXT PRIMARY KEY CHECK(length(sha256)=64),
  media_type TEXT NOT NULL CHECK(media_type='image/jpeg'),
  byte_length INTEGER NOT NULL CHECK(byte_length>0 AND byte_length<1900000),
  width INTEGER NOT NULL CHECK(width>0),
  height INTEGER NOT NULL CHECK(height>0),
  image_bytes BLOB NOT NULL CHECK(typeof(image_bytes)='blob' AND length(image_bytes)<=byte_length)
);
CREATE TABLE catalogue_products (
  version_id TEXT NOT NULL REFERENCES catalogue_versions(version_id),
  product_id TEXT NOT NULL,
  ordinal INTEGER NOT NULL CHECK(ordinal>=0),
  payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64),
  byte_length INTEGER NOT NULL CHECK(byte_length>0 AND byte_length<1900000),
  product_json BLOB NOT NULL CHECK(typeof(product_json)='blob' AND length(product_json)<=byte_length),
  image_sha256 TEXT NOT NULL REFERENCES catalogue_assets(sha256),
  PRIMARY KEY(version_id,product_id),
  UNIQUE(version_id,ordinal)
);
CREATE TABLE catalogue_recovery_documents (
  name TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL CHECK(length(sha256)=64),
  byte_length INTEGER NOT NULL CHECK(byte_length>0 AND byte_length<1900000),
  document_bytes BLOB NOT NULL CHECK(typeof(document_bytes)='blob' AND length(document_bytes)<=byte_length)
);
CREATE TABLE catalogue_state (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  active_version TEXT REFERENCES catalogue_versions(version_id) CHECK(active_version IS NULL),
  candidate_version TEXT NOT NULL REFERENCES catalogue_versions(version_id),
  product_high_water INTEGER NOT NULL CHECK(product_high_water>=0)
);
