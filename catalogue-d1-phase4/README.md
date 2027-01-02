# Phase 4A — secure review draft foundation (not deployed)
 
The verified 191-product remote shadow migration is an immutable recovery checkpoint. Do not change it or apply this schema to it. This initial increment intentionally does not touch the real Manage Products page, public website, production catalogue, image bytes, any bindings, or production configuration.
 
## Design
- Separate fictional-only database contract: original Phase 3 schema plus additive draft schema, seeded with fictional records and a separate fixture marker, exact fixture version ID and fixture source commit. Both the read gate and event insertion gate independently check the fixture identity. No production dataset is accepted by the review route without deliberate changes.
- Netlify adapter requires deploy-preview context, exact configured preview origin, existing valid admin session, same-origin POST and a dedicated review-only HMAC secret. All other modes fail closed. Worker accepts only the fixed review Worker origin/path, signed requests within 60 seconds, explicit fictional-only mode and fixture marker. No deployment config/binding/secret has been supplied.
- Append-only per-product revisions. Editing another product does not cause a stale conflict; editing the same product from an older revision is rejected. Request ID + exact body hash support safe retries after uncertain responses. SQLite trigger advances revision atomically with the event; previous event rows cannot be overwritten or removed.
- Review draft operations: view one product, save bilingual name/description/features, featured flag, availability, MRP and existing size MRPs without changing variant identity, hide, restore an earlier revision (including the original), list up to 100 history entries. Unknown properties and image references remain untouched. No new product/ID, identity changes, image uploads, bulk restores or publishing are enabled in this increment.
- Candidate and active pointers remain immutable for this path; original records/images are read, never written. No customer, private finance, inventory or order data is included.
 
## Test
Node 24: node catalogue-d1-phase4/review-test.mjs. The test exercises actual SQLite with synthetic product and image data, signs and verifies requests, tests disabled/missing auth, wrong origin, stale revisions, incompatible edits, idempotency, hide/restore history, original record and ID preservation and Netlify preview isolation. It does **not** test real Cloudflare D1 execution or deployed Netlify auth. Dedicated read-only CI runs the tests with Node 24; existing full regression remains unchanged. Initial review commit passed both [catalogue regression](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/actions/runs/53301104670) and [existing full regression](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/actions/runs/53301104519). Subsequent extra fixture-identity gate requires CI rerun.
 
## Next gates
1. CI must pass; review code and test boundaries.
2. Prepare a separate fictional-only review environment (do not use the owner shadow DB); verify actual Cloudflare D1 triggers and preview authentication/bridge without widening credentials; no new paid service.
3. Add an isolated review interface reusing the current Product Editor workflow, with typed variant and image validation, server allocation of non-reused IDs, queued draft saves/backup and conflict recovery. No real product editing or public publishing until these are tested.
4. Separate approval and reviewed migration needed for production activation. Preserve the 191-product recovery checkpoint and independent archive before switching.
 
Rollback: close draft or revert the isolated code. No database changes are required because the new schema is not provisioned; never drop existing storage. 
