# Phase 11C — System Health Centre

Open Control Centre → Environment Manager in the approved TEST or PRODUCTION admin workspace. The existing environment navigation and customer/register destinations are preserved.

- **Check all services** runs eight read-only diagnostics. **Retry issues** repeats only failed checks. No automatic polling or network checks on page load. A 60-second cooldown begins at the start of a run and persists in that tab across reloads; the existing server-side rate limit also remains.
- GitHub checks authenticated repository metadata (not write permission). TEST uses its existing settings credential, production the existing GitHub session.
- Catalogue checks readability and basic array/record shape of the same published shared product source used by both environments. Offers validate the shared published rules with the existing offer validators. No product/MRP edits.
- Orders, complaints, restrictions and settings reuse the four existing authenticated read-only bridges. The health response contains only a fixed result code and active mode; upstream records, secrets and raw errors are not returned.
- Order tracking checks the actual selected customer tracking page, expected HTML markers and HTTP response. It does **not** verify a private tracking lookup, customer order submission, WhatsApp or publishing.
- Results are current-run only. Last-success timestamps and cooldown are tab-session metadata, not an uptime history or guarantee of current availability. No persistent customer information is stored; hidden for a different selected workspace. Times are shown in IST.
- Review previews do not send live checks. TEST and PRODUCTION remain isolated. No new environment variables, Apps Scripts, Sheets, services or dependencies.

## Testing and release

Automated local tests: `node tests/system-health.mjs`, `node tests/system-health-ui.mjs`, `node tests/environment-manager.mjs`, `node tests/customer-environment.mjs`. All passed during implementation. UI state is simulated without a browser; responsive physical rendering and real authenticated Netlify connections require owner/preview verification.

1. Open the dedicated TEST workspace, sign in, open Environment Manager and click Check all services once. Review eight results; tracking is page-only. If a check fails, read its guidance and use Retry issues after the cooldown. Do not change keys without understanding the fault.
2. Switch to PRODUCTION while still on TEST: checks must be disabled and no TEST timestamps displayed. Switch back. Existing customer and Google Drive links must still work.
3. Review the PR and preview on desktop/mobile; keep TEST branch separate. Owner merges only after approval and passing checks.
4. After production deploy, sign in and run the same read-only diagnostics. Never place fictional orders or complaints in production.

Rollback: revert the Phase 11C PR for the admin main branch, or revert just its dedicated TEST branch commit to restore the previous connection manager. No external schemas/configuration were changed. Do not revert unrelated catalogue changes or merge the dedicated TEST branch into main.
