# Phase 11A.5 — Secure settings publishing

Only the admin draft is changed. Admin product editor, product publishing, order register and customer restriction bridge are untouched. Public settings are restricted to the exact schema in control-publish-model.mjs and the exact file data/catalogue-controls.json in Amitbhai-2152/Vishwakarma-Enterprises. Never put personal information in the public announcement.

## Deployment gates
- Static raw.githack preview remains browser-only with fictional settings and local preview history.
- Only https://deploy-preview-14--leafy-panda-558fad.netlify.app with Netlify runtime context.deploy.context=deploy-preview can write to phase11a2-catalogue-controls. Requires admin login and a short-lived fine-grained GitHub token (that public repository only, Contents read/write) in CONTROLS_TEST_TOKEN, Functions scope, Deploy Previews only. The token's permissions are repository-wide, not branch-only, so remove it after testing; server code hardcodes the test branch. Never expose it in frontend code, messages, or GitHub commits. Do not enable CONTROLS_PRODUCTION_ENABLED in previews.
- Canonical production admin origin and runtime context.deploy.context=production require CONTROLS_PRODUCTION_ENABLED=true plus the existing authorized GitHub session. Reconnect if the session is expired. Never set CONTROLS_TEST_TOKEN in production. Do not enable production until public safe defaults and signed register integration have been tested and approved.
- The server rejects other hosts, contexts, cross-origin requests, unconfirmed writes, invalid fields and conflicting file SHA. Only the 10 recent commits affecting the settings path can be reviewed; historical settings are validated before loading as a draft. Publishing a historical draft creates a new commit, not a revert of other files.
- GitHub commit confirmation does not guarantee the public deployment or caches have refreshed. Reload/check independently. Failed/uncertain requests require reloading before retrying.
- Before any public merge replace deliberate TEST settings with safe defaults (inquire, orders/delivery/pickup/offers/install/tracking true, announcement false, empty text, maxQuantity 9999, minDelivery 0). Do not merge until phase 11A.6.

## Verify
node tests/control-center-test.mjs
node tests/restrictions-api.mjs
node tests/controls-publish.mjs

Live integration is still pending: deploy approved TEST preview, log in, publish one harmless settings change, confirm exact test branch diff and no change to main, test public preview, review and publish previous version, confirm register behavior, remove credential before production activation.
