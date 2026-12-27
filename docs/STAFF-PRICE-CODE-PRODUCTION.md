# Phase 24C.1 — production admin code generator only

The existing GitHub OAuth callback is associated with the live admin host, not the temporary previews or dedicated TEST branch. This isolated production change from current main does not modify OAuth, authentication, the protected Product Editor, ordinary coupons, checkout, orders, Apps Script, or the TEST branches.

The read-only generator requires the existing admin password session plus authorized GitHub owner session, the exact production admin host and runtime production context, and an explicitly enabled, dedicated production seed. It refuses all preview/branch contexts and fails closed when TEST generator settings are present. The code uses a production-specific HMAC domain, eight readable base32 symbols and a ten-minute server-time interval. No custom password or public verification endpoint. The generated code does **not** unlock price editing or authorize any order yet.

## Setup after owner approval

1. Review the production PR from main (do not merge TEST PR #24 or the TEST branch into main). Public customer draft PR #56 remains unchanged and must not be merged to activate billing.
2. In the existing Netlify site, add **Functions runtime, Production only**:
   - `STAFF_PRICE_CODE_PROD_ENABLED` = `true`.
   - `STAFF_PRICE_PROD_CODE_KEY` = a fresh, private, random 64-character lowercase hexadecimal seed. Generate a new seed; do not reuse the TEST seed. Keep the old TEST variables scoped only to Deploy Previews.
3. Generate the seed on Windows PowerShell, then paste directly into the private Netlify field. Do not share the output in chat, GitHub, or the browser:
   ```powershell
   $b = New-Object byte[] 32
   $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
   $rng.GetBytes($b)
   $rng.Dispose()
   [BitConverter]::ToString($b).Replace('-', '').ToLowerInvariant()
   ```
4. Merge only the reviewed production PR. Wait for production deployment, then open [Shop Price Code](https://leafy-panda-558fad.netlify.app/staff-price-code.html). Sign into existing admin and authorized GitHub account if needed. Verify code, copy, countdown, and rollover. The preview must not reveal a production code.
5. Future billing integration requires separate reviewed signed TEST registration and authenticated handoff with scoped grants, rate limiting and revocation. Do not enter the actual production code into public demo or TEST checkout.

Rollback: remove or disable STAFF_PRICE_CODE_PROD_ENABLED and redeploy, or revert the isolated PR. Rotate seed if compromised. Existing orders and settings remain unchanged. No recurring scheduler, new paid service, data migration or external configuration performed by this change.
