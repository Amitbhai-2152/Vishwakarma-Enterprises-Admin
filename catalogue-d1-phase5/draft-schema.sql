-- Add only to a NEW operational rehearsal DB, never the recovery checkpoint.
CREATE TABLE catalogue_draft_head(
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 base_version TEXT NOT NULL REFERENCES catalogue_release(version_id),
 epoch INTEGER NOT NULL CHECK(epoch>=1),
 revision INTEGER NOT NULL CHECK(revision>=0 AND revision<=50000)
);
CREATE TABLE catalogue_draft_event(
 revision INTEGER PRIMARY KEY CHECK(revision BETWEEN 1 AND 50000),
 epoch INTEGER NOT NULL,
 base_version TEXT NOT NULL REFERENCES catalogue_release(version_id),
 product_id TEXT NOT NULL,
 ordinal INTEGER NOT NULL CHECK(ordinal>=0),
 request_id TEXT NOT NULL UNIQUE CHECK(length(request_id)=32),
 operation_hash TEXT NOT NULL CHECK(length(operation_hash)=64),
 kind TEXT NOT NULL CHECK(kind IN ('create','save','hide','restore','replace-image')),
 record_sha TEXT NOT NULL REFERENCES catalogue_record(sha256),
 image_sha TEXT REFERENCES catalogue_image(sha256),
 created_at INTEGER NOT NULL
);
CREATE INDEX catalogue_draft_event_latest ON catalogue_draft_event(epoch,product_id,revision DESC);
CREATE VIEW catalogue_draft_effective AS
 WITH latest AS(
   SELECT e.*,ROW_NUMBER() OVER(PARTITION BY e.product_id ORDER BY e.revision DESC) AS rank
   FROM catalogue_draft_event e JOIN catalogue_draft_head h ON h.singleton=1 AND h.epoch=e.epoch AND h.base_version=e.base_version
 )
 SELECT product_id,ordinal,record_sha,image_sha,revision FROM latest WHERE rank=1
 UNION ALL
 SELECT p.product_id,p.ordinal,p.source_payload_sha256,p.image_sha256,0
 FROM catalogue_snapshot_product p JOIN catalogue_draft_head h ON h.singleton=1 AND h.base_version=p.version_id
 WHERE NOT EXISTS(SELECT 1 FROM latest e WHERE e.product_id=p.product_id);
CREATE TRIGGER draft_event_guard BEFORE INSERT ON catalogue_draft_event BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM catalogue_draft_head h JOIN catalogue_pointer p ON p.singleton=1 AND p.active_version=h.base_version
  WHERE h.singleton=1 AND NEW.epoch=h.epoch AND NEW.base_version=h.base_version AND NEW.revision=h.revision+1 AND NOT EXISTS(SELECT 1 FROM catalogue_publish_event WHERE request_id=NEW.request_id) AND NOT EXISTS(SELECT 1 FROM catalogue_rollback_event WHERE request_id=NEW.request_id) AND
  ((NEW.kind='create' AND NEW.product_id=printf('P%03d',p.high_water+1) AND p.high_water<999999999999998 AND NEW.ordinal=COALESCE((SELECT MAX(ordinal) FROM catalogue_draft_effective),-1)+1 AND NOT EXISTS(SELECT 1 FROM catalogue_draft_effective WHERE product_id=NEW.product_id) AND (SELECT COUNT(*) FROM catalogue_draft_effective)<2000)
   OR (NEW.kind!='create' AND EXISTS(SELECT 1 FROM catalogue_draft_effective WHERE product_id=NEW.product_id AND ordinal=NEW.ordinal)))
 ) THEN RAISE(ABORT,'stale or invalid draft event') END;
END;
CREATE TRIGGER draft_event_advance AFTER INSERT ON catalogue_draft_event BEGIN
 UPDATE catalogue_draft_head SET revision=NEW.revision WHERE singleton=1 AND revision=NEW.revision-1;
 SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'draft head did not advance') END;
 UPDATE catalogue_pointer SET high_water=high_water+1 WHERE singleton=1 AND NEW.kind='create';
