# Phase 30A — System health
Admin-only, on-demand diagnostic at `/system-health.html` or `/system-health`. Open it from the admin home. Production scans require the existing admin password session and unexpired authorized GitHub owner session. No new environment variables, Apps Script changes or paid integrations. The existing Environment & System Health page retains its TEST/PRODUCTION checks for GitHub, catalogue, offers, restrictions and settings. The new dashboard links to it rather than replacing it. Standard preview shows labelled fictional results and makes no health requests.

## Check coverage
- Customer website: fixed Cloudflare production homepage GET, allowing only the intentional same-origin `/` to `/index.html` redirect (one hop), HTML response only; no checkout or write test.
- Orders and complaints: authenticated first-page list through existing production handlers.
- Payments: existing first-page order list and signed payment summaries.
- Finance: current IST day's report; partial finance/payment or enabled expenses failure is flagged. Disabled optional expenses are stated.
- Stock automation: reads most recent automation report; paused, unbound, missing, error, pending/review and over-one-hour-old or future report are distinguished. The existing trigger is expected every 15 minutes; one hour is a conservative freshness threshold, not proof the trigger is installed or the stock ledger is correct.
- Shop billing: existing production switches, key formats and separation only. No code issuance, unlock or sale test. “Config checked” is the expected successful configuration-only result, not an error or proof of a working checkout.
- Notifications, delivery/checkout and backups are manual follow-ups, not pretend green checks.

The endpoint permits only a fixed check identifier, exact production origin/deploy context, same-origin POST and the existing owner session. It calls existing verified read handlers in-process with fixed actions; private upstream responses are discarded after classification. Only a fixed status/reason, check ID and time are returned. The homepage GET carries no administrator cookies. The page runs at most two checks concurrently, only when requested; no persistence, schedule, continuous polling or notification. The route is rate limited; existing provider quotas apply. A typical all-check run uses a small bounded set of bridge reads; don't repeatedly run it. A slow upstream may take up to the existing function timeout; unavailable isn't proof of an outage.

## Review and production acceptance
1. Open the PR preview and confirm sample labels, individual Check button, Run health check, responsive layout, paused/attention/configuration statuses. No live work should happen.
2. After owner merge and successful Netlify deployment, sign into the existing admin and connect GitHub. Open System Health from the admin home.
3. Check each service or run all; verify results against the corresponding admin manager. An intentionally disabled service should show paused, not a failure. A stale inventory scan may legitimately need action.
4. Confirm no new orders, payments, complaints or inventory events were created; no code generated or notification sent.
5. Verify signed-out and cross-origin requests are denied; preview API is denied.
6. Test physical mobile layout. A failing check should offer its existing manager and a concise reason, never raw record details or credentials.

Automated checks: `node tests/business-health.mjs` and `node tests/system-health-preview.mjs`. These use mocked upstreams; genuine production availability remains for owner verification.

## Rollback
Revert the Phase 30A PR and redeploy Netlify. No schema, new secret, external trigger or data migration exists to undo. Existing manager pages and public website are unchanged.
