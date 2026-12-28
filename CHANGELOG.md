# Change log — Vishwakarma Enterprises (Admin)

This log records reviewed developer changes, their verification and recovery notes. New entries go at the top. Git commit history remains the authoritative record of exact file changes, timestamps and data-publishing commits. See [AGENTS.md](AGENTS.md) for the required process.

## 2026-12-28 — Phase 26B.3C: integrate existing Expense Manager (PR #35)
- Owner reported existing Expense Manager setup configured/deployed and six setup checks passed; genuine expense write verification not established. Supersedes the earlier plan to leave expense setup inactive. Added date-aligned, aggregate-only signed expense reads from the existing isolated ledger, with category/month totals and corrected entries excluded. Existing expense writes, keys, sheet schema, and protected product editor unchanged.
- Dashboard shows recorded operating expenses, estimated/verified covered product margins, and product profit after recorded expenses only when all completed orders have cost coverage and expense readings are valid. Actual net profit remains unavailable. Expense-disabled/legacy/malformed-bridge states remain distinct from recorded zero. Preview and CSV use explicit fictional labeling.
- Local mocked expense register, financial automation, expense/dashboard preview suites passed, including read-only summary, date boundaries, corrected entries, zero/loss, reuse denial, signed calls, unavailable states and no production/source mutation. Prior unchanged sales, payment, purchase cost, snapshot and finance-preview regression suites also passed locally. Hosted UI and actual production verification pending. See [deployment and rollback](docs/FINANCIAL-OVERVIEW.md); update only existing Financial Manager and Expense Manager deployments, no new Netlify variables, keys, sheets or triggers. Revert reviewed code and restore prior script versions without deleting ledger rows.

## 2026-12-28 — Phase 26B.3C: private financial overview
- Added a read-only owner-only financial dashboard, selected-date sales and historical cost coverage, recorded collection/outstanding summaries, charts and aggregate CSV. Net profit remains unavailable; Expenses preserves its existing disabled switch and displays “This website is disabled for now.” No protected product editor or public catalogue changes.
- Enhanced the existing Financial Manager Apps Script with a signed aggregate read and optional private Payments source binding, without changing existing snapshot/automation writes or the Orders and Payments projects. No live data or deployment changes made here. Preview is fictional and production requires existing finance authorization.
- Local financial automation and consolidated-report regression tests passed, including source-write prevention, partial cost coverage, corrupted ledger, mismatched totals, legacy fallback, HMAC, owner/origin/preview denial. Hosted preview and live owner verification pending. See [deployment and rollback instructions](docs/FINANCIAL-OVERVIEW.md). Revert the reviewed PR and restore the prior financial script version if needed; retain all private records.

## Unreleased — 2026-12-27 — Phase 26B.2: private payment management
- Separate responsive Payments & Collections dashboard, links from Orders and Business Analytics, receipt/refund/void-with-reason, current balance, refund due on cancellation, all-time net recorded collections and clearly page-scoped outstanding totals. Real confirmed order identity/amount/status retrieved by signed read-only existing Orders list/detail; no Orders Apps Script or fulfilment changes. New isolated private payment ledger with distinct key, explicit disabled-by-default production switch, real admin/GitHub owner authentication, same-origin and exact host isolation, signed requests, revision/idempotency, no destructive corrections. No payment gateway, public changes, Product Editor, existing data or additional paid service.
- Local mocked real cookies and HMAC, wrong spreadsheet rejection, partial payment, overpayment denial, actual refund, correction audit, cancelled liability, duplicate retry, stale revisions and no upstream contact on auth/preview deny pass. JS/TOML syntax checked; visual and actual hosted verification pending. [Setup, accounting limits, rollback](docs/PAYMENT-MANAGEMENT.md). Independent disable and preserve ledger.

## Unreleased — 2026-12-27 — Phase 26B.1: private purchase cost manager
- Dedicated responsive admin screen with catalogue variant search, coverage, public MRP reference, private per-unit cost entry, explicit unknown and recent append-only revision history. Existing catalogue and editor untouched. Production-only API requires real admin and authorized GitHub owner session, dedicated disabled-by-default bridge, fresh HMAC/nonce, strict variant allowlist, bounded payloads, same-origin and response validation. Separate blank private spreadsheet with exact title and ID binding, no order/register or public changes. No fictional production costs.
- Local mocked real cookie/HMAC, sheet title, duplicate variant denial, zero vs unknown, signature, preview/disabled rejection, append-only history, conflicts and idempotency tests pass; JavaScript/TOML syntax checked. Browser visual and hosted setup pending. [Private setup, boundaries and rollback](docs/PURCHASE-COSTS.md). Disable cost activation independently and retain private cost history.

