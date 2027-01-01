# Vishwakarma Enterprises — Admin & Business Operations

Owner/staff administration for Vishwakarma Enterprises, a local hardware and plumbing retailer in Kajpa, Rafiganj, Aurangabad, Bihar. This is the companion backend/control panel for the public PWA, not a second storefront. It supports catalogue publishing, counter sales and estimates, order fulfillment, payments and collections, inventory/costs, financial reporting, customer management, promotions, notifications, delivery control, and system maintenance.

**Production admin:** https://leafy-panda-558fad.netlify.app/  
**Public storefront:** https://vishwakarma-enterprises.navodaya2152.workers.dev/  
**Companion public repository:** [Vishwakarma-Enterprises](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises)  
**Handoff baseline:** 31 December 2026, admin `main` commit `c6ee87e` before this documentation update. The README describes the architecture and observed baseline, not a live configuration inventory.

## Read first — new developers and AI assistants

- Read both repositories' READMEs and inspect the current source before proposing changes. Do not assume a historical phase, pilot file, activation flag or test is the current live release.
- **Protect Manage Products and its data.** The owner has invested substantial effort in the real product list. Never reset, delete, reseed, rename or bulk-edit catalogue rows, product IDs, images, prices, stock, or family IDs unless explicitly requested.
- Keep production and isolated test/review flows separate. No real customer data, test orders on production, financial ledger mutations, campaigns, credential exposure, or changes to production safety switches as part of a review.
- Prefer small targeted improvements, existing free-tier services, clear error reporting and a reviewable PR. No paid upgrades, new systems, schema migrations or changes to another provider without owner approval.
- The goal is dependable, simple retail operation with minimal work for shop staff, not a large ERP or endless feature development.

## System architecture

| Component | Ownership and responsibilities |
| --- | --- |
| Admin GitHub repository (this repo) | Admin interface, Netlify functions, production catalogue and images, Apps Script private bridge implementations, Cloudflare notification Worker sources and migrations, test suites |
| Netlify | Authenticated admin frontend and protected serverless APIs in `netlify/functions/`; GitHub OAuth, business bridges, owner-only operations |
| Public GitHub repository | Storefront, product browser, PWA, cart/estimate, staff checkout, order status, customer notification consent and public Apps Script register code |
| Cloudflare Workers (storefront) | Generated public production build; previews are isolated and do not write live orders |
| Google Sheets + Google Apps Script | Private estimate/order record and operational ledgers; customer records, tracking and outbox as applicable; separately configured TEST and PRODUCTION deployments |
| Cloudflare Workers + D1 | Customer FCM enrollment, device verification, campaign approvals/ledger and protected campaign console |
| Firebase FCM + OneSignal | Promotional push providers; OneSignal also provides the existing individual-order notification integration |

The public application directly reads only the published catalogue and public settings. The private Sheets, bridge secrets, costs, payment histories, staff credentials, notification credentials and customer device information are not public catalogue data. The browser does not hold GitHub write tokens or Firebase service account JSON.

## Admin page map

Current dashboard links cover these tools. Inspect `index.html` and `workspace-tool-nav.mjs` for the current grouping and routes.

| Area | Page(s) | Responsibility |
| --- | --- | --- |
| Business dashboard | `index.html`, `financial-overview.html` | Business summary and overview; not a separate authoritative ledger |
| Catalogue | `products.html` | Edit, duplicate, backup/restore and publish products, variants, images, specs and features |
| Sales and operations | `orders.html`, `payments.html`, `staff-price-code.html`, `complaints.html` | Orders, collections, authorized shop pricing and support |
| Stock and costs | `inventory.html`, `costs.html` | Inventory events/balances and purchase cost records, distinct from public stock availability |
| Finance | `finance.html`, `expenses.html`, `sales.html`, `financial-overview.html` | Revenue, payments/outstanding, expenses, reports and analytics |
| Customers & Marketing | `customers.html`, `offers.html` | Customer records, contacts/profiles, activity and leaderboards; promotional offers and campaign planning/handoff where available |
| Notifications | `notifications.html` | Provider-specific status, draft planning and protected composer access; order notices remain separate |
| Store controls | `control-center.html`, `delivery-manager.html`, `restriction-manager.html` | Public controls, delivery village/PIN/rates and order restrictions |
| Maintenance | `system-health.html`, `backup-center.html`, `environment-manager.html`, `monitoring.html`, `setup.html` | Diagnostics, backup, environment safety and GitHub setup |

Existing responsive shell, grouping, bilingual UI, theme and motion should be preserved. The product editor is especially sensitive; presentation work must not change editor contracts, IDs, forms, permissions or business logic.

