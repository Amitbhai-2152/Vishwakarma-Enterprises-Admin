-- REVIEW ONLY. Apply only to a separate test D1 instance seeded with fictional products.
-- Never apply to the verified owner shadow database in Phase 4B.
CREATE TABLE catalogue_review_head (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 candidate_version TEXT NOT NULL REFERENCES catalogue_versions(version_id),
 revision INTEGER NOT NULL CHECK(revision BETWEEN 0 AND 5000),
 high_water INTEGER NOT NULL CHECK(high_water BETWEEN 0 AND 999999999999999)
);
INSERT INTO catalogue_review_head SELECT 1,s.candidate_version,0,s.product_high_water FROM catalogue_state s JOIN catalogue_versions v ON v.version_id=s.candidate_version WHERE s.singleton=1 AND s.active_version IS NULL AND v.kind='migration_candidate' AND v.source_commit='fixture' AND v.version_id='candidate-fixture-only';
CREATE TABLE catalogue_review_events (
 revision INTEGER PRIMARY KEY CHECK(revision BETWEEN 1 AND 5000),
 product_id TEXT NOT NULL,
 request_id TEXT NOT NULL UNIQUE CHECK(length(request_id)=32),
 operation_hash TEXT NOT NULL CHECK(length(operation_hash)=64),
 kind TEXT NOT NULL CHECK(kind IN ('save','hide','restore','create','replace-image')),
 overlay_json TEXT NOT NULL CHECK(json_valid(overlay_json) AND length(CAST(overlay_json AS BLOB))<=50000),
 created_at INTEGER NOT NULL,
 base_json TEXT CHECK(base_json IS NULL OR (json_valid(base_json) AND length(base_json)<=50000)),
 image_data TEXT CHECK(image_data IS NULL OR length(image_data)<=349528),
 image_sha TEXT CHECK(image_sha IS NULL OR length(image_sha)=64),
 image_revision INTEGER REFERENCES catalogue_review_events(revision),
 CHECK((kind='create')=(base_json IS NOT NULL)),
 CHECK((image_data IS NULL)=(image_sha IS NULL))
);
CREATE INDEX catalogue_review_by_product ON catalogue_review_events(product_id,revision DESC);
CREATE TRIGGER catalogue_review_event_guard BEFORE INSERT ON catalogue_review_events BEGIN
 SELECT CASE WHEN NOT EXISTS (
   SELECT 1 FROM catalogue_review_head h
   JOIN catalogue_state s ON s.singleton=1 AND s.active_version IS NULL AND s.candidate_version=h.candidate_version
   JOIN catalogue_versions v ON v.version_id=h.candidate_version AND v.kind='migration_candidate' AND v.source_commit='fixture' AND v.version_id='candidate-fixture-only'
   WHERE h.singleton=1 AND NEW.revision=h.revision+1 AND (
     (NEW.kind='create' AND NEW.product_id=printf('P%03d',h.high_water+1) AND NOT EXISTS(SELECT 1 FROM catalogue_products p WHERE p.version_id=h.candidate_version AND p.product_id=NEW.product_id) AND NOT EXISTS(SELECT 1 FROM catalogue_review_events e WHERE e.product_id=NEW.product_id)) OR
     (NEW.kind!='create' AND (EXISTS(SELECT 1 FROM catalogue_products p WHERE p.version_id=h.candidate_version AND p.product_id=NEW.product_id) OR EXISTS(SELECT 1 FROM catalogue_review_events e WHERE e.product_id=NEW.product_id AND e.kind='create')))
   ) AND (NEW.image_data IS NULL OR (SELECT COUNT(*) FROM catalogue_review_events WHERE image_data IS NOT NULL)<100)
 ) THEN RAISE(ABORT,'invalid review event') END;
END;
CREATE TRIGGER catalogue_review_event_advance AFTER INSERT ON catalogue_review_events BEGIN
 UPDATE catalogue_review_head SET revision=NEW.revision,high_water=high_water+CASE WHEN NEW.kind='create' THEN 1 ELSE 0 END WHERE singleton=1 AND revision=NEW.revision-1;
 SELECT CASE WHEN changes()!=1 THEN RAISE(ABORT,'review advance failed') END;
END;
CREATE TRIGGER catalogue_review_immutable_update BEFORE UPDATE ON catalogue_review_events BEGIN
 SELECT RAISE(ABORT,'append only');
END;
CREATE TRIGGER catalogue_review_immutable_delete BEFORE DELETE ON catalogue_review_events BEGIN
 SELECT RAISE(ABORT,'append only');
END;
