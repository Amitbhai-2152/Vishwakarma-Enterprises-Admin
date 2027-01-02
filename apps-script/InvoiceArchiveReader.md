# Phase 4 — read-only PDF access in existing Orders
The owner reported the Phase 3 fixture PDF test successful. Duplicate rerun evidence and actual visual inspection of all fixture PDFs have not been separately confirmed in chat; verify before activation.

This phase adds a read-only optional archive section within the existing Orders detail panel. Preview displays a clearly marked fictional sample layout only. Live Orders using the old bridge or with disabled archive reader show no archive controls. Once the future index exists and the reader is explicitly enabled, a valid matching record offers Google Drive View PDF / Download PDF links. The user must be signed into the Google account granted access to the PDF, independent of GitHub admin sign-in. No link grants permission; no general sharing is allowed. The reader does not access Drive or validate current Drive sharing; the future writer must verify privacy and integrity upon creation, and Drive enforces its permissions on access.

Proposed committed-only index in the existing private production workbook (new tab, **not** the Estimate Register table):
`Invoice Archive`
Headers, exact order: Private estimate no. | Public reference | PDF file ID | Filename | PDF SHA256 | Archived at (ISO) | Document type

Only verified, committed PDF rows are written by a future separate private processor. A single matching ID/reference, valid filename, digest, immutable timestamp (UTC ISO string) and document type (ESTIMATE or SHOP_BILL) are required. Multiple matches, wrong tab ID, malformed data, missing permissions or failures return unavailable without blocking order detail. No list response exposes archive file IDs. Reader gate: `INVOICE_ARCHIVE_READER_ENABLED` must be true and `INVOICE_ARCHIVE_INDEX_TAB_ID` must identify the exact sheet tab in the already-bound production spreadsheet. Do not set these before the writer/index is reviewed and verified. The Netlify relay sanitizes returned archive metadata and the browser constructs only fixed Google Drive URLs. No new endpoint or credentials.

This review changes the existing Orders UI/bridge source but does not deploy a new Apps Script, create a tab, read production data, grant Drive access, change the register schema, or enable archive retrieval. The existing deployment can continue using its previous bridge until the writer is ready, then perform one coordinated upgrade. The archive source/processor and actual authorized Google retrieval still require integration and end-to-end tests.

Rollback: revert the review PR. If reader later enabled, first remove or disable INVOICE_ARCHIVE_READER_ENABLED and redeploy the previous bridge if necessary. No change to existing PDF files is required.
