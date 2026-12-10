# 2026-12-10 — Share panel buttons work in Safari and DuckDuckGo (focus fix)

## Scope

- **Bug:** in Safari (Mac and iPhone) and DuckDuckGo (Mac and iPhone, which use Safari's engine), the Share panel's buttons did nothing: Copy link didn't copy and showed no toast, and "Send by text, email…" didn't open the share menu. Chromium-based browsers and current Firefox worked.
- **Cause:** the panel closes when focus leaves it (so tabbing out closes it). Safari doesn't focus a button when it is clicked or tapped; on mousedown it focuses the nearest focusable element around it instead. Around the Share panel that is the page's `<main className="site-shell" tabIndex={-1}>` (on product pages, `<main className="detail-shell" tabIndex={-1}>`), which is outside the panel. So the panel closed on mousedown, and the button's click never arrived. Chromium focuses the button itself, which is why every check on Chromium passed.
  - The earlier "Copy in Safari" change (`d0f4cfd`, see `2026-12-09_SHARE_BUTTON.md`) addressed a different, smaller Safari rule (copy must happen inside the click). That change stays, but it was not why the buttons failed.
  - In Chromium the same rule closed the panel when its text or QR code was clicked; that is fixed too.
- **Fix** (`frontend/src/components/share/ShareButton.tsx`):
  - The panel (`role="dialog"`) is `tabIndex={-1}`: focusable but not in the tab order. A click anywhere inside it now keeps focus inside, in every browser.
  - The Share toggle cancels `mousedown`, so pressing it while the panel is open doesn't move focus to `<main>` first. Before, in Safari, that closed the panel on mousedown and the click reopened it.
  - `styles.css`, Share button section: `.share-panel:focus { outline: none; }` (the panel is only ever focused by a click, never by Tab).
- Keyboard behaviour is unchanged: opening moves focus to the first option, Escape and Close return focus to Share, tabbing out closes the panel.
- `frontend/tests/share-link.test.mjs` now fails if the panel loses `tabIndex={-1}` or the toggle loses its `mousedown` guard. Chromium can't catch this regression in a browser check, so the test pins it.

## Validation before deployment

- Type check, `node --test frontend/tests/*.test.mjs` (31 passing), production build.
- **Reproduced the bug** in Chromium (browser pane, local dev server, code from the active release) with a page script that applies Safari's rule (a clicked button doesn't take focus; the nearest element with `tabindex`, or a link, does). Clicking Copy link moved focus to `MAIN.site-shell`, closed the panel, fired no `copy` event and showed no toast: the reported behaviour.
- **With the fix, same Safari-rule script:** focus went to the panel, the panel stayed open, the `copy` event fired, the "Link copied!" toast appeared, and the Mac's clipboard held `https://dacquadolce.com/`. Clicking the panel's text kept it open; clicking Share closed it.
- **Chromium, normal clicks:** Copy link copies and shows the toast; Escape closes and returns focus to Share; Enter opens with focus on Copy link; Tab out closes.
- **Firefox 161** (installed app, headless, temporary profile, real pointer input over WebDriver BiDi): Copy link fired the `copy` event, showed the toast, kept the panel open; clicking Share closed it.
- **Not run in Safari itself:** Safari's WebDriver needs "Allow remote automation", which is off. Check on a real Mac and iPhone (Safari and DuckDuckGo) after deployment.

## Deployment

Frontend only: no backend, database, catalog or nginx change.

    scripts/production/stage_release_rsync.sh <commit> dacqua-prod

On the production host:

    sudo /home/n8/dacqua-dolce-deploy-source/scripts/production/deploy_release.sh /home/n8/dacqua-dolce-deploy-source

Browsers pick it up on the next visit (`index.html` is sent with `Cache-Control: no-cache` since `2026-12-10_INDEX_HTML_NO_CACHE.md`).

## Rollback

    sudo /srv/dacqua-dolce/current/scripts/production/rollback_release.sh 20261210T172623Z

That returns to the release with the nginx template change (`b5e5071`); the installed nginx config is not affected by a release rollback.
