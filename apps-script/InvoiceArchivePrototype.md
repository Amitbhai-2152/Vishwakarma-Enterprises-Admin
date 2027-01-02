# PDF archive — Phase 1 (offline review only)

Purpose: preserve one actual PDF per registered order in a future private Drive folder, using the existing private invoice number and a recognizable sanitized customer name, such as `VE-900001_Walk-in-Customer.pdf` (fictional example). Phase 1 does not create, authorize, deploy or connect any Apps Script, trigger, spreadsheet or Drive folder. The existing public and staff checkout paths and order records are untouched.

## What this prototype proves

- Processing is disabled unless explicitly enabled in `TEST_FIXTURE_ONLY`; there is no production code path, public endpoint, or trigger.
- A versioned, bounded, validated and deterministic fixture snapshot is rendered as escaped sample HTML. Amounts are integer paise, unknown rates/delivery remain pending, and a shop bill requires an acknowledged initial payment fixture. The sample carries a prominent TEST notice.
- File names preserve Hindi/other letters, strip unsafe path characters and use a walk-in fallback. The stable identity is the existing private invoice ID, not a mutable customer name or filename.
- The fake store is locked per invoice: matching original bytes and metadata are accepted as already archived, conflicting or multiple records fail closed, no file is replaced. An ambiguous create outcome is reported; an explicit later invocation reconciles by identity before considering another create.
- The PDF checks are bounded header/trailer checks plus a SHA-256 checksum for integrity, not a complete PDF parser or a proof of authentic contents. The fixture PDF is not the PDF produced by Google's HTML conversion.

Run `node tests/invoice-archive-prototype.mjs` from the repository root. This is an offline test with a fake store and minimal PDF fixture, and requires no Google credentials. Never paste live customer records or IDs into the test.

## Remaining gates — do not deploy this prototype

1. Review a real converted sample PDF in an isolated Google test project: typography (Hindi/English), actual clean business logo, A4/multipage layout, totals, missing prices, and staff payment details. Existing browser PDF and server PDF may differ; exact-byte equivalence would require a separately approved change to the delivery path. The current placeholder template is deliberately not the live bill design.
2. Build a separate private processor that reads authoritative register/payment snapshots (not customer uploads); keep register headers, invoice sequence and payment ledger unchanged. Define archive eligibility for registered public estimates versus completed shop bills, and explicit recovery of interrupted sales. A later status/payment change must not silently overwrite the original PDF. No processing of historical records without separate owner approval.
3. Verify a single owner-controlled private folder and storage quota; use a separate archive metadata index with immutable identity, template/snapshot and PDF digest, file ID, and state. Prove folder/identity checks and crash-safe reconciliation against actual Google Drive, where same-name files are possible; no assumption of atomic Drive+Sheets transactions. Fail closed on ambiguous duplicates; do not broaden the public register's Google authorization. Keep all settings disabled in production until test gates pass.
4. Add protected Orders-page retrieval, ensuring the user also has correct Drive access (or a separately authorized private retrieval route); do not make files public or expose private invoice numbers in public acknowledgements. Test preview isolation and privacy before activation.

Rollback for this phase: revert the reviewed commit. No external resource or live deployment exists to undo. Later external activations require a separate documented rollback procedure.
