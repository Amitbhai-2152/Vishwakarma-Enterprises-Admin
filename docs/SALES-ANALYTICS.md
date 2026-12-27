# Phase 25 — Business Analytics
## Review
Open the PR's Netlify preview at /sales.html. Any non-production origin is an explicitly labelled sample-only report, with no register API calls. Do not merge TEST branches. Verify layout, custom dates, 7/30/90-day buttons, grouping, CSV and empty states.
## Live setup (one Apps Script deployment)
1. Back up the existing production Orders bridge source and production register privately. Confirm the current Orders manager opens existing real records. Review and merge the admin PR; Netlify will deploy the new page. No public repository changes or new environment variables.
2. Open the **existing PRODUCTION Orders bridge Apps Script project**, not the Estimate Register/Tracking script or TEST project. It has the production properties `ORDERS_PROD_API_KEY`, `ORDERS_PROD_SHEET_ID`, `ORDERS_BOUND_PROD_SHEET_ID`. Do not disclose or change them. Verify its deployed URL matches Netlify's `ORDERS_PROD_REGISTER_URL`. **Do not replace the current source with the TEST Orders.gs or an older production copy.**
3. In that project, click + beside Files → Script; name the file `SalesAnalytics`. Paste the complete contents of [SalesAnalytics.gs](../apps-script/SalesAnalytics.gs).
4. In the existing production source file, add this one line immediately after the opening of the existing `function cleanAction(p){`:
   ```js
   if(p?.action==='analytics'&&typeof analyticsRange==='function'&&typeof analyticsReport==='function'&&analyticsRange(p))return p;
   ```
   Add this one line in the existing `processAction(p,tables)` immediately after the line that declares `register,activity,orders,history` and before `if(p.action==='list')`:
   ```js
   if(p.action==='analytics')return analyticsReport(p,register,orders,history);
   ```
   See [OrdersProduction.gs](../apps-script/OrdersProduction.gs) for context. Preserve all owner changes, especially existing staff audit fields. If functions differ, stop and request a reviewed patch; don't overwrite or run setup.
5. Save. Deploy → Manage deployments → Edit the existing web app → New version → Deploy with the same access/execute-as settings and same /exec URL. Do not create a new deployment or run setup. Recheck standard Orders list/detail. Open [Business Analytics](https://leafy-panda-558fad.netlify.app/sales.html) and verify numbers against actual completed records. No fictional production orders.
## What is measured
Dates are inclusive IST and at most 366 days. Completed order value and orders use the final COMPLETED activity event date and confirmed amounts, excluding cancelled/pending requests. Request counts and pipeline use the order's registration date and current status (not historical status at period end). Prior comparison uses an equally long preceding period. Checkout mode is inferred from persisted staff audit markers; standard is not guaranteed to be online; mixed or invalid audit is unclassified. Product ranking counts each product ID/brand once per completed order, not mixed physical quantities. Discounts are original estimate discounts, not realized cash discounts. Profit, payments, stock and accounts receivable are not calculated. Reports include no buyer identities, order references, contact details, addresses or internal notes. Existing register capacity limits still apply. CSV is aggregate-only and protects formula-leading text.
## Recovery
The report fails closed if the old script lacks the new action or authentication fails. Existing orders still use unchanged list/detail/update actions. To roll back, revert the admin PR and restore the previous version of the same Orders deployment if necessary (or remove the two analytics hooks and helper file together, then redeploy). No row, sequence, property, schema or external service changes required. Never erase sales records as part of rollback.
