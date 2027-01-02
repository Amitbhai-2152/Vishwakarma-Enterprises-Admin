-- Operational rehearsal only. Never apply to the verified recovery D1 or to any existing database.
PRAGMA foreign_keys=ON;
CREATE TABLE catalogue_snapshot(
 version_id TEXT PRIMARY KEY CHECK(length(version_id)=64),
 source_version TEXT NOT NULL,
 source_sha256 TEXT NOT NULL CHECK(length(source_sha256)=64),
 product_count INTEGER NOT NULL CHECK(product_count BETWEEN 1 AND 5000),
 byte_length INTEGER NOT NULL CHECK(byte_length BETWEEN 1 AND 1900000),
 body BLOB NOT NULL CHECK(typeof(body)='blob' AND length(body)=byte_length)
);
CREATE TABLE catalogue_image(
 sha256 TEXT PRIMARY KEY CHECK(length(sha256)=64),
 byte_length INTEGER NOT NULL CHECK(byte_length BETWEEN 1 AND 1900000),
 width INTEGER NOT NULL CHECK(width>0),
 height INTEGER NOT NULL CHECK(height>0),
 image BLOB NOT NULL CHECK(typeof(image)='blob' AND length(image)=byte_length)
);
-- Content-addressed records are shared across snapshots and draft history.
CREATE TABLE catalogue_record(
 sha256 TEXT PRIMARY KEY CHECK(length(sha256)=64),
 byte_length INTEGER NOT NULL CHECK(byte_length BETWEEN 1 AND 1900000),
 payload BLOB NOT NULL CHECK(typeof(payload)='blob' AND length(payload)=byte_length)
);
CREATE TABLE catalogue_snapshot_product(
 version_id TEXT NOT NULL REFERENCES catalogue_snapshot(version_id),
 product_id TEXT NOT NULL,
 ordinal INTEGER NOT NULL CHECK(ordinal>=0),
 source_payload_sha256 TEXT NOT NULL REFERENCES catalogue_record(sha256),
 image_sha256 TEXT REFERENCES catalogue_image(sha256),
 PRIMARY KEY(version_id,product_id),
 UNIQUE(version_id,ordinal)
);
-- Only versions explicitly released in a future reviewed atomic cutover may be served.
CREATE TABLE catalogue_release(version_id TEXT PRIMARY KEY REFERENCES catalogue_snapshot(version_id),released_at INTEGER NOT NULL);
CREATE TABLE catalogue_pointer(singleton INTEGER PRIMARY KEY CHECK(singleton=1),active_version TEXT REFERENCES catalogue_release(version_id),high_water INTEGER NOT NULL CHECK(high_water>=0));
CREATE INDEX catalogue_snapshot_product_image ON catalogue_snapshot_product(image_sha256,version_id);
CREATE TRIGGER snapshot_immutable_update BEFORE UPDATE ON catalogue_snapshot BEGIN SELECT RAISE(ABORT,'immutable snapshot'); END;
CREATE TRIGGER snapshot_immutable_delete BEFORE DELETE ON catalogue_snapshot BEGIN SELECT RAISE(ABORT,'immutable snapshot'); END;
CREATE TRIGGER image_immutable_update BEFORE UPDATE ON catalogue_image BEGIN SELECT RAISE(ABORT,'immutable image'); END;
CREATE TRIGGER image_immutable_delete BEFORE DELETE ON catalogue_image BEGIN SELECT RAISE(ABORT,'immutable image'); END;
CREATE TRIGGER record_immutable_update BEFORE UPDATE ON catalogue_record BEGIN SELECT RAISE(ABORT,'immutable record'); END;
CREATE TRIGGER record_immutable_delete BEFORE DELETE ON catalogue_record BEGIN SELECT RAISE(ABORT,'immutable record'); END;
CREATE TRIGGER product_immutable_update BEFORE UPDATE ON catalogue_snapshot_product BEGIN SELECT RAISE(ABORT,'immutable product record'); END;
CREATE TRIGGER product_immutable_delete BEFORE DELETE ON catalogue_snapshot_product BEGIN SELECT RAISE(ABORT,'immutable product record'); END;
CREATE TRIGGER release_immutable_update BEFORE UPDATE ON catalogue_release BEGIN SELECT RAISE(ABORT,'immutable release'); END;
CREATE TRIGGER release_immutable_delete BEFORE DELETE ON catalogue_release BEGIN SELECT RAISE(ABORT,'immutable release'); END;
CREATE TRIGGER release_validate BEFORE INSERT ON catalogue_release BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalogue_snapshot s WHERE s.version_id=NEW.version_id AND s.product_count=(SELECT COUNT(*) FROM catalogue_snapshot_product p WHERE p.version_id=s.version_id)) THEN RAISE(ABORT,'incomplete snapshot') END;
END;
CREATE TRIGGER released_product_insert_guard BEFORE INSERT ON catalogue_snapshot_product WHEN EXISTS(SELECT 1 FROM catalogue_release WHERE version_id=NEW.version_id) BEGIN SELECT RAISE(ABORT,'released snapshot sealed'); END;
CREATE TRIGGER high_water_guard BEFORE UPDATE ON catalogue_pointer WHEN NEW.high_water<OLD.high_water BEGIN SELECT RAISE(ABORT,'ID high water cannot decrease'); END;
CREATE TRIGGER pointer_delete_guard BEFORE DELETE ON catalogue_pointer BEGIN SELECT RAISE(ABORT,'pointer immutable identity'); END;
