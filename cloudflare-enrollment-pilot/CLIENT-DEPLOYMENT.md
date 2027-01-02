# Owner-only test page deployment (separate review; no customer launch)

The test page uses the dedicated second Firebase Web App and the isolated Cloudflare enrollment Worker. This is an engineering pilot, not the real customer consent page. It has no Firebase sending code. The access key is entered by the owner in a password input, stored only in page memory, and sent in the Authorization header only to the fixed HTTPS Worker. It is cleared on reload. Raw FCM tokens are neither displayed nor stored by this client; the Firebase SDK may maintain its own internal cache. Do not share the pilot access key or any token in chat.

## Setup and deploy while disabled

1. Locate the original **standalone** Firebase Hosting folder previously deployed to project `ve-push-pilot-2152`. It contains `firebase.json`, `index.html`, `pilot-config.js`, `pilot.mjs`, `pilot.css` and `firebase-messaging-sw.js`. Back up the complete folder locally. Confirm the root configuration matches the existing pilot; do not use the admin/public repo root or deploy an empty folder.
2. Copy only the six source files under `cloudflare-enrollment-pilot/client/`, preserving the `push/` subdirectory, into an `enrollment/` directory inside a COPY of the standalone hosting folder. Keep all existing root website files byte-identical. No secrets, test files, Git metadata, archives, service-account JSON, or Worker code may be copied to Hosting.
3. In the copied `enrollment/enrollment-config.js` replace only the first assignment `globalThis.VE_FCM_ENROLLMENT=null;` with the object in the example below, using public web config of **VE Customer Enrollment Pilot**, NOT original owner Web App. Use Firebase Console Project Settings > General > Your apps and Cloud Messaging > Web Push certificates public key. Never copy the private VAPID key or sender JSON. Original source in Git remains null.

```js
globalThis.VE_FCM_ENROLLMENT={
 enabled:true,
 firebase:{
  apiKey:"PUBLIC_WEB_API_KEY",
  projectId:"ve-push-pilot-2152",
  messagingSenderId:"91701592045",
  appId:"SECOND_WEB_APP_ID"
 },
 vapidKey:"PUBLIC_WEB_PUSH_KEY"
};
```

4. Compare the original local firebase.json against the previous root pilot's firebase.json in the admin repository. If the same baseline, replace only the copied folder's firebase.json with `firebase-headers.example.json` (rename it). If different, stop for review; preserve original root headers and routes. The new config separates root CSP from enrollment CSP so the root pilot's permitted connect destinations don't change. No other files should exist in the copied public root beyond the six original files plus the enrollment directory. No `firebase init`.
5. From the copied standalone folder only, use authenticated Firebase CLI: `firebase deploy --only hosting --project ve-push-pilot-2152`. Confirm project and Hosting target; stop if in doubt. This updates the isolated test Hosting site only, never the business site. Verify existing root pilot still loads and the new `https://ve-push-pilot-2152.web.app/enrollment/` shows "Enter the owner pilot access key." Verify CSP/404/assets and no prompts, no registration or DB changes on page load. If any issue, restore original copy and redeploy Hosting to this pilot only.
6. While all flags remain off, unlock with the owner pilot access key: expect "Pilot API disabled", no permission prompt and no database writes. If this instead reports a generic network error, inspect only HTTP status/CORS/CSP without exposing the Authorization header or body (disabled backend intentionally does not emit CORS). Do not activate until page and scope have been reviewed.
7. Separate explicit approval required for real owner enrollment test: set `FCM_ENROLLMENT_ACCEPT_NEW=false` and maintenance false before enabling pilot API. Without a key, attempt should fail. With correct owner key, status may succeed and consume anonymous rate counters but no enrollment record; Allow remains disabled. Only when explicitly approved enable new pilot registration while keeping verification/sending absent. Use one owner device, click Not now (no record), deny permission if prompted (no record), allow explicitly, expect pending and eligible=false. Check counts only. Reload (must unlock again), verify no automatic renewal, withdraw, verify token fields NULL and state revoked. Offline withdrawal persists local off intent, retry on reconnect if unlocked or unlock after reload. Wait a minute between batches to avoid rate cap. Pause new registrations immediately after testing. No actual customers or messages.
8. Real device ownership challenge and production consent design remain separate. Revoked tombstones must not be purged while a stale request can be replayed with the same owner access key. Maintenance is off until approved and scheduled with new registrations paused. Never expose the Storage key or sender JSON to this page. Never enroll customers via the pilot page.

Local review: `node cloudflare-enrollment-pilot/client-test.mjs`, plus `node cloudflare-enrollment-pilot/test.mjs`. Client tests check API contract and static security constraints; do not establish browser/service worker or real Firebase behavior. Actual owner-only physical acceptance remains pending.
