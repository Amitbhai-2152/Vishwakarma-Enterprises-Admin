# Phase 12A.1 — Delivery Manager draft and configuration model

## Scope and decisions
The user approved starting the delivery plan. Actual villages, PINs, fees and business policy choices are not yet supplied. The draft starts empty, village-based calculation and free delivery disabled, and unlisted requests set to manual confirmation in the simulator. These are editable, **not live** defaults. No real fees or locations are invented.

The Control Centre links to a separate Delivery Manager. It supports draft village records (stable ID, English/Hindi name, PIN, availability, fixed/manual rate, minimum order), global simulator rules, an optional positive free-delivery threshold, search, add/edit/remove, and validated JSON backup/import. The simulator accounts for pickup, missing prices, unserved areas, unknown villages, PIN mismatch, higher of global/village minimum, fixed fees, free delivery and bulky/manual quotation. Amounts are integer paise. It is a design simulator; the future backend must independently verify inputs and pricing and determine manual-quote eligibility.

Drafts save explicitly in localStorage, isolated by origin (review preview, TEST and PRODUCTION). Export/import is the way to transfer draft configurations; no draft is synchronized or published. Invalid files are rejected without changing the draft; replacing a draft requires confirmation. No personal data is needed. The page's CSP forbids network connections. Do not enter customer data into it.

## Verification
- `node tests/delivery-model.mjs`: passed schema, monetary validation, duplicate checks and quote cases.
- Syntax, DOM references, Netlify TOML and isolated navigation checks passed locally.
- Actual browser preview/manual checks pending review; no live delivery calculation or checkout exists in this phase.

## Owner review
1. Open Delivery Manager through Control Centre or preview link.
2. Add a fictional village with a six-digit PIN and hypothetical fixed charge; enable village pricing to simulate. Test unavailable/manual/free and minimum rules. Save and reload; export, import and remove the fictional village.
3. Confirm the existing Control Centre and customer checkout still behave unchanged. Do not publish assumed prices or use customer details.
4. Follow future Phase 12A.2–12A.4 work for secure publishing, checkout and server verification. The existing global delivery switch/minimum and Google Sheets column schema remain unchanged now. This phase requires no new deployment settings, keys or Apps Script operations.

Rollback: revert this documentation/UI PR; no external config, catalogue or Sheets migration. Optional local draft remains on that browser; an export can preserve it.
