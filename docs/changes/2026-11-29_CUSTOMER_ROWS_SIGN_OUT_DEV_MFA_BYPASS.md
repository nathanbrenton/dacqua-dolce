# 2026-11-29 — Collapsible customer rows, Operations Sign Out, development-only MFA bypass

## Scope

- **Customers tab: each customer is a collapsible row (behaviour change).**
  - The "Customer Roster" and "Accounts & address book" headings, the description, and the disclosure around the whole tab are removed. The tab opens on the search box and the list.
  - Each row shows the name (with the email under it, or just the email when there is no name), "N addresses · N orders · N systems" and the status pill. Clicking it opens the existing details: contact, facts, address book and installed equipment. Rows start closed.
  - Search filters the rows exactly as before. The `customer-roster` anchor is kept, so shortcuts into the tab still work.
  - Code: `frontend/src/components/operations/workspaces/CustomersWorkspace.tsx`. Styles: `.operations-customer-entry*` in `frontend/src/styles.css`.
- **Operations header: Sign Out button (behaviour change).** It sits after Customer site and Account and uses the same sign-out as the customer site (ends the session, returns to the home page).
- **Development-only MFA bypass (no effect in production).**
  - `DACQUA_DEV_MFA_BYPASS_EMAILS`: comma-separated emails, or `*`. Listed accounts sign in without MFA, but only when `DACQUA_ENVIRONMENT=development`. Their saved MFA setup is left untouched.
  - The test environment ignores it. **The backend refuses to start if it is set in production.**
  - `deploy_release.sh` fails if the variable appears in the production env files, even with an empty value, and `verify_host_baseline.sh` reports it as a FAIL.
  - While it's on:
    - the backend prints a startup warning listing the accounts;
    - Operations shows a "MFA bypassed — development" badge;
    - each bypassed sign-in is audited as `authentication.mfa_bypassed_development` ("MFA bypassed (development)").
  - The sign-in status gains a `mfa_bypassed_in_development` field, which is always false in production.
  - Code: `backend/app/core/config.py`, `backend/app/services/mfa.py` (`mfa_bypassed_in_development`, `session_needs_mfa`), `backend/app/api/authentication.py`, `backend/app/api/dependencies/auth.py`, `backend/app/main.py`.
  - New tests: `backend/tests/test_dev_mfa_bypass.py`.
  - Docs: `docs/DEV_MFA_BYPASS.md`, with pointers in `README.md`, `docs/LOCAL_DEVELOPMENT.md`, `docs/LOCAL_ROLE_BOOTSTRAP.md`, `docs/ENVIRONMENT_IDENTITY.md`, `CLAUDE.md` and `backend/.env.example`.

Commits since the active release: this one only.

## Deployment

No schema migration and no catalog change: catalog reconciliation is expected to report `total_changes 0`.

`deploy_release.sh` now checks that `DACQUA_DEV_MFA_BYPASS_EMAILS` is absent from `/etc/dacqua-dolce/backend.env` and the migration env file. It prints `PASS: no development MFA bypass configured`. The variable has never been part of production, so this should pass.

Stage the exact commit from the development Mac:

    scripts/production/stage_release_rsync.sh <commit> dacqua-prod

Activate it on the production host:

    sudo /home/n8/dacqua-dolce-deploy-source/scripts/production/deploy_release.sh /home/n8/dacqua-dolce-deploy-source

## Rollback

The release active before this deployment was `20261119T224108Z` (revision `a85ff4c83e33be8326453bfe5ec43dc75b9494be`). To return to it, on the production host:

    sudo /srv/dacqua-dolce/current/scripts/production/rollback_release.sh 20261119T224108Z

After a rollback:
- Customers is again one open list under the "Accounts & address book" heading.
- Operations has no Sign Out button.
- The deploy and host checks no longer look for the bypass variable. Production stays unaffected either way: the old code doesn't know the setting.

## Validation before deployment

- `ruff check backend`; full backend regression: 745 passing, including 8 new bypass tests:
  - production refuses to start with it;
  - test ignores it;
  - email matching and `*`;
  - sign-in with and without the bypass, and the audit event.
- Backend loaded with `DACQUA_ENVIRONMENT=production` and the variable set: it refused to start with the "development-only" error.
- The deploy-script pattern was checked on sample env files: a set line and an empty line are blocked, and a commented-out line passes.
- `npx tsc -p tsconfig.app.json --noEmit` (frontend); `node --test frontend/tests/*.test.mjs`: 30 passing; production-mode frontend build.
- Checked by the user in local development, signed in as `developer@dacquadolce.test`:
  - signed in without MFA;
  - the badge shows;
  - the Audit log's top entry is "MFA bypassed";
  - Sign Out works;
  - the Customers rows collapse and search works.
