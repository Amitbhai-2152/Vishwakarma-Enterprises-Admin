# Phase 4B — fictional catalogue review editor (not deployed)

The verified 191-product remote shadow migration is a recovery checkpoint. Do not apply this schema to it or change its active pointer. No existing Manage Products page, public site, catalogue or original image bytes are changed.

## Design
- Separate fictional-only database: Phase 3 schema plus this review schema, seeded with fictional records, marker, exact fixture version and source commit. The existing signed bridge and preview-only authentication gates remain in force.
- Append-only events and a review-only high-water counter: new product IDs are allocated atomically on the server, not reused, and do not advance the original catalogue counter. Existing record edits, hide and restore preserve the originals. Request ID and exact body hash support safe retry; stale revisions are rejected.
- New product and replacement images are written in the same event as the draft; old photos are retained, and restore points to the earlier photo revision. No external image URLs are accepted. JPEG envelope/segment/dimension validation and SHA verification are performed server-side; the browser decodes/resizes new images. Structural validation is not a full image decoder. Cap: 256 KiB per photo, 100 image uploads and 5,000 revisions in the fictional fixture. Existing photo retrieval is also capped at 256 KiB for this fixture only.
- Separate review.html / review-ui.mjs / review.css. Lists fictional IDs; create, edit name/description/MRP, replace photo, hide and restore. The existing Phase 4A API still supports existing size price edits and other metadata; the provisional UI does not expose every field. The page is disabled outside the expected Netlify preview hostname; backend additionally requires exact preview origin, authenticated admin, HMAC and fixture binding. No publish action.
- Pending operations are preserved in distinct localStorage keys before any network submission, with exact retry and downloadable backup. Conflicts never automatically overwrite the latest revision. Pending backup is an export, not automatic import. Unsubmitted text is not automatically saved and the form warns before leaving when dirty. Browser storage can be cleared externally; server-confirmed revisions are the durable record. Review-only UI and schema are not a production replacement.

## Tests
Run Node 24: node catalogue-d1-phase4/review-test.mjs. Local execution passed 62 regression assertions on real SQLite, signed bridge, gate failures, replay, creation, concurrent distinct ID allocation, image restore, pending recovery and unchanged base/counter/active pointer. UI modules passed Node syntax checks. Netlify/Cloudflare deployed execution, mobile/browser interaction and actual authenticated preview remain unverified. Dedicated CI runs the suite; full existing checks also apply.

## Next gates
1. CI and review; do not merge yet.
2. Prepare a distinct fictional-only test environment if approved; verify actual D1 triggers, authentication, browser UI, reload/network/conflict tests and free-tier usage. Do not use the owner recovery database.
3. Complete real-data integration design for full Product Editor parity, durable server-side draft state, image sizing/storage, reconciliation and publication/rollback using the recovered catalogue. Preserve every original product and image. No real activation without separately approved, tested cutover and independent recovery archive.

Rollback: close/revert this review branch. No provisioned schema or production setting was changed. Never delete existing storage.
