# Catalogue migration Phase 3 - isolated shadow import

This directory is review-only tooling. Do not deploy it as a public API. It deliberately does not change Manage Products, checkout, the published catalogue, GitHub publishing, Netlify, or the public Worker.

## Safety boundaries

- Use a **new dedicated** D1 database, proposed name `ve-product-catalogue-shadow`. Do not target QR Studio, enrollment, inventory, or any existing database.
- Do not bind it to production or activate its candidate. The schema intentionally rejects a non-null active pointer. A later reviewed migration would have to introduce activation.
- Keep TEST and PRODUCTION databases, previews and credentials separate. No production customer records or credentials are included.
- The recovery archive, generated SQL, local SQLite database and cloud exports contain real catalogue data and must stay private/off Git. Do not commit them.
- Source JSON bytes, ID registry, draft, manifest and checksum list are preserved as separate recovery documents. Products are also stored as exact serialized per-record bytes in two ordered snapshots. Every image is content-addressed, preserving original bytes and sharing identical images across both snapshots.
- The import uses plain CREATE TABLE and INSERT, not replace/upsert/drop; a duplicate import fails rather than overwriting anything. If an isolated cloud import fails partway, stop and inspect the target; never rerun on existing data by default.

## Local generation and verification

Node 24+ is required (built-in SQLite; no dependencies). Extract the previously verified recovery ZIP to a private directory, then:

```sh
node catalogue-d1-phase3/migrate.mjs generate /path/to/extracted-recovery /path/to/new-private-output
```

The generator verifies every archive checksum, original Git blob hash, source catalogue and candidate parity, the permanent ID high-water value, each image source/byte hash, all ordered product fields and the recovery documents. It creates a SQLite rehearsal, private SQL import and verification report. The import limits each BLOB append to 32,000 bytes (hex statements under 100 KB), leaves the active pointer null, and verifies that a repeat import fails without altering data. The local rehearsal uses SQLite, not the deployed D1 service.

## Remote import procedure (completed once; do not repeat on existing database)

The existing shadow import has been verified. The following commands are retained only for a future specifically authorized **fresh isolated** database. Confirm the account remains on Workers Free, database count/storage capacity, and current catalogue Git blob/counter against the recovery manifest. If they changed, reconcile again before import. Sign in using the owner's normal Cloudflare OAuth via Wrangler; do not paste credentials into chat or code. Use a logged-in terminal and list databases first.

```sh
npx wrangler@4 whoami
npx wrangler@4 d1 list
# Only after confirming the proposed name is unused and free capacity remains:
npx wrangler@4 d1 create ve-product-catalogue-shadow
npx wrangler@4 d1 execute ve-product-catalogue-shadow --remote --file=/path/to/private-output/catalogue-shadow-import.sql
npx wrangler@4 d1 export ve-product-catalogue-shadow --remote --output=/path/to/private-output/remote-readback.sql
node catalogue-d1-phase3/migrate.mjs verify-export /path/to/extracted-recovery /path/to/private-output/remote-readback.sql
```

Confirm the exact account and target each time. A successful remote import response is not sufficient: verify the remote export against all source records and images. If D1's export format is unsupported by the local verifier, stop and adapt the verifier rather than mark the result passed. No Worker route or binding, no production switch, no remote deletion.

## Evidence and rollback

2027-01-02: local real SQLite rehearsal using the verified owner recovery package passed 187 baseline records / 759 sizes and 191 candidate records / 766 sizes; 191 product image references / 188 distinct exact image blobs; all 196 source checksum entries; five original recovery documents; product high-water at least 194; active pointer null. Database size about 12.5 MB, SQL about 21.9 MB. Exact GitHub state was rechecked at Phase 2; recheck before actual remote import. The owner subsequently created the isolated D1 database and reported a successful Wrangler import: 1,379 queries, 806 rows read, 2,343 rows written, 11.70 MB. On 2027-01-02 the owner exported the remote SQL; the verifier independently reconstructed that export and passed all record, variant, image-byte, recovery-document, checksum, integrity, foreign-key, ID-high-water and null active-pointer checks. The live GitHub catalogue blob was rechecked and unchanged. No Worker has been bound and no public/admin runtime integration has been performed. The complete independent Library upload failed in Phase 2; retain the verified local ZIP and arrange an off-device copy before activation.

Decline or close this review to abandon the tooling. No rollback of existing production is necessary. The separate shadow database has been provisioned and verified; preserve it until recovery review. Never delete a database merely to revert code.
