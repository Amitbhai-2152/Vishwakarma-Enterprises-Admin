# Draft handoff release

Deploy only to the existing ve-fcm-customer-admin Worker. Replace the current worker-onesignal-release.mjs with worker-draft-handoff-release.mjs. Retain all existing Cloudflare settings, secrets and bindings. No new database, API key, shared secret, or production send switch changes. The previous release is rollback.

Drafts contain only title, body, provider and selected audience, never recipient identifiers, credentials or approval. They travel in a browser fragment (not a request URL) and are removed immediately. A tab-local ten-minute draft survives GitHub sign-in and is consumed once. All drafts are untrusted; server-side audience review and explicit approval remain mandatory. Never include private customer data. No auto-send.

Tests: node notification-draft-handoff.test.mjs; existing OneSignal and Firebase campaign regressions against the new release.
