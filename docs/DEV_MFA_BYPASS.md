# Development-only MFA bypass

**Local development only. Production refuses to start with this set.**

Manager, administrator and developer accounts must pass MFA to sign in.
While developing and testing locally, you can let chosen accounts skip that
step by listing them in the backend's local environment file.

## Turn it on

1. Open `backend/.env`. This is your local file and is not in git.
2. Add one line listing the account emails, separated by commas:

       DACQUA_DEV_MFA_BYPASS_EMAILS=developer@dacquadolce.test,admin@dacquadolce.test

   To bypass MFA for every account, use `*` instead:

       DACQUA_DEV_MFA_BYPASS_EMAILS=*

3. Restart the backend. `--reload` only watches Python files, so it does not
   pick up `.env` changes. Press Ctrl-C in its terminal, then start it again
   from `backend/`:

       .venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

4. Sign out and sign in again. Sessions that were already waiting for MFA
   don't change until you do.

## Turn it off

Delete the line, or remove an email from it, then restart the backend. MFA
is required again on the next request: the bypass never changes an account's
saved MFA setup, so nothing needs re-enrolling.

## How to tell it is on

- **Backend terminal.** At startup it prints
  `DEVELOPMENT MFA BYPASS ACTIVE (DACQUA_DEV_MFA_BYPASS_EMAILS): these accounts sign in without MFA: …`
- **Operations header.** A bypassed account sees a "MFA bypassed —
  development" badge under its email.
- **Audit log.** Each bypassed sign-in is recorded as "MFA bypassed
  (development)" (`authentication.mfa_bypassed_development`) instead of the
  usual password-step event.

## Where it works

| `DACQUA_ENVIRONMENT` | Effect of `DACQUA_DEV_MFA_BYPASS_EMAILS` |
| --- | --- |
| `development` | Listed accounts sign in without MFA. |
| `test` (automated tests) | Ignored. The backend logs a warning. |
| `production` | **The backend refuses to start.** |

## Safeguards keeping it out of production

1. **Ignored outside development.** `Settings.dev_mfa_bypass_entries` in
   `backend/app/core/config.py` is empty unless the environment is
   `development`.
2. **Production won't start with it set.** If the setting is non-empty while
   `DACQUA_ENVIRONMENT=production`, the settings check stops the backend
   with an error.
3. **Deploy and host checks.** `scripts/production/deploy_release.sh` fails if
   the variable is in the production environment files, even when empty.
   `scripts/production/verify_host_baseline.sh` reports it as a FAIL.
4. **Tests.** `backend/tests/test_dev_mfa_bypass.py` covers all three
   environments, the email matching, and a full sign-in with and without the
   bypass.

Production deploys already require `DACQUA_ENVIRONMENT=production` exactly,
so a missing or mistyped environment can't quietly switch the bypass on.

## Code

- Setting and production refusal: `backend/app/core/config.py`
  (`dev_mfa_bypass_emails`, `refuse_mfa_bypass_outside_development`,
  `dev_mfa_bypass_entries`).
- Rule: `backend/app/services/mfa.py` (`mfa_bypassed_in_development`,
  `session_needs_mfa`).
- Used at sign-in and status (`backend/app/api/authentication.py`) and on
  every signed-in request (`backend/app/api/dependencies/auth.py`).
- Startup warning: `warn_about_dev_mfa_bypass` in `backend/app/main.py`.
- Badge: the `mfa_bypassed_in_development` field of the sign-in status,
  shown in the header of `frontend/src/components/operations/OperationsPage.tsx`.

`user_requires_mfa` is unchanged, so Staff still shows these accounts as
"MFA required". The bypass changes sign-in, not the role policy.
