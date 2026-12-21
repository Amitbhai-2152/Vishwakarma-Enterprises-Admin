# Phase 11A.6 — Release preparation

After TEST publishing/rollback and restriction setup, the public configuration is reset to production-safe defaults. This is a draft branch, not an authorization to merge. No product data, prices, or customer registers are changed by this reset.

Release order after user approval:
1. Confirm public preview with safe defaults and compare against main. Merge public PR first, verify the new settings file is accessible on main and the existing public site still browses and orders normally.
2. In the existing bound PRODUCTION Estimate Register Apps Script, back up Code.gs, verify the exact spreadsheet and preserve all IDs/sequence properties. Install generated Code.gs, ensure CATALOGUE_CONTROLS_TEST is absent, configure RESTRICTIONS_MODE=PRODUCTION and a fresh independent secret, run setupRestrictions, and deploy a new version of the existing production web app. Do not reset any counters or create another project. Check existing estimate and order activity tabs.
3. On the admin site, production-only RESTRICTIONS_PROD_URL and RESTRICTIONS_PROD_KEY must match the production register. No TEST values in production. Merge admin PR after production bridge is ready. Enable CONTROLS_PRODUCTION_ENABLED=true only in Production after confirming deployed code and approved GitHub session. Reconnect GitHub if necessary.
4. Revoke temporary GitHub TEST PAT and remove CONTROLS_TEST_TOKEN (no production need). Remove test settings variables from admin if retiring the preview. Do not revoke existing production OAuth credentials. Keep separate TEST spreadsheet available for later testing.

Customer restrictions only apply to submitted mobile number, not verified identity. The user reported successful live TEST backend checks; production integration is not yet verified. Manual confirmation of public rendering and deployment remains required.
