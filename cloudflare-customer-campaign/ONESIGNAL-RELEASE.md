# Protected OneSignal admin console

Deploy only to the existing `ve-fcm-customer-admin` Worker. The previous `worker-batched-release.mjs` is the rollback version. This is an additive single-file release; do not deploy to the public enrollment Worker. No database migration or binding change.

Retain existing Firebase settings, service binding, D1, GitHub OAuth and session key. Keep legacy Netlify OneSignal sending disabled; do not add its missing REST key. Use a distinct app-scoped OneSignal API credential as Cloudflare secret `ONESIGNAL_ADMIN_REST_KEY` (never copy to code or share in chat). Do not rotate the order sender's credential.

Initially leave `ONESIGNAL_ADMIN_OWNER_TEST_ENABLED` and `ONESIGNAL_ADMIN_PROMOTIONS_ENABLED` absent or false. Sign in on /onesignal (OAuth returns to /; use the OneSignal link), confirm provider status and that sends are disabled. Owner may configure their own verified OneSignal subscription ID as secret `ONESIGNAL_ADMIN_OWNER_SUBSCRIPTION_ID` and temporarily set owner test enabled to true. Verify receipt before enabling promotions; do not send to customers during testing. Disable test switch after test. To enable promotional sends, explicitly set promotions enabled true only after approval. For rollback, turn both switches off, then restore the previous known-good Worker version if needed. Do not delete keys or change OneSignal order settings.

Marketing count is provider-reported and checked again before sending, not a frozen audience snapshot. The final tag filter is fixed. The provider deduplicates replay of the same approval ID; a newly prepared approval is a new send. Never retry an uncertain outcome automatically. Send via only one provider per promotion to avoid duplicate delivery. No customer or test message is sent by the offline tests.

Tests: `node cloudflare-customer-campaign/test-onesignal.mjs` and the existing batched test against the new release (replace only its import in a temporary test copy). 
