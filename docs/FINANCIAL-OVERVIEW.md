# Phase 26B.3C — Business financial overview

The new private Financial Overview page combines completed sales, historical product cost coverage, product profit and recorded payment summaries. No customer contact details are returned. Preview is fictional, with no live requests. Expense Manager stays inactive: **This website is disabled for now.** Do not set `EXPENSES_PROD_ENABLED=true` or create an expense spreadsheet yet.

## After the owner merges and reviews the Netlify deployment

1. In Google Apps Script open the **existing Financial Snapshots/Financial Manager project** (the one with `financeAutoCaptureTick`). Do not edit the Orders, Tracking, Payments, or Purchase Costs scripts. Keep a private copy of the two existing finance script files before replacing them; preserve all existing sheet records, script properties, deployment and trigger.
2. Temporarily set the existing Financial Manager script property `FINANCE_AUTO_ENABLED=false` while editing, to avoid a trigger running during the update. Replace Code.gs with [FinancialSnapshots.gs](../apps-script/FinancialSnapshots.gs), and replace the existing FinancialCostSources.gs with [FinancialCostSources.gs](../apps-script/FinancialCostSources.gs). Save both.
3. In the same Financial Manager project's Script Properties, add `FINANCE_SOURCE_PAYMENTS_ID` = the private spreadsheet ID of **Vishwakarma Enterprises – Private Payments** (the existing payment register, not the Apps Script deployment ID). Use the part between `/d/` and `/edit` in its Google Sheets URL. Never share the value. Run `setupFinancePaymentSource` once and approve spreadsheet access if requested. Expect: `PASS: read-only Payments source bound. No payment rows changed.` If the binding fails, keep it unconfigured and investigate; do not change the source headers or create fictional transactions.
4. Deploy > Manage deployments > edit the existing Financial Manager web app deployment > Version: New version > Deploy. Keep the same deployment URL. Do not create a separate deployment, change access, or replace any keys. No new Netlify variables are necessary. Restore `FINANCE_AUTO_ENABLED=true` (if it was previously true) and verify exactly one existing finance auto-capture trigger; do not install another.
5. Open the Admin dashboard > Financial Overview. Sign in and connect the authorized GitHub owner if requested. Verify: completed sales match Sales Reports for the same dates; coverage matches the existing Order Profit page; unknown costs are not zero; recorded payments and all-time outstanding match the ledger; date filters and CSV work; expenses display the disabled message. Do not place any fictional production orders.

## Meaning and limitations

- Sales use completed-order dates (IST). Sales include confirmed delivery; product profit excludes delivery revenue and costs. The buying-cost/profit figures cover only completed orders with all costs present and consistent historical snapshot identity/date/amounts. Coverage and estimated/verified counts are explicit. The page never reports an all-orders profit total when coverage is incomplete.
- Payments are based on recorded receipt/refund/correction events in the selected date range. All-time recorded collections, outstanding confirmed balances (including completed unpaid orders) and refunds due are separate. They are not bank balances, cash flow or net profit. Incomplete payment recording means actual cash received may differ.
- Unbound/corrupt payments are unavailable, not zero. If the finance bridge cannot be read or disagrees with the sales aggregate, sales remain available and finance totals are unavailable.
- Net profit is deliberately unavailable because operating expenses and other costs are not recorded. There are no new paid services. Existing Apps Script/Netlify quotas and source row limits apply.

## Rollback

Revert the reviewed admin PR; restore the private backup of the two Financial Manager script files and create a new version on the existing deployment if needed. Leave all private ledger rows and trigger configuration intact. Remove the newly introduced payment source properties only if desired. Never delete any payment, cost or order history. Do not activate Expenses.
