# Phase 11A.1 — Website Control Center preview

This is a **standalone interactive prototype**, not a production feature. Do not merge until settings enforcement and authorization are complete. It uses the project's existing self-hosted GSAP 3.13.0; all controls function without GSAP. It touches no product, price, offer, order, complaint or customer records and makes no API requests. Preview state is stored in this browser only. No actual mobile numbers, personal data or secrets are accepted. The three restriction identifiers are fictional.

## Verify
- Cycle all MRP modes and check the sample 32 mm variant.
- Pause ordering; then resume, with at least one fulfilment method enabled.
- Toggle public experience controls and enter a Hindi announcement.
- Try invalid quantities, minimum delivery amounts and empty enabled announcements.
- Restrict/remove a demo customer, apply a draft, reload, inspect history, restore a snapshot as a draft, discard.
- Use at mobile/desktop sizes, keyboard navigation, reduced motion. Run `node tests/control-center-test.mjs`.

## Next implementation gates
1. Define strict versioned settings schema, separate TEST/production data and admin authorization.
2. Enforce MRP mode in the authoritative cart/registration backend as well as every public catalogue view; preserve enquiries separately. No product editor changes.
3. Enforce time-limited restrictions on new orders server-side without exposing the list or restricting complaints/existing-order access. Phone number is not verified identity.
4. Implement ordering/fulfilment controls server-side and safe public feature configuration. Preserve existing offer visibility and customer access to tracking. Define effective min-order semantics for pending prices.
5. Add atomic revision-protected settings publishing, history, rollback, audit, server-enforced defaults and safe unavailable-state behavior. Use demo-only state until then.
6. Run integration, failure, authorization, concurrency and mobile/desktop tests; user approves merge.
