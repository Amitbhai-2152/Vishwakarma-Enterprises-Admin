# Admin workspace redesign — final release candidate (PR #44)

The redesigned admin covers the workspace, business dashboard and 19 eligible management tools. The protected Product Editor is excluded from editor redesign; only the shared cross-tool navigation is added through two isolated HTML presentation references. Its existing markup, editor scripts, publishing flow and data are unchanged. The local logo and Manrope typography, light/dark theme, role-specific navigation symbols and finite GSAP motion are shared across the reviewed pages. No business calculations, API endpoints, credentials, Apps Script deployments or production data migrations are required by this final pass.

## Review before merge

Use the [workspace design preview](https://deploy-preview-44--leafy-panda-558fad.netlify.app/workspace-preview.html). It is allowed only on the exact review host pattern or loopback, has a no-connect CSP, stores no workspace preferences and opens 16 existing sample pages, including the dashboard, orders, payments, inventory, finance, controls and maintenance. The hosted preview links to the original Product Editor, Shop Price Code, Discounts & Offers and Connection Setup pages, with their existing authentication and production-only guards. Sign in to the full review admin using the existing login; do not publish from a preview. The original Product Editor loads its catalogue through its existing authorized workflow, and its server rejects preview publishing. The dashboard shows fictional figures, performs no business requests on review hosts and returns to the workspace preview. Do not enter real customer details or send real reminders using sample tools.

- [Business dashboard sample](https://deploy-preview-44--leafy-panda-558fad.netlify.app/financial-overview.html?sample=1)
- [Order management sample (PR #44)](https://deploy-preview-44--leafy-panda-558fad.netlify.app/orders.html?sample=1)
- [Payment collection sample](https://deploy-preview-44--leafy-panda-558fad.netlify.app/payments.html?sample=1)
- [Inventory sample](https://deploy-preview-44--leafy-panda-558fad.netlify.app/inventory.html?sample=1)

### Owner acceptance checklist

- **Phone:** At 320–430 CSS pixels, verify readable text, single-column tools, thumb-sized controls, bottom navigation, menu and search dialog. Rotate once; no page-wide horizontal scrolling, clipped button or overlapping fixed controls. Test on the actual shop phone.
- **Desktop/tablet:** At 768, 1024 and 1440 CSS pixels, verify card alignment, sidebar groups, accessible focus and dashboard charts. Switch light/dark and reload the real authenticated workspace; preference is browser-local. Workspace sample intentionally does not persist preferences.
- **Navigation:** Search English/Hindi terms, e.g. payments, stock, बाकी भुगतान, डिलीवरी; use keyboard Ctrl/Cmd+K and Escape. Pin/unpin up to six tools. On every tool page, use the visible links to the other tools in its own category; the current tool is a non-link label. Return to Workspace home to switch categories. Verify that unrelated legacy header shortcuts are hidden, connection actions remain available, and the links wrap cleanly on mobile. In the hosted design preview, 16 supported tools open sample pages and their Home links return to the workspace. Four protected tools open their exact original destinations; owner sign-in is required where applicable. The authenticated review home uses the original main routes without sample URL rewriting. Dedicated TEST and production routes remain unchanged.
- **Motion:** Enable the operating system's reduced-motion preference and confirm the interface remains usable with no motion dependency. On touch, the hero entrance remains finite and the desktop scroll scrub is skipped.
- **Sample workflows:** Review order status/detail, payment balance and sample reminder, inventory filter and entry, dashboard period selection and sample CSV. No real transactions or WhatsApp reminders should be sent from a review.
- **Before merging:** Require Netlify deploy-preview success and the existing GitHub security/full offline regression workflow success. Verify the changed-file list excludes Product Editor files, catalogue data, backend functions and customer/public repository changes.
- **After owner merge:** Sign in on the production admin and check authenticated read-only views, existing navigation, sign-out and unauthorized home denial. Verify the production environment and expected existing records. Do not create fictional production sales, invent payment receipts, publish configuration or change stock just for testing. Use actual authorized business work. Dedicated TEST branches remain separate.

## Rollback

If a visual or workflow regression is found before merging, leave production unchanged and revert the relevant review commit(s). After owner merge, revert the merged PR using a new reviewed rollback branch and redeploy; avoid rolling back unrelated owner catalogue commits. No external configuration, data, auth secret or migration was changed by the redesign. Local theme and pin preferences are cosmetic and do not affect business records.

The design and scripted tests are not a substitute for authenticated and physical-device acceptance. Keep the checklist open until those checks are actually performed.
