# Phase 35A — Customer intelligence & marketing planner
Scope: owner-only read-only directory, separate reviewed change based on PR #44. No paid service, new datastore, catalogue changes, public site changes, production messages, customer imports, new order writes or payment writes.

## Source and semantics
- Existing **production Orders bridge** and bound Estimate Register + Order Activity are the only source. A valid Indian mobile (10 digits, optional +91/91) groups requests. Shared phones can represent a household, not verified individual identity. Invalid or absent mobile stays a separate request; names are not used for deduplication.
- Latest registered name/last recorded address, first/last request, aliases, order history, counts of completed and cancelled requests, and completed confirmed order value are read-only. Completed order value is not verified payment, profit, or cash received. Address may be stale; verify with customer. Register does not include people who have never placed a registered order.
- Segments: repeat buyers (2+ completed), one request, inactive (90+ days since last request), no completed orders, unverified mobile. Search names, valid mobile or order reference; 25 groups per page. Directory masks mobile, profile reveals canonical contact only after server-side owner/admin authorization.
- Campaign draft tool uses segment counts but makes no assumptions about marketing consent; no contact export, bulk message, WhatsApp automation, promotional push, consent inference or notes database. OneSignal is separate. Future opt-in register and owner-approved sending require a separate review. Draft clipboard copies only the editable draft.
- Sample/review data is fictional; no API calls, real customer details, writes or sends. Private data is in memory only and cleared on pagehide. Server requires exact Production origin/context, valid admin and owner session, same origin, valid bounded input and signed nonce-bound private bridge. No arbitrary action/URL accepted. CSP/no-store applied to both URL forms. Rate limit 24 requests/minute.
- New directory uses one existing register read per page; no order-detail fan-out.

## Owner activation (not done in review)
1. Keep PR #44 separate; merge it only after acceptance. This PR is based on the exact PR #44 review commit and targets main for existing CI. It includes those unmerged changes until PR #44 is merged. Do not merge this PR first; verify the remaining diff after PR #44 lands.
2. Review the sample preview and tests. Before making changes to the **private production Orders standalone Apps Script project**, privately back up its exact currently deployed sources and deployment version. Do not alter the public checkout/tracking project, TEST branch, existing Script Properties, spreadsheet column headers, sequence, or deployment URL.
3. In the existing private Orders Production project, add the new `CustomerDirectory.gs` file and apply only the two additive dispatcher guards from `OrdersProduction.gs`. Retain other locally deployed companion scripts and any owner changes. Review diff, deploy a new version of the **existing** Orders bridge; verify existing signed read-only Orders list/analytics and customer service responses. Do not run setup or generate fictional orders in production.
4. Merge this customer PR after review; Netlify production keeps the customer endpoint disabled by default. In Netlify scope **Production only**, set `CUSTOMERS_PROD_ENABLED=true`, using existing production Orders binding and keys. Never copy secret values into GitHub. Verify owner/admin login, directory, search, grouping, profile history and all prior Orders/Payments tools read-only. No real marketing sends are authorized by activation.
5. If disabled, owner gate, source not configured, schema mismatch, or bridge upgrade is missing, the UI fails closed with a useful message, not a false empty directory.

## Rollback
Unset/disable `CUSTOMERS_PROD_ENABLED` and redeploy to immediately close the customer API. Revert this feature review commit. If needed, return the private Orders bridge deployment to the backed-up version; no schema changes or customer records to roll back.

## Verification
Local mocked CRM aggregation/gateway/preview and existing workspace/English-Hindi tests; hosted fictional acceptance and full CI to be checked on the review deployment. Real customer data and physical phone/tablet acceptance are not tested in preview. No production activation or sending performed.
