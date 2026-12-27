# Phase 24C — automatic shop price code (TEST only)

This is a separate admin dashboard card, not the product editor, account password, ordinary coupon editor, or production billing. It displays an eight-character server-generated code with the STAFF- prefix. A new code is derived automatically every ten-minute server-time window. The previous time window is not accepted by the verifier. No manual/custom code is supported. The code is shown only after existing admin password authentication and authorized GitHub owner session validation. Copy is user-initiated; no code is persisted in browser storage, GitHub, URL, logs, or spreadsheet.

## Owner review and setup (do not enable production)

- Review the admin PR against `ve-test-workspace`. Do not merge that branch into main. The public counterpart remains [PR #56](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises/pull/56).
- For the isolated Netlify Deploy Preview, configure **Functions runtime, Deploy Previews only**: `STAFF_PRICE_CODE_TEST_ENABLED=true`, `STAFF_PRICE_TEST_PREVIEW_ORIGIN` equal to the exact approved deployment origin (no path or trailing slash), and `STAFF_PRICE_TEST_CODE_KEY` equal to an independently generated, private 64-character lowercase hexadecimal secret. Do not set these for Production. Do not put production register keys into a TEST deployment. The handler fails closed if those credentials are present. If using the existing named TEST branch after review, place the switch and seed in that branch's separately scoped context; its existing `VE_TEST_WORKSPACE_ENABLED=true` and host/context gates are required and the preview-origin variable is not needed.
- Generate the seed only once, on your own Windows PowerShell terminal: 
  ```powershell
  $b = New-Object byte[] 32
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($b)
  $rng.Dispose()
  [BitConverter]::ToString($b).Replace('-', '').ToLowerInvariant()
  ```
  Paste the result into the Netlify private variable directly; do not share it in chat or GitHub. This is a random server seed, not the shop code; the short code itself is automatic. No new paid service or scheduled job is required by this implementation.
- Redeploy the TEST preview. Sign into the existing admin account on that exact host and connect the authorized GitHub owner via the existing setup page. If OAuth does not allow the preview callback, do not weaken authentication; use the approved TEST workspace or arrange the exact callback separately. Open Dashboard → Shop Price Code. Test countdown, copy, and a full ten-minute rollover. The code page hides and disables expired codes and clears on leaving the tab; it reloads the current code on return.
- This read-only generator has no public validation or billing action. The new rotating code does not yet unlock actual custom price orders. The next integration must use `verifyStaffCode` inside the authenticated bridge, with per-IP/session rate limiting, scoped revocable grant and signed order verification in the public repository's TEST-only Apps Script foundation. Never use a short code as sole authorization.

Verification: server regression uses fixture keys and real existing admin/GitHub cookie validators; tests context, origin, expiry, rotation, key independence, code shape, owner-only response, no manual overrides, and no browser persistence. Hosted owner checkout pending.

Rollback: remove TEST enable variable and redeploy (invalidates access); replace seed to invalidate derived codes; close draft PR or revert its TEST commit. No production code, product editor, catalogue, spreadsheets, Apps Script deployments or orders changed.