## Product catalogue: canonical data and safe publication

The authoritative public catalogue is `data/products.json` on `main`; permanent product ID issuance uses `data/product-id-counter.json`. Assets are under `images/products/<product-id>/<image-key>.jpg`. The current editor uses **one primary product image**, replacing/removing it only on explicit save (legacy gallery fields may appear in old backups). The older multi-image README behavior is superseded. IDs are permanent, unique and automatically issued; never reuse removed IDs or reset the counter.

Product schema includes ID, brand, category, family ID where appropriate, bilingual name/description/features, specifications, availability, size variants with MRP, product-level MRP where relevant, unit, primary image and featured flag. Missing price is an enquiry, not a zero-cost sale. Product families group related brand/variant items for public browsing without changing stable IDs.

Key files: `products.html`, `admin.js`, `variants-admin.js`, `product-specifications-admin.js`, `feature-editor.js`, `auto-translate.js`, `catalogue-pdf.js`, `admin-config.js`, `netlify/functions/admin-publish.mjs`.

### Save and publish lifecycle

1. Load the catalogue and exact GitHub content SHA from the same response; verify the permanent ID registry independently.
2. Edit a chosen product locally; **Save Product** stores a browser draft and renders the new listing. It does not update the public catalogue.
3. **Publish Changes** sends the draft, base SHA and newly prepared images to the protected Netlify API. Authenticated production only.
4. Server validates allowed data, image paths/limits, unique IDs and schema, rejects stale base SHA, builds blobs/tree/commit together and advances `main` non-forcibly. Existing catalogue and images must remain intact on failure.
5. On success, the editor updates local state and clears the published draft. The public storefront reads committed catalogue data directly; no separate storefront deployment is required for catalogue-only changes.
6. A stale, conflicting, older backup or uncertain publication must not be blindly republished. Export a backup before discarding drafts; compare the canonical record and SHA, then reconcile intended changes.

The existing publish limits include up to 8 new images per publish and a 3 MB combined Base64 cap; this is a batch upload limit, not 8 images per product. A failed storage save must preserve the previous valid draft. Preview publishing is blocked. Avoid editing during publication; the async UI was observed to have incomplete mutation locking and no independent post-publish readback. These are potential targeted improvements, not permission to rewrite the editor.

**Incident note:** At the handoff, catalogue P167's name change was verified in commit `c6ee87e`, in current catalogue data and in the owner's admin display. The intermittent stale view after reopening was not reproduced; do not claim a cache bug or data loss was proved. Check the exact admin origin (both public and admin sites have `products.html`), displayed state, published SHA, and any preserved draft before modifying anything.

## Orders, estimates, payments and stock

- Public customers build shopping slips/estimates and submit via the validated register; WhatsApp handoff follows acknowledgement. Order status is not a payment receipt. Maintain supported order status transitions and recipient isolation.
- Counter sales reuse the public checkout in authenticated shop mode. Private temporary selling-price overrides do not mutate public MRP. Anonymous **fully paid pickup** walk-in sales are supported under strict authorized rules; unpaid/partial/delivery or ordinary public orders still require the required details. Do not invent a fake customer or phone.
- Store money in integer paise in calculation paths. Payment/collection records distinguish full, partial and unpaid; summaries and expenses are not automated bank settlement. Maintain reference and retry identities, audit history, payment authorization and validation.
- Inventory records and purchase cost data are business operational records, not a reason to overwrite catalogue availability. Preserve stock events and reconciliation; confirm business workflows before introducing automatic adjustments.
- Google Apps Script is the authoritative writer for private operations. The public repo's register implementation and this repo's Apps Script bridges must be compatible. A source-code update does not automatically update a manually deployed Apps Script web app.
- The public reference is an opaque customer reference; the private number is a sequential estimate number. `PRIVATE_REGISTER_HIGH_WATER` must remain at or above issued values. Never clear it during a cleanup, restore or migration. First genuine production sale after fake order cleanup should be verified during normal operations; no need to create another fake sale.
- Keep TEST and PRODUCTION Sheets, deployments, bridge credentials and validation separate. Do not copy test data into live ledgers or delete dependent records casually. Backup both Google Sheets and Apps Script before any authorized data migration; preserve header rows and the high-water state.

Examples of private operational sources: `apps-script/OrdersProduction.gs`, `apps-script/CustomerDirectory.gs`, `apps-script/CustomerRecords.gs`, `apps-script/CustomerContacts.gs`, plus corresponding public Apps Script register and staff/tracking sources. Netlify entry points include `admin-orders.mjs`, `admin-payments.mjs`, `admin-finance.mjs`, `admin-inventory.mjs`, `admin-customers.mjs` in `netlify/functions/`. Shared model/security helpers are in `netlify/functions/lib/`.

