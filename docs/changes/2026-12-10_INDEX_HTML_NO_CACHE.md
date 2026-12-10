# 2026-12-10 — Browsers always check for a new release (index.html no-cache)

## Scope

- **Problem:** after the Copy link fix (release `20261210T171547Z`, commit `d0f4cfd`) went live, Safari and DuckDuckGo on iPhone, and the desktop browser, still ran the previous release. nginx sent `index.html` with no `Cache-Control` header, so browsers (Safari above all) may reuse a stored copy without asking the server. That copy names the previous release's `/assets/` files, so the old code keeps running.
- **Fix:** `infra/production/nginx/dacqua-dolce-https.conf.template`, `location /`: `expires epoch;`. Every page from the site root (`index.html` and the app's page paths, which all serve it) now has `Cache-Control: no-cache` and an expired `Expires`. Browsers revalidate with the ETag on each visit; when nothing has changed the server answers `304 Not Modified`, so it costs almost nothing.
- `/assets/` is unchanged: those files have the release hash in their names and stay cached for a year (`public, immutable`).
- It uses `expires`, not `add_header`. An `add_header` in `location /` would stop nginx from sending the server-level security headers (CSP, HSTS, X-Frame-Options and the rest) on every page.
- No frontend, backend or database change.

## Validation before deployment

- The live `/etc/nginx/sites-available/dacqua-dolce.conf` matched the rendered template (only whitespace differed on the CSP line), so installing the template changes nothing else.
- The rendered config passes `nginx -t` (nginx 1.26 in Docker, with a throwaway certificate).
- In that container, `/` and `/systems/dd15soft` answered `200` with `Cache-Control: no-cache`, `Expires: Thu, 01 Jan 1970 00:00:01 GMT`, an `ETag`, and the security headers (HSTS, X-Frame-Options, CSP) still present.

## Deployment

Stage the exact commit from the development Mac:

    scripts/production/stage_release_rsync.sh <commit> dacqua-prod

Activate the release on the production host (this puts the new template under `/srv/dacqua-dolce/current`):

    sudo /home/n8/dacqua-dolce-deploy-source/scripts/production/deploy_release.sh /home/n8/dacqua-dolce-deploy-source

Then install the nginx site from the new release (renders the template, runs `nginx -t`, reloads nginx):

    sudo /srv/dacqua-dolce/current/scripts/production/install_nginx_site.sh https dacquadolce.com www.dacquadolce.com

Check:

    curl -sI https://dacquadolce.com/ | grep -i cache-control

It should print `Cache-Control: no-cache`.

## Rollback

Reinstall the nginx site from the previous release (`20261210T171547Z`, which has the old template):

    sudo /srv/dacqua-dolce/releases/20261210T171547Z/scripts/production/install_nginx_site.sh https dacquadolce.com www.dacquadolce.com

The release itself can be rolled back separately with the command `deploy_release.sh` prints; it does not change nginx.

## After deployment

Browsers holding an old copy pick up the new header the next time they fetch the page. One normal reload (pull down on iPhone, Cmd-R on a Mac) is enough; after that, every visit checks for a new release.
