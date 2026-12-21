# Change log — Vishwakarma Enterprises (Admin)

This log records reviewed developer changes, their verification and recovery notes. New entries go at the top. Git commit history remains the authoritative record of exact file changes, timestamps and data-publishing commits. See [AGENTS.md](AGENTS.md) for the required process.

## Unreleased — 2026-12-21 — Phase 12A.1: Delivery Manager draft
- **Scope:** Separate admin delivery-area configuration editor, validated integer-paise quote simulator, local save and backup/import, Control Centre link, page-specific CSP. Starts empty and disabled; no actual village or fee assumed.
- **Verification:** Node delivery-model tests, JavaScript syntax, DOM references, TOML parse and single navigation link checked locally. Live preview/manual UI checks pending; no live delivery calculation in this phase.
- **Compatibility:** No existing control-setting schema, product editor, public checkout, Google Sheets, credentials, Apps Script or publishing routes changed. Local draft only.
- **Rollback:** Revert this UI/documentation PR; no external migration. See [Phase 12A.1 notes](PHASE-12A1.md).

## Unreleased — 2026-12-21 — Phase 11C: System Health Centre
- **Scope:** Extend the admin Environment Manager and existing read-only diagnostic API from four to eight checks. Add status cards, clear fault guidance, partial retry, tab-scoped IST success timestamps and a request cooldown. Customer destinations and environment navigation are preserved.
- **Reason:** Identify failing connections without touching customer records or switching between several services.
- **Verification:** Four local Node test suites passed (new diagnostic and simulated UI tests, existing environment and complaint integration tests). Actual authenticated deployment checks and physical mobile/desktop rendering remain pending. Tracking checks the page only; catalogue check is basic format validation, GitHub read access does not prove writes.
- **Compatibility:** No new secret, schema, deployment setting, external dependency or public website change. No product editor/catalogue changes.
- **Rollback:** Revert the review PR or dedicated TEST-only change; no external recovery needed. See [Phase 11C notes](PHASE-11C.md).

## Unreleased — 2026-12-21 — Change-record standard
- **Scope:** Documentation only. Add this changelog, repository change-management instructions and the pull-request template.
- **Reason:** Keep a durable record of the purpose, implementation, checks and recovery of each change, even across future sessions.
- **Verification:** Existing main documentation and recent commit history inspected; PR diff should contain only the three new documentation files. No website, catalogue, Apps Script or deployment setting is changed by this PR.
- **Rollback:** Revert the documentation PR if necessary. No runtime or external data migration.

## 2026-12-21 — Phase 11B: Dedicated TEST customer and admin destinations
- **Scope:** Admin environment-aware customer and register links, isolated TEST complaint bridge. Main contains [PR #16](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/pull/16), at [24276a6f35](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/24276a6f3551c2b3f06cb6846f470d8015165848). Dedicated TEST workspace: [ve-test-workspace](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/tree/ve-test-workspace).
- **Verification:** Owner reported successful operation after TEST deployment; detailed independent production end-to-end retesting is not recorded here. See [Phase 11B notes](PHASE-11B.md).
- **Rollback:** Revert admin PR #16 only after checking dependent changes; keep TEST branches isolated. External deployment/configuration changes require separate review; never route TEST to PRODUCTION.

## Historical baseline — selected existing main milestones
The following entries are taken from recent GitHub commit titles and UTC commit dates, not a reconstruction of test results. A milestone title describes what that commit claimed; it does not prove a particular deployment or external configuration succeeded. Earlier history, individual fixes and routine publishing are preserved in the [full commit history](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commits/main/).

| Commit date (UTC) | Recorded title | Commit |
| --- | --- | --- |
| 2026-12-21 | Phase 11B: environment-aware customer links and isolated TEST complaints (#16) | [24276a6f35](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/24276a6f3551c2b3f06cb6846f470d8015165848) |
| 2026-12-21 | Phase 11A.7: isolated TEST workspace and read-only connection manager (#15) | [9cde5441af](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/9cde5441af65040270efa99248e32a582dd0816f) |
| 2026-12-21 | Phase 11A.1 — Website Control Center (interactive preview) (#14) | [87b30c2ec8](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/87b30c2ec89a22329b449ee0b7577a9411ecfc43) |
| 2026-12-21 | Phase 10A.2 — Private complaints inbox and WhatsApp resolution (#13) | [2213db9de8](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/2213db9de831d09bcc058e511adddb6946f8fc99) |
| 2026-12-18 | Phase 6 — Private order management workspace (#12) | [841f0a2653](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/841f0a2653793105646b632db42d7b88db7bc602) |
| 2026-12-18 | Phase 5 — Discounts & Offers admin with public/unlisted codes (#11) | [24e17c35b9](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/24e17c35b9974d140733ccb1b39bb9b69e2b4e0a) |
| 2026-12-07 | Add safe Duplicate Product action (#10) | [03d055026e](https://github.com/Amitbhai-2152/Vishwakarma-Enterprises-Admin/commit/03d055026e6c7a798f8f56007d9fa0a805f3a138) |

## Entry format for future changes
- Date (IST), phase/title and target environment
- Purpose, behaviour and affected files/components
- Related PR/commit links
- Tests performed/results, pending checks and limitations
- External setup/migration (non-sensitive), compatibility and rollback