## Unreleased — 2026-12-27 — Phase 25.2: production Orders recovery
- Owner reports existing Orders and analytics both rejected and deployed health JSON lacks production mode, consistent with legacy Orders.gs deployed instead of OrdersProduction.gs. Apply staff-only pricing audit display to the production-specific core, preserving its existing mode-bound signature, binding, quote and guarded analytics paths. Correct prior deployment documentation and add a private recovery procedure. No external deployment, properties or data changes performed.
- Local staff production/legacy detail, existing Orders and analytics regression suites pass; owner must confirm correct deployment, restore production source and verify live health, Orders and analytics. Revert code if necessary without deleting data or restoring the incorrectly deployed legacy script.

## Unreleased — 2026-12-27 — Phase 25.1: optional analytics helper compatibility
- PR #29 full regression identified a legacy Orders script loaded without the new helper. Dispatch only analytics requests to the helper when installed; ordinary list/detail/update remain available without it. Document the guarded hook. Extend the original signed Orders regression to verify missing-helper rejection before sheet reads and installed-helper read-only analytics.
- Local Orders regression and sales report suites PASS; hosted recheck pending. No external deployment or production data change.

## Unreleased — 2026-12-27 — Phase 25: Business Analytics
- Dedicated admin analytics page with date filters, prior-period comparison, completed order value, requests/pipeline, checkout mode, fulfilment, product rankings and aggregate CSV. Preview uses isolated synthetic data; production requires the existing authenticated, signed Orders bridge. Report is read-only and contains no customer fields. Payment/profit not inferred. Added strict range/response validation, single aggregate request, and separate Apps Script helper with two narrow production dispatch hooks; preserve owner source modifications. No catalogue, Product Editor, public checkout, TEST bridge, sheet schema, external settings or order processing changes.
- Verification: local mocked aggregation and signed handler regressions (IST, cancellation, comparisons, totals, product deduplication, auth and preview denial). Browser rendering unavailable locally; owner preview and actual deployed read-only figures pending. [Deployment and rollback](docs/SALES-ANALYTICS.md); revert PR and restore prior Orders deployment version if needed, without deleting rows.

## Unreleased — 2026-12-27 — Phase 24E.2: shop authorization diagnostics
- Owner reported generic authorization failure after configuring production. Show fixed, copyable error code and actionable next step directly in production handoff popup, classify bad key configuration only after admin/GitHub authorization, distinguish denied signed preflight, unsupported register version, invalid response, HTTP and transport errors. Never show key values, raw response bodies, sheet IDs or exception text. All authorization, binding, signatures, production switches, rate limits, and TEST path remain unchanged.
- Verification: local mock production bridge, generator, TEST bridge and popup diagnostic assertions; actual owner failure code remains unknown until new popup deployed. No Apps Script changes, no public site changes, no data writes or variable changes. Rollback revert this review commit; production switch behavior remains unchanged.

## Unreleased — 2026-12-27 — Phase 24E: disabled production custom billing bridge
- Owner reported all five Phase 24D TEST checks passed. Add separate production-only signed checkout route and popup on existing admin host, with existing owner/admin authentication, current rotating code, production-only key/epoch, read-only signed register readiness check and explicit switch. Same fixed production register /exec destination, no user-supplied endpoint. Existing TEST bridge and protected Product Editor untouched.
- Expose staff-only original MRP/selling price audit in private Orders.gs/detail UI; normal response/schema/status flow remains compatible. No notification or tracking deployment changes. Setup, activation and rollback in [STAFF-PRICE-PRODUCTION.md](docs/STAFF-PRICE-PRODUCTION.md); companion public branch phase24e-production-staff-billing. Local mocked production/TEST bridge, generator and Orders detail tests passed; hosted verification pending. No external deployments, variables or rows modified.

## Unreleased — 2026-12-27 — Phase 24D: authenticated TEST checkout bridge
- Add a disabled-by-default same-origin authenticated bridge and small admin popup on the existing production admin host; do not alter OAuth or the protected Product Editor. Exact approved Cloudflare TEST version preview, current rotating code, existing authorized admin/GitHub session, in-memory bounded grant, fixed fictional identity/items, server-only HMAC and TEST destination. Existing production generator and delivery/order settings unchanged.
- Companion public draft PR #56. See [STAFF-PRICE-TEST-HANDOFF.md](docs/STAFF-PRICE-TEST-HANDOFF.md) for private setup and rollback. Local mocked handler and existing generator regression passed; actual deployment, popup and private TEST row verification remain pending. No external settings or data changed.

