# Single-window staff checkout — review only

This draft adds an isolated, fictional admin checkout for the same-window authorization design. The public storefront and all production endpoints, settings, records, existing popup and Apps Script files are unchanged. Do not merge this preview as a production feature.

## Try the preview
Open <Netlify deploy preview>/staff-checkout-review/index.html. Enter fictional code STAFF-23456789 in the offer-code field. Edit sample prices, proceed through pickup/delivery, and record a fictional payment. The sample bill is not a real receipt. Do not enter real customer data. The preview uses the existing storefront checkout renderer and price/payment models with mock transport and isolated session storage. No public service worker is loaded; the page's CSP prevents network connections and form submissions. Live register, catalogue and tracking transports have been removed from the preview.

## Source and security
The review renderer and model snapshots are derived from the public repository current main 5a46bb20de56385e09d7a435da5c90a81e775230; compare pinned file hashes before refreshing them. The new staff-checkout-inline.mjs adapter keeps an expiring grant and payment ticket in a private module closure, exposes only the existing checkout response shape, checks request/reference acknowledgements, rejects concurrent operations and never auto-retries. The production factory is not used by this review and is restricted to the exact production admin origin and planned /staff-checkout.html path. It invokes the unchanged Netlify POST route with same-origin credentials; the existing server checks remain authoritative. No new key, cookie policy, CORS, database or public API.

## Remaining gate before live release
1. Verify the review on actual installed app/mobile/desktop: unlock, price edits, fully paid walk-in, partial and unpaid with customer details, delivery, print/PDF and lock.
2. Choose a maintainable shared source/build for the real admin checkout and product picker. Use admin-origin same-session authorization, never expose grants or admin cookies to the public origin. Preserve customer promo code separately; cart transfer, if added, must contain only validated non-sensitive product/quantity identifiers and never staff secrets. Test standalone navigation.
3. Implement a server-validated production-only opt-in before wiring the live page. Keep the old path until tests prove the new one. Reuse the existing signature, session, registration, payment and ledger checks without broadening security controls. No fake production records.
4. Run existing public and admin regression suites and an isolated end-to-end test; verify exact retry, expiry and logout, stale prices, cancelled or changed order, duplicate sale protection, loss of response, and billing. Rollback must preserve all records.

## Verification
`node tests/staff-checkout-inline.mjs` passes mocked auth, grant/ticket isolation, valid response shapes, expiry, lock/late response, busy guard, manual retry and preview-origin rejection. Local syntax checks passed. A local headless Chrome run could not start its debug session in this environment; actual browser flow and export are not yet confirmed. This PR must remain draft until the owner confirms preview behavior.


## Production integration (staged, default OFF)
The owner approved the fictional same-window checkout. A separate `/staff-checkout.html` entry is linked from Shop Price Code. `/api/admin-staff-inline` checks the exact production host/context, explicit `STAFF_INLINE_CHECKOUT_ENABLED=true`, the existing staff and bridge switches, admin session and authorized GitHub owner. It accepts only read-only fixed catalogue/settings snapshot plus the existing unlock, submit and completeSale operations, delegated to the unchanged production signer/ledger. No customer details, grants or tickets persist in browser storage. The new cart uses an isolated namespace; public checkout is unchanged. The review remains fictional and must never use the live route.

Before enabling, verify Netlify deploy preview and all CI checks. Merge only after review; the published page stays disabled with no production value configured. On production only, explicitly enable `STAFF_INLINE_CHECKOUT_ENABLED=true` and redeploy after checking the previous staff/payment switches remain configured. First open the new page and verify product selection, valid staff code, and invalid/expired access without making a sale. Use the first genuine shop sale to validate receipt, payment and register; do not create fake production orders. If anything fails, set the new flag false and redeploy; the original public checkout and existing register remain available. Cross-origin public cart handoff is not implemented by this change.

Local tests: `node tests/staff-checkout-live-gate.mjs`, `node tests/staff-checkout-live-render.mjs`, `node tests/staff-checkout-inline.mjs`, `node tests/staff-checkout-review-render.mjs`. Real production receipt creation has not been exercised.
