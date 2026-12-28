# Phase 30B — Backup & Recovery Centre
Open `/backup-center.html` from the admin home or System Health. Production requires the existing valid admin and authorized GitHub owner session. No paid service, additional credentials, external backup integration, script deployment, schema change or new schedule.

## Backup scope and suggested intervals
The source shortcuts search Drive by the documented full production titles; they do not access or identify the actual file ID. Verify the exact original title and account before copying. Keep all copies private and separate from TEST.
- Daily (after business activity): **Vishwakarma Enterprises – Estimate Register** (whole workbook, including order activity, tracking access, order restrictions and notification consent/outbox tabs if present), **Vishwakarma Enterprises – Private Payments**, **Vishwakarma Enterprises – Private Inventory**.
- Weekly or after changes: **Vishwakarma Enterprises – Customer Complaints**, **Vishwakarma Enterprises – Private Purchase Costs**, **Vishwakarma Enterprises – Private Financial Snapshots**, **Vishwakarma Enterprises – Private Expenses**. More frequent copies may be appropriate for actively changing data.
- Weekly and before/after significant releases: private independent full Git backups of both repositories (including history and tracked assets). A ZIP is a working-tree snapshot, not full history; GitHub history is not an independent backup. Use the existing owner's approved product export separately as needed.
- Monthly and after each change: restricted service recovery notes (Apps Script project/deployment versions and bindings, properties names and secure references, triggers, Netlify/Cloudflare/OneSignal settings and deployment locations). Keep sensitive values in an existing secure credential store and preserve access separately. The checklist does not accept secrets or file IDs.

## Procedure
1. From Drive, open the exact original spreadsheet, use File > Make a copy, choose a restricted location and date the copy (e.g. 2026-12-28). Keep all tabs, including hidden tabs. Confirm no public or unintended sharing. If possible keep an independently stored encrypted offline backup. An XLSX export alone may not preserve Google-specific features, script properties or bindings.
2. Open the copy; compare tab names, headers and recent records against the live source. Do not edit history or rely on opening alone to guarantee recovery.
3. Record verification only after making/updating and checking a current dated copy. Verify both Git repositories for the code task; verify current private notes for configuration. The confirmation is manual owner attestation, not an automated test of backup integrity.
4. In incident recovery, pause affected writes and automations with the owner; preserve the live/damaged data; assess backup timestamp, bindings, subsequent events and transaction reconciliation. Test in isolation before a reviewed recovery. Never replace production from an older copy without protecting newer transactions. Rebinding Apps Script projects requires separate review; no automatic restoration here.

## Local checklist
History contains only the last five distinct owner-attested IST calendar dates per task in this browser's local storage. Not encrypted, not synced, not proof of file possession; cleared browser storage loses reminders, **not actual backups**. No spreadsheet IDs, names of customers, amounts, file contents, credentials, or links supplied by the owner are stored. Dates are stored only after an explicit checkbox and session re-verification. A mistaken mark can be removed without deleting any actual backup. The app reads no production spreadsheets, uploads nothing, and calls no external API for backup operations. Preview is fictional and cannot access storage or live destinations. Production shortcuts use ordinary navigation to provider websites; they do not copy any data.

## Verification
- `node tests/backup-center.mjs`: model and signed owner access, exact check-only API, preview rejection, dates, history, undo.
- `node tests/backup-center-preview.mjs`: mocked DOM, zero-network/storage preview, owner verification, explicit attestation, persistence failure, due filtering and session rejection.
- After a successful Netlify preview, review desktop/mobile layout. Test a fictional mark and undo in preview; check isolation.
- After owner merge, sign in and connect GitHub, verify a real current private copy, record its date, reload and check history. Check due-only mode and that a mistaken mark can be removed. Verify no data files changed via this page. Production access and backup existence require owner verification; do not create fictional production marks or change live records.
- Roll back by reverting the PR and redeploying Netlify. Existing data, backups and scripts remain intact. Local dates can remain in the browser; removing them does not remove backups.
