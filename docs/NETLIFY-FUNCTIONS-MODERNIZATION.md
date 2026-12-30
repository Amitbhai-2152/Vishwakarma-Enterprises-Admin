# Netlify Functions modernization — Firebase pilot deployment recovery

Baseline: `937b45c35e52526aa6eb875eb3de83fda55e9387`. The upload error was AWS Lambda's combined 4 KB environment variable limit. Audit of all 30 top-level function entry points found 29 already modern ESM default-export handlers, and one Lambda compatibility handler: `translate.js`. No other functions, routes, frontend files, business data, TEST configuration, OneSignal configuration or secrets are changed.

The translation entry point is renamed to `translate.mjs` and receives a web Request and returns a web Response. The existing default route `/.netlify/functions/translate`, query fields, status codes, CORS and cache headers, provider order, timeout, translation logic and JSON response format remain the same. OPTIONS uses a bodyless 204 Response. No dependencies added.

## Review and activation

1. Keep the owner send flag false and the Firebase JSON removed. Review the diff, run the existing GitHub regression and new offline translation/entry-point test, and confirm that the Netlify deploy preview builds.
2. Test the translation route on preview with OPTIONS, an empty request (400), and a safe non-customer test word (200, provided the external translation service is available). Verify owner-only auth denial with no session on a private endpoint; never attempt a real write from the preview. Confirm catalogue, orders, payments, inventory, customer management and OneSignal behavior remain unchanged.
3. Owner may merge only after checks pass. Verify production deployment and read-only authenticated smoke tests, including existing product catalogue and admin navigation, with the pilot still disabled.
4. Restore the pilot service account JSON in Functions-only Production scope; keep the pilot OFF and redeploy. Verify the previously failing upload succeeds; if not, remove the JSON and investigate deployment logs. Do not post or log secrets. No plan upgrade authorized.
5. Only after successful deployment follow the existing FIREBASE-MIGRATION.md approval and owner-only test checklist. Keep the established OneSignal sender operating. Do not enable customer sending in this repair.

## Rollback
Disable the pilot and remove the JSON first if necessary; revert this isolated PR and redeploy, restoring the previous working configuration. No data migrations. A green preview without the production-only JSON does not prove the 4 KB failure is resolved; the gated production deploy in step 4 is required.

Reference: https://developers.netlify.com/guides/migrating-to-the-modern-netlify-functions/
