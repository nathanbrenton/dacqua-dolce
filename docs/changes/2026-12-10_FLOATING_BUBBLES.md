# 2026-12-10 — Floating bubbles (Aesthetic Lab demo option)

## Scope

- **New demo option, off by default:** a "Floating bubbles" dropdown in the Aesthetic Lab (the pop-up behind the footer logo), right after "Background logo visible", with Off, Small, Medium and Extra-large. The default customer look is unchanged: bubbles appear only for someone who picks a size.
- **Sizes**, in CSS pixels across (most bubbles are near the small end of their range):
  - Small: 3–6 px, tiny specks only a little larger than dots;
  - Medium: 4–14 px;
  - Extra-large: 4–28 px. The first version of the effect was 4–40 px, and every size was reduced from it.
- **The look:** see-through water bubbles, each with a clear middle, a thin soft rim and a small highlight from the upper left. Bubbles only a few screen pixels across are too small for a rim to show, so they are drawn as soft specks.
- **Subtle on purpose:** the bubbles show at 80% strength (65% in dark appearance), and each bubble at between half and full strength of that: the smaller the bubble, the fainter.
- **Motion:** bubbles rise from below the window to above it with a gentle sway, taking 30–60 seconds to rise the height of the window. Bigger bubbles rise faster and sway more. Every size moves the same way.
  - 30 bubbles on computers and tablets, 15 on phones (a window whose shorter side is under 560 px).
  - They fade in over about a second when a size is picked or a page opens.
- **Colours follow the theme:** each bubble takes the theme's `--accent` or one of its two neighbours on the colour wheel (35° either side, as strong and as light as the accent). Half of the bubbles get the accent, a quarter each of them a neighbour. The highlight is white.
  - Lagoon Editorial (the default): teal, sea green and blue, paler in dark appearance.
  - Culinary Atelier: brick, plum and ochre.
  - Botanical Wellness: sage, olive green and green-teal.
  - A theme or appearance change repaints them straight away.
- **Layering:** one fixed `<canvas class="site-floating-bubbles">` at the top of `#root`, just before the background logo.
  - It sits at `z-index: -2`, one layer below the background logo (`-1`) and behind all content.
  - `pointer-events: none` and `user-select: none`: it never takes clicks, taps, scrolling or text selection.
  - It is `aria-hidden` and hidden when printing.
- **Where:** the pages where the background logo may appear: public pages only, never Account or Operations. They show whether or not the background logo is switched on.
  - With the logo off, the full-page surfaces the logo's own rule clears (Support, product pages, Privacy/Terms) are cleared for the bubbles too.
  - **Product pages:** the page surface (`main.detail-shell`) sits inside `.product-detail-route`, so neither rule reached it. While bubbles are on, a new rule clears it. As a side effect, the background logo also shows on product pages while bubbles are on. With bubbles off, product pages are exactly as before, and the background logo still doesn't show there (see "Found, not changed").
  - The password recovery pages keep their own opaque surface, so neither the logo nor the bubbles show there.
- **Motion and battery:**
  - At most 30 frames a second on every screen, phones and computers alike. A bubble moves about a pixel per frame at that rate, so more frames would cost battery without looking smoother.
  - Nothing is drawn while the tab is hidden (`visibilitychange`). The bubbles resume where they were, without a jump.
  - When the visitor's device asks for reduced motion (`prefers-reduced-motion: reduce`; on iPhone, Settings → Accessibility → Motion → Reduce Motion), the bubbles stay on screen but stand still. Changing that setting while the page is open takes effect at once.
  - The canvas uses at most 2 device pixels per CSS pixel; iPhones have 3, so an iPhone 15 canvas is 786 × 1704.
  - Each bubble is painted once into its own small image. A frame only clears the canvas and copies 15–30 of those images.
  - The canvas is as tall as the window with Safari's toolbars hidden (`100lvh`), so the toolbars appearing or hiding while scrolling don't resize it.
