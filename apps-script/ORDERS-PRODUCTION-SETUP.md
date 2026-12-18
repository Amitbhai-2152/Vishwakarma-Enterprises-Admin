# Phase 7E — production Orders bridge (owner setup)
**Do not merge the draft yet. Do not replace the existing estimate-registration or TEST Apps Script.** The following is a new, separately bound production bridge. It only reads Estimate Register and appends to Order Activity. It never changes the original estimate, product catalog, or sequence. No fictional order is created by these setup procedures.

## Step 1 — set up the production bridge
1. Open the existing private **production** spreadsheet that receives actual website estimates. Confirm its title is exactly `Vishwakarma Enterprises – Estimate Register` (no TEST). Confirm sharing is Restricted. Make a private backup first. The original Estimate Register requires its existing 21 columns (19 visible plus two hidden retry hashes). Do not rename the sheet, alter headers, or reset numbering if they differ. Stop and tell the owner.
2. At https://script.google.com/home choose New project. Name it **Vishwakarma Orders – PRODUCTION**. Copy *all* of [OrdersProduction.gs](OrdersProduction.gs) into its Code.gs and save. Do not paste into the TEST project.
3. Project Settings → Script Properties: add `ORDERS_PROD_SHEET_ID` (production spreadsheet ID from between /d/ and /edit), and `ORDERS_PROD_API_KEY` (a new, independent random 64-character lowercase hex secret).
   Generate privately in Windows PowerShell, not in chat:
   ```powershell
   $b=New-Object byte[] 32; $rng=[System.Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($b); $rng.Dispose(); -join ($b | ForEach-Object { $_.ToString("x2") })
   ```
   Keep this key only in Script Properties and Netlify's Production Functions secret. Never share the key or spreadsheet ID in chat or GitHub.
4. Select **setupOrders** → Run. Expect `PASS: PRODUCTION Order Activity ready. Existing Estimate Register unchanged.` The new Order Activity tab has 9 headings. Reruns preserve existing rows; setup binds the exact spreadsheet ID. If configuration/schema fails, stop. Do not delete anything.
5. Deploy → New deployment → Web app, Execute as Me, Who has access Anyone. The URL is public, but every data call requires a mode-bound HMAC signed by the server. Do not make the spreadsheet public. Opening the /exec URL should show `{"ok":true,"service":"orders-bridge","version":1,"mode":"PRODUCTION"}`.
6. Add the Script Property `ORDERS_PROD_BRIDGE_URL` with the new /exec URL, then run **verifyOrdersBridge**. Expect `PASS: Signed read-only bridge request confirmed. No customer rows or values logged; no status changes made.` This verifies the deployment and key without creating/changing a real order. Send the URL and success message only.

## Step 2 — configure Netlify
At the existing admin site's Project configuration → Environment variables, create:
- `ORDERS_PROD_REGISTER_URL`: the new production Orders /exec URL (not the existing estimate register, tracking, or TEST URL).
- `ORDERS_PROD_API_KEY`: the same independent random secret from the new production Orders script.
Scope both to **Functions** and **Production only**. Deploy Previews must keep only the existing `ORDERS_TEST_API_KEY` and its TEST bridge. No production key/URL in previews. Do not set the same key in both contexts or in client-side code. The legacy `ORDERS_REGISTER_URL` and `ORDERS_API_KEY` are not used by Phase 7E production; do not copy them into the new values.
Do not deploy/merge the draft until the owner has approved the review. The live admin Orders page will fail closed when production credentials are absent.

## Verification after owner-approved merge
Open the canonical admin Orders page with the password, read an existing genuine estimate (or empty register), confirm Production mode and correct reference. Do not confirm/cancel/complete genuine orders during testing. Never send fake orders to production. If wrong schema, mode, host or key appears, disable the new production credentials and diagnose; the existing checkout remains unchanged.

The Phase 7D live delivery and pickup/cancellation TEST results remain the evidence for status writes. Production mode uses a separately bound script and mode-prefixed HMAC envelope which the existing TEST bridge rejects. The diagnostic above is read-only. The signed bridge and rate limits protect data access, but the anonymous Apps Script deployment itself remains subject to Google's quotas.