## Unreleased — 2026-12-27 — Phase 24C.1: production admin generator only
- Owner reported GitHub OAuth redirect mismatch on TEST previews. Add separate Shop Price Code page/card from main, retaining existing admin and GitHub owner session validators and unchanged OAuth callback. Automatic ten-minute rotating code, countdown/copy, no user-selected code, server-only production-specific HMAC seed.
- Production-only exact host/deploy context, explicit disabled-by-default switch and independent seed; reject preview and TEST generator variables. No public unlock or order integration, no changes to Product Editor, offers, catalogue, checkout, registers or existing production settings. The TEST draft admin PR #24 and public draft PR #56 remain separate. Setup/rollback: [STAFF-PRICE-CODE-PRODUCTION.md](docs/STAFF-PRICE-CODE-PRODUCTION.md).
- Verification: offline code/handler regression includes expiry, rotation, production gating, preview and TEST rejection, actual session-cookie validators, origin, denial of custom codes, cache and persistence checks. Hosted owner verification pending. No production deployment, secrets, OAuth, or external configuration changed.

## Unreleased — 2026-12-22 — Phase 15A.3: Cloudflare complaint origin readiness
- Allow the exact new customer workers.dev origin in the existing production complaint CORS handler, preserving GitHub origin and existing TEST/preview isolation, signing, validation, rate limits and no public read. No product editor or external settings changed. Public counterpart branch: `phase15b-cloudflare-live-gate`.
- Local mock complaint and customer environment suites PASS; verified only exact new origin preflight accepted, preview/foreign origins rejected, other environments unchanged. Real deployment and read-only preflight pending. Roll back by reverting this change if required; no private data recovery needed.

