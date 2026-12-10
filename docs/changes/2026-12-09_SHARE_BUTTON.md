# 2026-12-09 — Share button on the home header and product pages

## Scope

- **New Share button on the home header and on every product page (behaviour change).** It is not on Operations.
  - Home header, desktop (1024px and wider): an outlined "Share" button after the navigation and Sign In.
  - Product pages: on the row with "← All systems", at the right-hand end.
  - Narrower than 1024px it shows the icon only (labelled "Share" for screen readers), in both places. On portrait phones the home header shows it beside Menu.
  - It opens a small "Share this page" panel just below that row:
    - **Send by text, email…**: the device's own share menu (Messages, Mail, AirDrop, WhatsApp and so on). Shown only where the browser offers one (iPhone, Android, Safari on Mac and some others; not Firefox on desktop).
    - **Copy link**: a "Link copied!" toast appears and the button reads "Link copied" for a few seconds. The copy happens immediately within the click (selection plus the `copy` event's clipboard data), which Safari requires and Chrome, Firefox, Edge and DuckDuckGo also allow. If that is refused, the Clipboard API is tried. If both fail, the address is selected and a note says it's ready to copy.
    - **QR code**: scanned with another phone's camera, it opens the same page. Always dark on white, so it scans in dark appearance too. In landscape it sits to the right of the buttons, so the panel fits on one screen.
  - Keyboard and screen readers: the panel is a labelled dialog. Opening it moves focus to the first option. Escape or Close returns focus to Share. Clicking outside the panel, or tabbing out of it, closes it. On the home header, opening it also closes the phone Menu.
- **The shared link** is always the public address, never the address in the browser. It is `https://dacquadolce.com` plus the current page for public pages: home, `/support`, `/privacy`, `/terms` and `/systems/<slug>`. Query strings (tracking tags) and `#` fragments are always dropped. Operations, account, password-reset and email-verification pages share the home page instead.
  - In practice: `https://dacquadolce.com/` from the home page, and `https://dacquadolce.com/systems/<slug>` from a product page.
  - On a product page the link follows the chosen configuration (for example, picking the 2.0 cubic-foot tank changes it to `/systems/dd20soft`).
- **One place to change the look.**
  - All of the button's markup is in one component, `ShareButton`, used in both places.
  - All of its styles are in one section at the end of `frontend/src/styles.css`, "Share button (2026-12-09)". It has three parts:
    1. the look, which is the same everywhere;
    2. `.share-anchor`, which marks the row the panel drops down from;
    3. placement rules that only position the button in each row.
  - The new test fails if a Share style appears anywhere else, if the button is used anywhere other than the home header and product pages, or if Operations imports it.
- **Product page top row.** "← All systems" and Share are now wrapped in a `.detail-toolbar` row. The two existing rules that tighten the space under "← All systems" (desktop windows at least 600px tall, and landscape phones) now also match the link inside that row, so the spacing is unchanged. These are the only edits to older CSS.
- **No new dependency and no CSP change.** The QR code is drawn in the page as inline SVG by `qrcode.react`, already used for MFA setup. No external QR service is called, so no address leaves the page. `navigator.share` and the clipboard need no Permissions-Policy entry.
- Code:
  - `frontend/src/components/share/ShareButton.tsx` (button and panel);
  - `frontend/src/components/share/shareLink.ts` (`shareableUrl`, `displayUrl`, `PUBLIC_SITE_ORIGIN`);
  - `frontend/src/App.tsx` (home header);
  - `frontend/src/components/catalog/ProductDetailPage.tsx` (product page row).
- New test: `frontend/tests/share-link.test.mjs` covers:
  - the shared links;
  - that the QR code is drawn locally;
  - where the button may appear (home header and product pages, never Operations);
  - that its styles stay in the one section.

Commits since the active release (`514be22`): this one only.

## Deployment

Frontend only: no backend change, no schema migration and no catalog change. Catalog reconciliation is expected to report `total_changes 0`.

Stage the exact commit from the development Mac:

    scripts/production/stage_release_rsync.sh <commit> dacqua-prod

Activate it on the production host:

    sudo /home/n8/dacqua-dolce-deploy-source/scripts/production/deploy_release.sh /home/n8/dacqua-dolce-deploy-source

## Rollback

`deploy_release.sh` prints the rollback command at the end, filled in with the release active before this one (the `514be22` release). On the production host:

    sudo /srv/dacqua-dolce/current/scripts/production/rollback_release.sh 20261129T190313Z

After a rollback, the home header and product pages have no Share button. Nothing else changes.

## Validation before deployment

- `npx tsc -p tsconfig.app.json --noEmit` (frontend); `node --test frontend/tests/*.test.mjs`: 31 passing (1 new); production-mode frontend build.
- Checked locally on the default look (Lagoon Editorial, light, Editorial Modern):
  - **Home header**, frontend only (signed out):
    - desktop 1440×900 and wide desktop 1920×1080: the button sits after Sign In and the panel lines up with the header's right edge;
    - iPhone 15 portrait 393×852: icon-only Share beside Menu, and the panel fits the screen width;
    - iPhone 15 landscape 852×393: icon-only Share, Sign In stays on one line, and the panel fits the screen height with the QR code on the right.
  - **Product page** (`/systems/dd15soft`), with the backend running, at the same four sizes:
    - Share sits opposite "← All systems" and the panel fits each screen;
    - the space under "← All systems" is unchanged (22px on desktop, 38px on portrait phones, 8px in landscape);
    - switching to the 2.0 cubic-foot tank changed the link and QR code to `/systems/dd20soft`.
  - **Keyboard**: focus moves into the panel; Escape and Close return focus to Share; tabbing out and clicking outside close it.
  - **Copy link and share sheet**: Copy link copied `https://dacquadolce.com/`, and the device share sheet received `{ title: "D'Acqua Dolce", url: "https://dacquadolce.com/" }`. Both were checked with stand-ins for the browser APIs, because the preview browser blocks the clipboard and has no share sheet.
- Still to check on a real iPhone after deployment: the share sheet, Copy link, and scanning the QR code from a second phone.
- Not checked: the signed-in home header in landscape. That header already has the most buttons; the icon-only Share adds 44px to it.

## Follow-up fix (2026-12-10): Copy link in Safari, toast, clearer share label

- **Bug:** Copy link didn't copy in Safari (Mac and iPhone). It tried the Clipboard API first and only fell back after an `await`, by which time Safari no longer counts the click as user activity. The fallback also selected a read-only textarea, which iPhones ignore.
- **Correction (later on 2026-12-10):** this was not why Copy link failed. The panel closed before the click reached its buttons in Safari and DuckDuckGo, because Safari doesn't focus clicked buttons. See `2026-12-10_SHARE_PANEL_SAFARI_FOCUS.md`. The synchronous copy below is still the right way to copy, so it stays.
- **Fix:** `copyDuringClick` in `ShareButton.tsx` copies synchronously inside the click: it selects the address in a hidden span and sets `text/plain` in the `copy` event, then runs `execCommand("copy")`. The Clipboard API is now the second attempt; manual selection remains the last resort.
- **Toast:** a successful copy shows the site's existing success toast, "Link copied!" (`useToast` from `components/toast/ToastProvider.tsx`). The duplicate status line under the button was removed; the failure note stays.
- **Label:** "Share using your device" is now "Send by text, email…", which says what the device share menu is for.
- **Checked:** Chromium (browser pane), locally: the system clipboard held `https://dacquadolce.com/` after clicking, and the toast appeared. Safari, Firefox and DuckDuckGo could not be run on the development Mac (no Xcode or WebKit test browser; the installed Firefox test build doesn't match Playwright). Check those on real devices after deployment.