END;
CREATE TRIGGER draft_event_no_update BEFORE UPDATE ON catalogue_draft_event BEGIN SELECT RAISE(ABORT,'immutable draft event'); END;
CREATE TRIGGER draft_event_no_delete BEFORE DELETE ON catalogue_draft_event BEGIN SELECT RAISE(ABORT,'immutable draft event'); END;
CREATE TABLE catalogue_publish_event(
 request_id TEXT PRIMARY KEY CHECK(length(request_id)=32),
 operation_hash TEXT NOT NULL CHECK(length(operation_hash)=64),
 epoch INTEGER NOT NULL,
 expected_revision INTEGER NOT NULL,
 base_version TEXT NOT NULL REFERENCES catalogue_release(version_id),
 target_version TEXT NOT NULL REFERENCES catalogue_snapshot(version_id),
 created_at INTEGER NOT NULL
);
CREATE TRIGGER publish_event_guard BEFORE INSERT ON catalogue_publish_event BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM catalogue_draft_head h JOIN catalogue_pointer p ON p.singleton=1 AND p.active_version=h.base_version
  JOIN catalogue_snapshot s ON s.version_id=NEW.target_version
  WHERE h.singleton=1 AND h.epoch=NEW.epoch AND h.revision=NEW.expected_revision AND h.base_version=NEW.base_version AND NOT EXISTS(SELECT 1 FROM catalogue_draft_event WHERE request_id=NEW.request_id) AND NOT EXISTS(SELECT 1 FROM catalogue_rollback_event WHERE request_id=NEW.request_id)
  AND s.product_count=(SELECT COUNT(*) FROM catalogue_draft_effective)
  AND s.product_count=(SELECT COUNT(*) FROM catalogue_snapshot_product WHERE version_id=s.version_id)
  AND NOT EXISTS(SELECT 1 FROM catalogue_draft_effective e WHERE NOT EXISTS(
   SELECT 1 FROM catalogue_snapshot_product sp WHERE sp.version_id=s.version_id AND sp.product_id=e.product_id AND sp.ordinal=e.ordinal AND sp.source_payload_sha256=e.record_sha AND sp.image_sha256 IS e.image_sha))
 ) THEN RAISE(ABORT,'stale or incomplete release') END;
END;
CREATE TRIGGER publish_event_commit AFTER INSERT ON catalogue_publish_event BEGIN
 INSERT OR IGNORE INTO catalogue_release VALUES(NEW.target_version,NEW.created_at);
 UPDATE catalogue_pointer SET active_version=NEW.target_version WHERE singleton=1 AND active_version=NEW.base_version;
 SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'active pointer CAS failed') END;
 UPDATE catalogue_draft_head SET base_version=NEW.target_version,epoch=epoch+1,revision=revision+1 WHERE singleton=1 AND epoch=NEW.epoch AND revision=NEW.expected_revision;
 SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'draft seal failed') END;
END;
CREATE TRIGGER publish_event_no_update BEFORE UPDATE ON catalogue_publish_event BEGIN SELECT RAISE(ABORT,'immutable publication receipt'); END;
CREATE TRIGGER publish_event_no_delete BEFORE DELETE ON catalogue_publish_event BEGIN SELECT RAISE(ABORT,'immutable publication receipt'); END;
CREATE TABLE catalogue_rollback_event(
 request_id TEXT PRIMARY KEY CHECK(length(request_id)=32),
 operation_hash TEXT NOT NULL CHECK(length(operation_hash)=64),
 epoch INTEGER NOT NULL,
 expected_revision INTEGER NOT NULL,
 base_version TEXT NOT NULL REFERENCES catalogue_release(version_id),
 target_version TEXT NOT NULL REFERENCES catalogue_release(version_id),
 created_at INTEGER NOT NULL
);
CREATE TRIGGER rollback_event_guard BEFORE INSERT ON catalogue_rollback_event BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM catalogue_draft_head h JOIN catalogue_pointer p ON p.singleton=1 AND p.active_version=h.base_version
  WHERE h.singleton=1 AND h.epoch=NEW.epoch AND h.revision=NEW.expected_revision AND h.base_version=NEW.base_version AND NEW.target_version<>NEW.base_version
  AND NOT EXISTS(SELECT 1 FROM catalogue_draft_event WHERE epoch=h.epoch)
  AND NOT EXISTS(SELECT 1 FROM catalogue_draft_event WHERE request_id=NEW.request_id)
  AND NOT EXISTS(SELECT 1 FROM catalogue_publish_event WHERE request_id=NEW.request_id)
 ) THEN RAISE(ABORT,'stale rollback or unsaved draft') END;