## Customer management and promotions

Customers & Marketing manages operational customer records, contact details and customer analytics, including order frequency and spending. A purchase/customer row is not promotional notification consent. Anonymous paid walk-in purchases must not generate fictitious contacts. The bridge can be version-gated and access-disabled independently; if it reports that the private Orders bridge needs upgrading, compare compatible Apps Script sources/deployed version first rather than disabling validation.

Offers and delivery rates are managed through existing authenticated tools and production activation guards. The public repo stores its corresponding validated settings. Preserve explicit activation and confirmation workflows; preview/test village data must not become live settings. Do not expose private costs or customer information in a public GitHub data file.

## Notification architecture and operational boundaries

There are two promotional providers and a separate per-order communication path:

| Path | Purpose |
| --- | --- |
| Public OneSignal consent / order notification integration | Existing shop opt-in and private individual-order notification flow; preserve operational behavior |
| Public Firebase consent | Explicit customer promotional enrollment, device ownership proof, consent revision and withdrawal |
| Permanent customer enrollment Worker | `ve-fcm-customer-enrollment.navodaya2152.workers.dev`; enrollment, verification and withdrawal under configured safeguards |
| Permanent customer admin Worker | `ve-fcm-customer-admin.navodaya2152.workers.dev`; owner-authenticated Firebase/OneSignal campaign review, approval, execution and status |
| Owner/pilot Workers and Firebase Hosting test pages | Historical staged diagnostics; not interchangeable with customer production enrollment/admin |

Source folders: `cloudflare-customer-enrollment/`, `cloudflare-customer-campaign/`, `cloudflare-enrollment-pilot/`, `cloudflare-fid-owner-pilot/`. Versioned filenames record release stages, not proof of what is actually deployed. Inspect the active Worker version, bindings and flags in Cloudflare read-only before an authorized change. The customer release and motion-composer release sources are useful current references; keep prior files for history/rollback rather than deploying them indiscriminately.

D1 stores enrollment and campaign records, including verification, expiration, rate controls, consent and campaign history/approval snapshots; migrations are additive where possible. Enrollment and campaign Workers must use the intended shared production binding (`CUSTOMER_ENROLLMENT_DB`); confirm exact bindings instead of creating duplicate databases. Enrollment data is protected using the configured storage key, device status/verification and explicit consent. Do not rotate or replace the storage key casually: existing encrypted data may become inaccessible. Turnstile helps limit abuse; it is not a substitute for owner authentication or device ownership proof.

Owner campaign operation: authenticate with configured GitHub owner authorization, compose/receive a draft from the admin planner, review eligible audience, explicitly approve, send and inspect status. Keep Firebase and OneSignal provider credentials separate. Latest inspected campaign release source caps Firebase at **500 eligible recipients**, batches of **10**, **5 campaigns/day** and a five-minute approval window; the live deployment and provider restrictions may differ. Do not bypass a disabled review button, daily ledger, approval expiry or uncertain outcome. Check history first; never automatically retry an ambiguous send. Provider acceptance does not mean device receipt.

- Both promotional providers may be available; avoid duplicate campaigns to devices enrolled with both.
- Order notifications are scoped to the particular order and separate consent, verified recipient, retry/outbox and withdrawal controls. They must not be sent to general marketing audiences.
- Public copy should be simple; provider specifics belong in protected admin UI and accurate privacy documentation, not promotional CTA filler.
- A previous Netlify direct sender exceeded Lambda environment size limits. The protected Cloudflare console/bridge and draft handoff were adopted; do not restore broad secret exposure or legacy direct sending as a shortcut. An inactive historical pilot is not necessarily a malfunction.

## Access control, secrets and deployment

### Admin authentication

Admin password login is intentionally public; protected pages/functions require the server-verified session. Existing design uses signed HttpOnly, Secure (HTTPS), SameSite cookies and server-managed GitHub OAuth session material; logout clears the session cookies. Owner GitHub authorization is required for production operations where coded; never put a PAT, access token or private key in browser local storage. Authentication/authorization and origin checks must fail closed. Session implementation is in `netlify/functions/lib/session.mjs`; inspect current source for exact expiry behavior.

Netlify publishes the repository root and functions from `netlify/functions/` as configured in `netlify.toml`. Preserve existing production/deploy-preview separation and headers. Verify the actual environment and production authorization before diagnosing a disabled operation. A previous deploy log indicated an account-tier rate-limit-rule limit; do not assume every configured edge rate limit is being enforced. Verify independent server controls and actual deployed behavior.

