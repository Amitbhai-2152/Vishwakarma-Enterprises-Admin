# Phase 32A — Admin workspace design foundation

Review the new shell at `/workspace-preview.html` on the Netlify PR deploy preview. The design-only page contains static navigation labels, uses no private records, sends no API requests, has a no-connect CSP, simulates every route, stores no preferences, and refuses non-review hosts (except loopback development). The real `/index.html` retains the existing admin-auth verification and direct logout handler, and all existing links. Financial figures remain in the existing Smart Business Dashboard: the home is a navigation workspace, not a new reporting backend.

## Review checklist
1. At desktop widths (1440, 1024), check sidebar groups, collapses, global search, pinned tools, focus and card alignment. At phone widths (360, 390 and 430) check five-tab navigation, scrollable menu, safe-area space and search dialog.
2. Search partial tool names in English and Hindi, e.g. payments, stock, बाकी भुगतान, डिलीवरी. Ctrl/Cmd+K opens search; Escape closes dialogs. Pin/unpin tools; six is the maximum. Preview changes are temporary.
3. Use reduced-motion preference to confirm no entrance or drawer motion. Check that no tool opens live data from the design preview.
4. After merge, sign in to the real admin, follow all management links, sign out, verify protected home is hidden on unauthorized access. Pin preferences persist in this browser only; no business data stored or synced.
5. Existing pages, including protected Product Editor, retain their current styles and functionality until a later reviewed phase. The new shell is scoped to admin home and the design preview. No paid dependency, new environment variable or Apps Script deployment.

## Rollback
Revert the reviewed PR and allow Netlify to redeploy. Existing operational pages, all data, sessions and product publishing remain untouched. Local navigation preferences can remain stored; removing them does not affect business records.
