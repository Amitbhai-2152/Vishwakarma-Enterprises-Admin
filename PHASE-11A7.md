# Environment Manager — owner setup

The manager switches **admin workspaces by navigating to distinct origins**. It does not change customer checkout, production order numbering, existing Apps Scripts, spreadsheets, product editor or the public website. The TEST settings target is the existing public branch `phase11a2-catalogue-controls`; the existing TEST order bridge is unchanged. Existing approved preview access remains in place.

## Preview
Open environment-manager.html on the PR preview (or a static preview). The interface is a review preview; it never runs live checks from an unapproved origin. Production navigation requires confirmation. The dedicated TEST host will not work until you deploy it.

## Activate the dedicated TEST workspace (after reviewing the PR)
In **the admin Netlify project** (leafy-panda-558fad), enable branch deploys for **only** `ve-test-workspace` (not all branches). The branch should point to the reviewed code. Do not set these variables in Production. Use the Functions scope and the **specific branch** value for the named branch, or Branch Deploys scope only if no other branch deploys use those values.

- `VE_TEST_WORKSPACE_ENABLED=true`
- `ADMIN_PASSWORD`: a private separate testing password.
- `ORDERS_TEST_API_KEY`: existing TEST orders bridge key.
- `COMPLAINTS_TEST_URL`, `COMPLAINTS_TEST_KEY`: existing TEST complaint bridge.
- `RESTRICTIONS_TEST_URL`, `RESTRICTIONS_TEST_KEY`: existing TEST restrictions bridge.
- `CONTROLS_TEST_TOKEN`: existing valid, fine-grained, expiring token for the public test settings branch/repository. Keep it private; revoke when unneeded.

Do **not** configure production register URLs/keys, production controls opt-in, GitHub OAuth credentials or public submission credentials on the TEST branch. Existing preview-origin variables are not required for this dedicated branch; leave other deployment contexts unchanged. Do not paste passwords or tokens into chat, GitHub files or the client side. Redeploy the TEST branch after configuring it. Keep existing production environment intact. Test branch origin: https://ve-test-workspace--leafy-panda-558fad.netlify.app

Open the dedicated address, sign in with its test password, navigate Control Center → Environment, and click Check connections. It verifies actual read-only bridges and settings access; only the status (not any records) comes back. The public tracking service is separate and is not directly probed by this manager.

## Verification before merging
- Review preview: toggle between the two workspaces; check production confirmation and cancel; mobile width; no live checks on preview.
- TEST: four connections report Connected, after sign-in and configuring variables. On the TEST admin, use only fictional data; check previous TEST spreadsheet tabs. TEST WhatsApp remains a preview. Do not use the TEST deployment to publish products or offers.
- PRODUCTION: after owner merges/redeploys, check four connections without making changes. GitHub settings may require the authorized production GitHub login.
- Confirm the product editor, public website and all production registers are unchanged.
- Maintain the TEST branch with reviewed admin updates when needed. Never merge test data or test settings into production.

If a bridge returns Setup needed, check the corresponding branch-scoped key/URL and the Apps Script mode; never substitute production credentials.