- **Not taken from mediatamer.com:** that site was studied for reference only. It draws tiny orange specks on one canvas per dark section. This is a different effect written from scratch, with colours from our own themes, and no code or assets were copied.
- **Preference:** kept in the visitor's browser only (`localStorage` key `dacqua-dolce-floating-bubbles-v1`, holding `off`, `small`, `medium` or `extra-large`), like the other demo options. Any other value, or blocked storage, means Off.
- Code:
  - `frontend/src/components/background/bubbleField.ts`: the sizes and the motion model (no DOM; tested in Node);
  - `frontend/src/components/background/bubblePalette.ts`: the accent's neighbouring colours (no DOM; tested in Node);
  - `frontend/src/components/background/bubbleCanvas.ts`: drawing, sizing, and when to pause;
  - `frontend/src/components/background/FloatingBubbles.tsx`: the canvas element;
  - `frontend/src/theme/floatingBubbles.ts`: the menu's choices and the stored preference;
  - `frontend/src/App.tsx`: the chosen size, and the canvas just before the background logo;
  - `frontend/src/components/developer/DeveloperControls.tsx`: the dropdown;
  - `frontend/src/styles.css`: a new section at the end, "Floating bubbles (2026-12-10)". No older CSS was edited.
- New test: `frontend/tests/floating-bubbles.test.mjs` (11 tests). It covers counts, each size's range, speeds and sway, resizing, the colours, the stored preference, the dropdown, layering behind the logo, never on Operations, the frame rate and the pause rules.
- No new dependency, no CSP change, no backend change.

## Found, not changed

The background logo has never shown on product pages, although `PT54_G3_FIXED_BACKGROUND_LOGO.md` lists them. `main.detail-shell` paints `--surface-0` over it, and the logo's "make transparent" rule only reaches the route wrapper (`.product-detail-route`), not the `<main>` inside it. Fixing that would change the default customer look, so it's left for a separate decision.

## Validation before deployment

- `npx tsc -p tsconfig.app.json --noEmit`; `node --test frontend/tests/*.test.mjs`: 42 passing (11 new); production-mode frontend build.
- **Headless Chromium** (Playwright with its cached Chromium, local dev server):
  - Default look: no canvas, and the dropdown shows Off. It lists Off, Small, Medium and Extra-large. Picking Small adds the bubbles, a reload keeps Small, Extra-large replaces them, and Off removes them.
  - Desktop 1440×900 and wide desktop 1920×1080 at 2×: 30 bubbles, the canvas at 2×.
  - iPhone 15 portrait 393×852 and landscape 852×393 at 3×: 15 bubbles, the canvas capped at 2×. Under 1 ms of script per frame with the CPU slowed 4×.
  - 30 repaints a second on desktop and on iPhone sizes.
  - Over bubbles, the pointer always hits the page, never the canvas. Wheel scrolling, text selection and "Talk to an Expert" all work.
  - Hidden tab: no frames requested and the canvas unchanged; it resumes when visible.
  - Reduced motion: the bubbles show in full and don't change over 1.5 s; no frames are requested.
  - Colours: three groups of hues on Lagoon Editorial (about 150°, 180° and 220°), repainted live when switching to Culinary Atelier and to dark appearance.
  - None on `/account` or `/operations`; shown on home, `/support` and `/privacy`. Product pages, `/terms` and the background-logo-off case were checked with the first version of the effect; the layering hasn't changed since.
  - Enlarged samples of real bubbles in each size, light and dark, and in Culinary Atelier, Botanical Wellness and Coastal Stone, were reviewed for subtlety and colour.
- **Firefox 161** (installed app, headless, temporary profile, WebDriver BiDi):
  - The canvas at 2× on desktop and phones, and 30 repaints a second on both.
  - The pointer never hits the canvas.
  - A theme change moves the hues from Lagoon's to Botanical Wellness's.
  - None on Account or Operations.
  - With `ui.prefersReducedMotion` on, the bubbles show and don't move (0 repaints).
- **Safari:** not automated (Safari's "Allow remote automation" is off). The user tried it by hand on the Mac (the first version, then the size choices, colours and 30 frames a second) and approved it. iPhone: to be checked after shipping.

## Deployment

Frontend only: no backend, database, catalog or nginx change.

    scripts/production/stage_release_rsync.sh <commit> dacqua-prod

On the production host:

    sudo /home/n8/dacqua-dolce-deploy-source/scripts/production/deploy_release.sh /home/n8/dacqua-dolce-deploy-source

## Rollback

`deploy_release.sh` prints the rollback command at the end, filled in with the release active before this one (the `1036d61` Share panel focus release). On the production host:

    sudo /srv/dacqua-dolce/current/scripts/production/rollback_release.sh <timestamp printed by deploy_release.sh>

After a rollback, the Aesthetic Lab has no Floating bubbles dropdown; anyone who had picked a size just sees no bubbles. Nothing else changes.