END;
CREATE TRIGGER rollback_event_commit AFTER INSERT ON catalogue_rollback_event BEGIN
 UPDATE catalogue_pointer SET active_version=NEW.target_version WHERE singleton=1 AND active_version=NEW.base_version;
 SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'rollback pointer CAS failed') END;
 UPDATE catalogue_draft_head SET base_version=NEW.target_version,epoch=epoch+1,revision=revision+1 WHERE singleton=1 AND epoch=NEW.epoch AND revision=NEW.expected_revision;
 SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'rollback head CAS failed') END;
END;
CREATE TRIGGER rollback_event_no_update BEFORE UPDATE ON catalogue_rollback_event BEGIN SELECT RAISE(ABORT,'immutable rollback receipt'); END;
CREATE TRIGGER rollback_event_no_delete BEFORE DELETE ON catalogue_rollback_event BEGIN SELECT RAISE(ABORT,'immutable rollback receipt'); END;
-- Conservative logical-byte budget, leaves space for SQLite indexes and rows; no automatic deletion.
CREATE TABLE catalogue_budget(singleton INTEGER PRIMARY KEY CHECK(singleton=1),used_bytes INTEGER NOT NULL CHECK(used_bytes BETWEEN 0 AND 314572800));
INSERT INTO catalogue_budget SELECT 1,
 COALESCE((SELECT SUM(byte_length) FROM catalogue_image),0)+COALESCE((SELECT SUM(byte_length) FROM catalogue_record),0)+COALESCE((SELECT SUM(byte_length) FROM catalogue_snapshot),0);
-- Explicit RAISE(ABORT), not just a CHECK on the counter: outer INSERT OR IGNORE
-- must not silently ignore a budget constraint and still store a new blob.
CREATE TRIGGER record_budget_guard BEFORE INSERT ON catalogue_record WHEN NOT EXISTS(SELECT 1 FROM catalogue_record WHERE sha256=NEW.sha256) BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalogue_budget WHERE singleton=1 AND used_bytes+NEW.byte_length<=314572800) THEN RAISE(ABORT,'storage budget exceeded') END;
END;
CREATE TRIGGER image_budget_guard BEFORE INSERT ON catalogue_image WHEN NOT EXISTS(SELECT 1 FROM catalogue_image WHERE sha256=NEW.sha256) BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalogue_budget WHERE singleton=1 AND used_bytes+NEW.byte_length<=314572800) THEN RAISE(ABORT,'storage budget exceeded') END;
END;
CREATE TRIGGER snapshot_budget_guard BEFORE INSERT ON catalogue_snapshot BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM catalogue_budget WHERE singleton=1 AND used_bytes+NEW.byte_length<=314572800) THEN RAISE(ABORT,'storage budget exceeded') END;
END;
CREATE TRIGGER charge_record AFTER INSERT ON catalogue_record BEGIN UPDATE catalogue_budget SET used_bytes=used_bytes+NEW.byte_length WHERE singleton=1; END;
CREATE TRIGGER charge_image AFTER INSERT ON catalogue_image BEGIN UPDATE catalogue_budget SET used_bytes=used_bytes+NEW.byte_length WHERE singleton=1; END;
CREATE TRIGGER charge_snapshot AFTER INSERT ON catalogue_snapshot BEGIN
 SELECT CASE WHEN (SELECT COUNT(*) FROM catalogue_snapshot)>1000 THEN RAISE(ABORT,'snapshot capacity') END;
 UPDATE catalogue_budget SET used_bytes=used_bytes+NEW.byte_length WHERE singleton=1;
END;
CREATE TRIGGER budget_no_delete BEFORE DELETE ON catalogue_budget BEGIN SELECT RAISE(ABORT,'budget guard'); END;
CREATE TRIGGER budget_no_decrease BEFORE UPDATE ON catalogue_budget WHEN NEW.used_bytes<OLD.used_bytes BEGIN SELECT RAISE(ABORT,'budget cannot decrease'); END;
