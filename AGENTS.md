# Vishwakarma Enterprises — change management instructions

Apply these rules to all work in this repository, including AI-assisted updates.

## Before changes
- Check current main and any relevant TEST branch, existing documentation, open PRs and actual file state. Preserve concurrent owner work and existing catalogue data.
- For code, documentation and infrastructure changes, create a review branch from the appropriate current base. Never push directly to main or merge a PR on the owner's behalf. The owner approves and merges after review/testing.
- Do not modify the admin product editor, its HTML, CSS, JavaScript, publishing/restore flow or catalogue data without the owner's explicit consent. This applies to both repositories where changes could affect that protected editor. Existing owner-initiated publishing through the admin is not prohibited by this rule.
- Keep TEST and PRODUCTION isolated. Never merge the dedicated public TEST branch into main, send fictional transactions to PRODUCTION, or expose secret values, private spreadsheet IDs, customer data or private records in GitHub.

## Record each change
- Use descriptive Git commits (e.g. `fix(orders): prevent duplicate submission`, `docs: update test instructions`). One logical change per commit when practical.
- Every developer change to code, documentation, schema, configuration or deployment behaviour must add a dated, concise entry to [CHANGELOG.md](CHANGELOG.md) in the same reviewed branch. Include affected components, reason, behaviour, verification performed and remaining checks, compatibility or migration notes, and rollback approach. Link related PRs/commits when known; never invent evidence or mark a test as passed without evidence.
- For cross-repository changes, record the relevant portion in each repository and link the counterpart PR or branch. Keep TEST-only work recorded on the TEST branch and note its existence in the production-side changelog without introducing TEST behaviour.
- For external changes (Netlify, Google Sheets, Apps Script), record non-sensitive purpose, environment, required variable names (not values), migration steps, deployment state and owner-reported verification in the admin repository changelog or linked procedure. A Git revert alone cannot undo external changes; record separate recovery steps.
- Routine owner-initiated catalogue, offer and settings publishing already generates Git history; it need not create a documentation PR per data edit. Preserve those commits. Order/complaint/customer records remain in private registers, not in GitHub.
- Keep records concise; do not copy secrets, tokens, passwords, customer details, raw logs with private data, or production database contents into markdown, commit messages or PRs.

## Before handoff
- Inspect the final diff; check only intended files changed. Run appropriate checks and distinguish automated tests, mocked tests, owner-reported live tests and pending tests.
- Open a PR using the repository template, include preview link if available, related changes, test evidence and explicit rollback instructions. Report failed or missing checks clearly. The owner decides whether to merge.
- If a change is cancelled or superseded, preserve useful history and state the result; do not rewrite shared branch history. Update the changelog as part of subsequent reviewed work if deployment state changes.
- Keep `ve-test-customer` (public) and `ve-test-workspace` (admin) as dedicated TEST branches. Synchronize reviewed changes deliberately while retaining TEST safeguards. Never assume TEST is up to date automatically.

These are repository working rules, not an automated GitHub branch-protection policy. Do not add blocking CI or alter existing publishing functionality without owner approval.