### Configuration reference (names only; never store values in README)

| Area | Examples of configuration identifiers |
| --- | --- |
| Netlify owner authentication | `ADMIN_PASSWORD`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
| Orders bridge | `ORDERS_PROD_REGISTER_URL`, `ORDERS_PROD_API_KEY`; existing isolated TEST equivalents |
| Customers | `CUSTOMERS_PROD_ENABLED`, `CUSTOMERS_CONTACT_WRITE_ENABLED`, `CUSTOMERS_PROFILE_WRITE_ENABLED`, `CUSTOMERS_FINANCE_ENABLED` |
| Payments / finance / inventory | `PAYMENTS_PROD_ENABLED`, `PAYMENTS_PROD_URL`, `PAYMENTS_PROD_KEY`; corresponding `FINANCE_PROD_*` and `INVENTORY_PROD_*` |
| Legacy/direct notification controls | `NOTIFICATIONS_PROD_ENABLED`, `NOTIFICATIONS_SEND_ENABLED`, `NOTIFICATIONS_PROMOTIONS_ENABLED`; legacy provider variables are not a requirement for the current protected composer |
| Cloudflare enrollment | `CUSTOMER_ENROLLMENT_DB`, `FCM_CUSTOMER_ACCEPT_NEW`, `FCM_CUSTOMER_VERIFICATION_ENABLED`, `FCM_CUSTOMER_STORAGE_KEY`, `FCM_CUSTOMER_TURNSTILE_SECRET`, `FCM_CUSTOMER_VERIFIER_SERVICE_ACCOUNT_JSON` |
| Cloudflare campaign console | `CUSTOMER_ENROLLMENT_DB`, `FCM_CUSTOMER_CAMPAIGN_SEND_ENABLED`, `FCM_CUSTOMER_CAMPAIGN_SERVICE_ACCOUNT_JSON`, `FCM_CUSTOMER_STORAGE_KEY`, `FCM_CUSTOMER_ADMIN_SESSION_KEY`, configured GitHub OAuth credentials |
| Protected OneSignal sending | `ONESIGNAL_ADMIN_REST_KEY`, `ONESIGNAL_ADMIN_PROMOTIONS_ENABLED`, owner-test controls |

Names are selected from the inspected source, not a complete list or instruction to create/set every variable. Read actual deployed release code and settings for exact names, types, dependencies, secrets and scopes. Use least-privilege service accounts and provider credentials only in authorized server-side secret storage. Do not paste secrets into AI chats, public READMEs, logs, frontend config, build output or GitHub. Do not add/remake credentials when an existing one is sufficient. Public Firebase configuration is distinct from service-account keys.

### Development and release

- Inspect `package.json` for dependencies (`@netlify/blobs` at the baseline) and use the lockfile if available. Review current GitHub Actions and exact test files under `tests/`; use mocked/isolated adapters, never production endpoint writes.
- Make targeted changes on a branch, run applicable tests and the full existing regression suite. Verify the PR changes only requested paths. Use Netlify Deploy Previews for safe review; a preview must not publish actual catalogue changes or invoke production mutations.
- Source commit/merge does not prove that an independently deployed Apps Script, Cloudflare Worker, D1 migration or runtime flag is current. Verify each required component, review logs without secret values and preserve rollback ability.
- No paid service or upgrade without approval. Netlify, Cloudflare, Firebase and GitHub quotas/policies can change; check current usage before relying on capacity or claiming everything is free.

## Handoff verification and remaining work

- At the baseline, 177 unique products and 744 size variants existed. Most prices and stock were unfilled; maintain data gradually in normal shop operations.
- The recent catalogue commit preserved 177 records and updated P167. Avoid recreating the catalogue.
- Prior admin regression audit reported passing tests; public full regression run [52952401855](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises/actions/runs/52952401855) passed. Page presence and mocked tests do not certify live service readiness.
- Owner previously confirmed FCM and OneSignal delivery/enrollment, verification, withdrawal and campaign activation. This is historical evidence; no live sends or customer enrollment should be triggered merely to establish current status.
- No independent live credential/scope configuration inventory, formal security penetration test, heavy-load test, or first genuine post-cleanup sale verification exists in this handoff.
- Existing business data, private Apps Script deployments and production flags are authoritative operational state. Do not reset them. Verify real transactions through normal use, fix reported defects and maintain backups. Avoid additional feature expansion until business feedback justifies it.

**Companion guide:** [Public storefront README](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises#readme). Both repositories must be understood as one coordinated system, with distinct public and authenticated responsibilities.
