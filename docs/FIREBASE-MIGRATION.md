# Phase 35E — safe Firebase Cloud Messaging migration (no cutover yet)

The existing OneSignal order-status outbox and consent-based campaigns remain unchanged. The new pilot is disabled in the Admin/Netlify review; no credentials, network call, or service worker is allowed there. No customer records are collected. A separate Firebase project on the Spark plan and classic Firebase Hosting is the test environment. Do not use App Hosting, Cloud Functions, Firestore, Firebase Auth, Analytics, billing, customer identifiers or production project credentials for this pilot.

## Pilot provisioned — 2026-12-30
- Dedicated project **Vishwakarma Push Pilot**, ID `ve-push-pilot-2152`. Spark (no-cost) plan verified in Firebase Console; HTTP v1 Cloud Messaging enabled. Dedicated web app registered; Web Push key pair generated in Firebase. Private key remains with Firebase.
- Hosting deployment to https://ve-push-pilot-2152.web.app/ succeeded and browser review confirms the explicit registration button is enabled only there. Admin repository committed pilot config stays null; the configured files were deployed from a separate standalone copy. No service account JSON, billing, databases, Analytics, customer data, or real messages were configured by this work.
- Physical owner-device registration, foreground/background delivery, unsubscribe and retry/consent checks remain pending. Keep OneSignal active. Firebase CLI authentication was used for the pilot project and is not a production notification API credential. The owner can revoke Firebase CLI access in Google Account security settings if no longer needed.

## 1. Provision the isolated project (owner account) — completed for the pilot
- In Firebase Console create a dedicated project named `Vishwakarma Enterprises Push Pilot`; choose a unique project ID (e.g. a VE-specific pilot ID). Keep Spark/no billing, disable optional Analytics and Gemini if not needed. Record the actual project ID privately.
- Add a Web app named `VE Push Pilot`. Use its public web configuration (apiKey, projectId, messagingSenderId, appId). These are client config, not a service account JSON or credential for sending. No service-account key is needed for this pilot.
- Project settings > Cloud Messaging: generate a Web Push certificate (VAPID key pair) if not already present. Only copy the public key. Keep the private key in the provider; never paste a service-account JSON, private key, or registration token into chat/GitHub.
- Verify FCM Registration API is enabled for this project. Configure only the required Google API restrictions if appropriate and test the real origin. Do not create a database.

## 2. Deploy independently
- Copy ONLY the six standalone pilot files from `firebase-pilot/` and its `firebase.json` to a separate empty directory (not the admin repo root). Set `globalThis.VE_FCM_PILOT` in the copied `pilot-config.js` to `{firebase:{apiKey:"...",projectId:"...",messagingSenderId:"...",appId:"..."},vapidKey:"PUBLIC_VAPID"}`. Leave committed config null.
- Use the official Firebase CLI or connected Firebase plugin under the owner's Google account, verifying the project ID before deploying classic Hosting. Run `firebase deploy --only hosting --project ACTUAL_PILOT_PROJECT_ID` from that isolated directory. Never deploy the admin repository or public customer website to this project.
- Open only `https://ACTUAL_PILOT_PROJECT_ID.web.app/`. All other origins fail closed. The client SDK is pinned to 13.5.1 from the official CDN. No SDK or worker loads from admin/preview. The dedicated pilot origin has no admin cookies, customer API access or production privileges. Hosting sends no-cache, no-index and restrictive CSP. Public pilot URL is not a private authentication boundary; it is deliberately a disposable test project with no sending credentials or business data, not a marketing app.

## 3. Owner physical device test
- Open the isolated HTTPS pilot on your own Android Chrome device. Click Register test device, then allow browser notifications if desired.
- Copy the generated registration token directly into your Firebase Console test-message dialog (not chat). Create a harmless notification such as "VE test — Firebase pilot" and choose Send test message to that token only; never publish to all users or a topic.
- Verify foreground receipt indicator on the open page; then send a second explicitly approved test to the same token with page in background and verify OS notification. Check notification click, browser denied permission, revoke token, re-register, offline/recovery. Actual background behaviour depends on device/browser. Use Remove test registration when done; if removal fails, clear pilot site data/permissions and check the provider before reuse.

## 4. Later phases (not implemented/activated)
- Design secure production registration linked only to authenticated/verifiably owned customer device and explicit marketing opt-in. Order permission must not imply marketing consent. Maintain token timestamps, remove expired/unregistered tokens, revoke on opt-out, never log raw token or expose a customer identifier in notification text.
- Use server-side FCM HTTP v1, OAuth short-lived credentials from the least privilege send identity. Prefer workload identity federation where supported; otherwise dedicated restricted service account key held in a production-only secret store, not a browser, Apps Script source or repository. Never use a Firebase Admin key with broad permissions when a restricted sender identity suffices. No API service key is necessary until this phase.
- Implement durable outbox, per-recipient deduplication, retries with timeout handling (FCM acceptance is not delivery; no equivalent provider idempotency guarantee), campaign approval, consent re-check, opt-out and reporting. Retain OneSignal order status delivery until TEST end-to-end recipient isolation, retry safety, and owner device checks pass.
- Provide separate production app/project, config review and staged provider switch with rollback to OneSignal. No existing OneSignal subscription is assumed transferable; prompt registration on the actual customer origin only after a separate reviewed release. Avoid duplicate dispatch and never broadcast order/payment content.

References: https://firebase.google.com/docs/web/setup ; https://firebase.google.com/docs/cloud-messaging/web/get-started ; https://firebase.google.com/docs/cloud-messaging/web/receive-messages ; https://firebase.google.com/docs/cloud-messaging/send/v1-api ; https://firebase.google.com/docs/cloud-messaging/manage-tokens ; https://firebase.google.com/docs/web/alt-setup .

## Rollback
No production mutation in this phase. Revert the pilot review commit to remove the admin preview. Unregister the isolated device, remove its browser site permission, and disable/delete the pilot Hosting deployment only after owner approval. Do not remove or rotate the current OneSignal credentials or existing order dispatch.