## Unreleased — 2026-12-22 — Phase 13A: comprehensive automated regression checks
- Add a separate read-only full-regression CI job, preserving the existing workflow name, triggers and smoke job. Discover and run all 16 current admin regression entry points (tests/*.mjs and root *-test.mjs) covering authentication, orders, complaints, restrictions, settings, offers, delivery and recovery. Report each suite independently and fail the job if any suite fails; no deployment, external credentials, data writes, branch protection or required-check changes.
- Verification: Phase 13 local Node 24 regression 16/16 admin entry points passed on the pinned production source; new GitHub Actions Node 20 job must pass on this PR before owner review. Tests use mock services; no new live orders or live deployment checks. Runtime, product editor and configured rates unchanged.
- Counterpart review branch: Vishwakarma-Enterprises / phase13a-full-regression. Rollback: revert only the workflow and changelog change; no external configuration or records to restore.

## Unreleased — 2026-12-22 — Phase 12A.6: guarded production delivery activation
- Existing Delivery Manager can activate, update and disable production rates only through the exact authenticated production deployment and authorized GitHub owner session. Activation/update additionally requires the production-only `DELIVERY_PRODUCTION_ACTIVATION_ENABLED` variable and exact typed confirmation. First activation must match the saved inactive configuration. Known TEST fixture/PIN rejected in production writes. Turning off the activation gate blocks activation/update, not already-active customer pricing; disable explicitly. Disable preserves persisted rates, does not depend on the activation gate, and never alters orders.
- External state before release: public PR #22 and admin PR #19 merged; production seed verified disabled and empty; TEST pricing disabled and existing test orders retained. Owner reported Production Orders deployment completed; signed Orders log not supplied in chat. Owner supplied PASS log for read-only production estimate register/catalogue/delivery configuration. Existing production deployment URLs/properties kept; no new schema changes. See [Phase 12A.6](PHASE-12A6.md).
- Verification: mocked publisher auth, context, first activation, gate, exact confirmation, stale write, TEST isolation, fixture rejection, active update, rollback/deactivation and DOM mock production/TEST/preview paths, draft and model regression. Live visual preview and production activation not verified. No actual production writes, no product editor or customer-site changes.
- Rollback: disable active rates first (or owner edits only enabled=false in production delivery settings if the admin endpoint cannot be reached). Verify repository and customer propagation; then remove gate/revert UI. Never remove v3 retry compatibility or existing order rows.
 
## Unreleased — 2026-12-22 — Phase 12A.3E: saved settings auto-load
- Owner-reported TEST deactivation appeared to lose settings; verified GitHub preserved the full village, PIN, fixed fee and free threshold with pricing OFF. Automatically read the authenticated environment's settings on open/refresh; clean repository views update, unsaved edits, invalid input, open dialogs and separately saved local drafts stay intact. Show a difference notice. Confirmed writes update the unchanged submitted view; no automatic publishing. Preserve legacy local drafts and version the browser cache.
- Runtime acceptance: real TEST customer fixed and threshold-free quotes registered correctly, incorrect PIN blocked, both tracking links generated automatically; live tracking verified for free delivery. Owner confirmed TEST Sheet and admin charges/totals. Deactivation verified by read-only GitHub configuration. No production records or product editor touched.
- Verification: draft synchronization regression tests, mocked DOM clean startup/activate/deactivate, delayed fetch edit preservation, saved local draft preservation and JS syntax check; refreshed live UI pending. No backend, schema, variables or customer-site changes. Roll back the UI if required, preserving disabled TEST settings and records. PR #19; companion public PR #22.

## Unreleased — 2026-12-22 — Phase 12A.3E: Explicit TEST delivery activation
- Delivery Manager now distinguishes verified repository state from the local simulator and requires separate confirmation for TEST activation/update or disabling. Disable preserves the saved rates and existing order records. No automatic production activation; the server rejects active writes in production, previews, and wrong contexts. The existing authenticated fixed-path GitHub publisher and compare-and-swap guard remain.
- Earlier external TEST Orders and Estimate deployments were owner-reported completed; owner confirmed new pending-price order appeared in TEST Sheets and admin. Live customer tracking showed confirmation and completion with separately confirmed items and delivery totals; automatic tracking retry recovery verified before timeout fix. Actual numeric fixed/free registration and fresh automatic tracking still pending.
- Verification: both branch variants passed mocked publisher and delivery-model regression suites and JS syntax check. Live browser responsive/activation verification pending; local browser executable unavailable. No new variables, script migrations, product edits, or rate changes. Public PR #22 contains inactive production configuration, admin PR #19 contains this reviewed integration. See [Phase 12A.3E](PHASE-12A3E.md).
- Recovery: disable TEST pricing before reverting the manager; preserve existing rows and v3 retry support. If a GitHub response is unconfirmed, reload and verify before retrying. Production remains unchanged.

## Unreleased — 2026-12-22 — Phase 12A.3C: Admin original delivery quote
- Orders list and detail distinguish saved estimated delivery and total from net items and independently confirmed amounts; confirmation pre-fills valid fees but still requires owner verification. Missing/manual or inconsistent delivery amounts remain pending. Existing headers, signatures, activity state machine and sequence unchanged.
- Both Orders bridge variants and UI model passed 11 mocked quote cases each, including legacy responses, numeric zero, malformed data, immutable estimates and separate confirmed amounts; public catalogue regression suite passed. TEST bridge additionally verifies exact TEST spreadsheet title. No product editor, production rates, or publishing changes.
- External deployment: existing TEST Orders bridge and TEST estimate register need owner deployment and actual registration validation. No new variables or columns. Production settings remain disabled. See [Phase 12A.3C](PHASE-12A3C.md); companion public PR #22.
- Rollback: keep pricing disabled; restore existing bridge version or revert reviewed UI, preserve all rows and sequence; never remove v3 retry support after v3 registration.
 
## Unreleased — 2026-12-21 — Delivery configuration validation alignment (12A.3B)
- Reject ambiguous village aliases across both languages for the same PIN, matching the new authoritative customer/server pricing model. Existing inactive-only publisher unchanged. Model and mocked publishing tests passed. No product editor, live rates or register changes here. Revert model change only if necessary; do not publish ambiguous names.
 
## Unreleased — 2026-12-21 — Phase 12A.3A: Inactive delivery configuration publishing
- **Scope:** Delivery Manager draft (previous PR #19) plus authenticated inactive configuration save/load, recent GitHub versions and draft restore, existing TEST/PRODUCTION credentials and fixed branch routing. No product editor or catalogue edits.
- **Safety:** Public configuration contains village rules only. Server rejects enabled pricing, unknown fields, stale base SHA, unauthorized requests and wrong deployment contexts. TEST writes only to the public TEST branch. No automatic live prices, spreadsheet schema or Apps Script changes.
- **Verification:** Delivery quote model and mocked publishing security tests passed in both admin variants; JavaScript syntax and TOML parsed locally. Actual authenticated TEST deployment pending.
- **Rollback:** Revert admin UI/API PR; preserve any inactive configuration and Git history. Related public configuration PR to be reviewed. See [Phase 12A.3A](PHASE-12A3A.md).

## Unreleased — 2026-12-21 — Pickup address (Phase 12A.2 follow-up)
- **Scope:** Orders detail shows a nonempty pickup address under Customer address (optional); delivery label unchanged. No changes to product editor, authentication, publishing, Google Sheets, or bridge configuration.
- **Verification:** Syntax and display-condition tests passed locally; authenticated dedicated TEST check pending. Companion public PR #21 (Amitbhai-2152/Vishwakarma-Enterprises).
- **Rollback:** Revert this admin UI change only; saved order records are untouched.

## Unreleased — 2026-12-21 — Phase 11C: System Health Centre
- **Scope:** Extend the admin Environment Manager and existing read-only diagnostic API from four to eight checks. Add status cards, clear fault guidance, partial retry, tab-scoped IST success timestamps and a request cooldown. Customer destinations and environment navigation are preserved.
- **Reason:** Identify failing connections without touching customer records or switching between several services.
- **Verification:** Four local Node test suites passed (new diagnostic and simulated UI tests, existing environment and complaint integration tests). Actual authenticated deployment checks and physical mobile/desktop rendering remain pending. Tracking checks the page only; catalogue check is basic format validation, GitHub read access does not prove writes.
- **Compatibility:** No new secret, schema, deployment setting, external dependency or public website change. No product editor/catalogue changes.
- **Rollback:** Revert the review PR or dedicated TEST-only change; no external recovery needed. See [Phase 11C notes](PHASE-11C.md).

## Unreleased — 2026-12-21 — Change-record standard
- **Scope:** Documentation only. Add this changelog, repository change-management instructions and the pull-request template.
- **Reason:** Keep a durable record of the purpose, implementation, checks and recovery of each change, even across future sessions.
- **Verification:** Existing main documentation and recent commit history inspected; PR diff should contain only the three new documentation files. No website, catalogue, Apps Script or deployment setting is changed by this PR.
- **Rollback:** Revert the documentation PR if necessary. No runtime or external data migration.

## 2026-12-21 — Phase 11B: Dedicated TEST customer and admin destinations
- **Scope:** Admin environment-aware customer and register links, isolated TEST complaint bridge. Main contains [PR #16](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/pull/16), at [24276a6f35](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/24276a6f3551c2b3f06cb6846f470d8015165848). Dedicated TEST workspace: [ve-test-workspace](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/tree/ve-test-workspace).
- **Verification:** Owner reported successful operation after TEST deployment; detailed independent production end-to-end retesting is not recorded here. See [Phase 11B notes](PHASE-11B.md).
- **Rollback:** Revert admin PR #16 only after checking dependent changes; keep TEST branches isolated. External deployment/configuration changes require separate review; never route TEST to PRODUCTION.

## Historical baseline — selected existing main milestones
The following entries are taken from recent GitHub commit titles and UTC commit dates, not a reconstruction of test results. A milestone title describes what that commit claimed; it does not prove a particular deployment or external configuration succeeded. Earlier history, individual fixes and routine publishing are preserved in the [full commit history](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commits/main/).

| Commit date (UTC) | Recorded title | Commit |
| --- | --- | --- |
| 2026-12-21 | Phase 11B: environment-aware customer links and isolated TEST complaints (#16) | [24276a6f35](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/24276a6f3551c2b3f06cb6846f470d8015165848) |
| 2026-12-21 | Phase 11A.7: isolated TEST workspace and read-only connection manager (#15) | [9cde5441af](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/9cde5441af65040270efa99248e32a582dd0816f) |
| 2026-12-21 | Phase 11A.1 — Website Control Center (interactive preview) (#14) | [87b30c2ec8](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/87b30c2ec89a22329b449ee0b7577a9411ecfc43) |
| 2026-12-21 | Phase 10A.2 — Private complaints inbox and WhatsApp resolution (#13) | [2213db9de8](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/2213db9de831d09bcc058e511adddb6946f8fc99) |
| 2026-12-18 | Phase 6 — Private order management workspace (#12) | [841f0a2653](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/841f0a2653793105646b632db42d7b88db7bc602) |
| 2026-12-18 | Phase 5 — Discounts & Offers admin with public/unlisted codes (#11) | [24e17c35b9](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/24e17c35b9974d140733ccb1b39bb9b69e2b4e0a) |
| 2026-12-07 | Add safe Duplicate Product action (#10) | [03d055026e](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/03d055026e6c7a798f8f56007d9fa0a805f3a138) |

## Entry format for future changes
- Date (IST), phase/title and target environment
- Purpose, behaviour and affected files/components
- Related PR/commit links
- Tests performed/results, pending checks and limitations
- External setup/migration (non-sensitive), compatibility and rollback






## 2026-12-27 — Phase 26B.3A: Financial foundation
- Added private Financial Foundation workspace, signed owner-only production API, standalone append-only financial snapshot register, and deterministic integer-paise merchandise gross profit calculation. Read-only completed Orders bridge; confirmed merchandise revenue is already net of discounts, delivery excluded, any missing cost blocks total profit, negative profit supported. Owner-attested invoice/stock evidence and historical line totals are required because order details omit exact variant IDs and existing cost history cannot establish inventory-lot COGS. No automatic current-rate matching or retroactive estimates.
- No changes to public site, protected product editor, existing Apps Scripts or data. Production remains disabled; see [deployment, audit, limitations and rollback](docs/FINANCIAL-FOUNDATION.md). Disable flag and redeploy to roll back while retaining history.
- Local mocked/new regression tests passed: historical revisions, zero vs unknown, loss, discount/delivery, signed bridge, auth/origin/preview rejection, tamper detection, stale writes, retries, and no destructive writes. Existing purchase costs, payments and sales-report tests passed unchanged. Hosted preview, GitHub CI and owner-approved live verification pending.

## 2026-12-27 — Phase 26B.3A refinement: one-click historical rate capture
- Updated pending financial foundation PR to reduce manual work: completed-order queue shows captured/missing status, one-click capture matches exact raw order product/brand/size/occurrence/unit to immutable historical rate revisions recorded no later than completion. New finance-only read-only source binding validates production sheet names, headers and row identity; no writes or script changes to Orders or Purchase Costs. No current-rate fallback, no client-submitted estimate values. Estimated costs/profit visibly separated from actual verification; unknown stays incomplete. Manual actual corrections append new history and never prefill estimates as verified. No automatic background trigger or production activation.
- New mocked source integration tests passed (exact variant, later rate exclusion, cleared rate, missing identity, one-click idempotency, estimated vs verified, correction and source write denial); original finance, payment, cost and sales tests pass. Hosted preview and CI pending. Setup adds two private source sheet IDs in the new finance project only; see [Financial Foundation](docs/FINANCIAL-FOUNDATION.md). Disable FINANCE_PROD_ENABLED to roll back without deleting history.

## 2026-12-27 — Phase 26B.3A refinement: simple profit view and optional auto capture
- Simplified the normal UI to selling amount, buying cost and estimated/verified profit, with three separate queue counts and missing-price exceptions. Advanced corrections/history collapsed; sample preview shows complete and incomplete orders. Fixed shared preview history array and duplicate revision merging. No source or production data modified.
- Added opt-in isolated 15-minute finance-only scheduled capture, maximum five orders per tick, using validated completed order activity and exact raw variant IDs; excludes pending/cancelled, preserves prior snapshots, uses original historical rate cutoff, shared lock and deterministic request IDs. Disabled unless explicitly set FINANCE_AUTO_ENABLED=true and installed by owner; no existing script deployments changed. Stop finance trigger and disable both flags for rollback. No paid service introduced; Apps Script quotas apply.
- Local scheduled capture, source mutation prevention, duplicate prevention, invalid activity, kill switch and preview DOM simulation passed; existing finance, payment, cost and sales regressions passed. Chromium executable missing; hosted visual/CI and production verification pending. See [Financial Foundation](docs/FINANCIAL-FOUNDATION.md).


## 2026-12-28 — Phase 26B.3B: Private Expense Manager
- New simple owner-only expense page, quick entry with default IST paid date/cash, category and optional note, monthly total and category bars, paginated history, append-only mistake reversal. Expense date filters cover all active paid expense entries in selected month. Stock purchases/other non-operating items excluded by instructions; not net profit or cash reconciliation. Sample-only preview and production disabled by default.
- Isolated signed expense API, standalone bound register (new private sheet/script only); no source data access, existing Orders, Costs, Payments, Financial Manager or product editor changes. Dedicated key, origin/context/owner authorization, replay and duplicate guards. Local mocked ledger and preview DOM tests passed; hosted visual review, CI and live activation/verification pending. [Setup and rollback](docs/EXPENSE-MANAGEMENT.md): disable production switch and redeploy while retaining all rows.

