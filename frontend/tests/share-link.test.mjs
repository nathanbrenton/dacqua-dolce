/**
 * The Share button (home header and product pages) hands out the public site's address for the
 * current page: never localhost, never a private page, never a query string
 * or fragment.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  PUBLIC_SITE_ORIGIN,
  displayUrl,
  shareableUrl,
} from '../src/components/share/shareLink.ts';

assert.equal(PUBLIC_SITE_ORIGIN, 'https://dacquadolce.com');

// Public pages keep their path; trailing slashes are dropped.
assert.equal(shareableUrl('/'), 'https://dacquadolce.com/');
assert.equal(shareableUrl(''), 'https://dacquadolce.com/');
assert.equal(shareableUrl('/support'), 'https://dacquadolce.com/support');
assert.equal(shareableUrl('/support/'), 'https://dacquadolce.com/support');
assert.equal(shareableUrl('/privacy'), 'https://dacquadolce.com/privacy');
assert.equal(shareableUrl('/terms'), 'https://dacquadolce.com/terms');
assert.equal(shareableUrl('/systems/dd5ro'), 'https://dacquadolce.com/systems/dd5ro');
assert.equal(shareableUrl('/systems/dd5roae/'), 'https://dacquadolce.com/systems/dd5roae');

// Tracking parameters and fragments never travel with the link.
assert.equal(shareableUrl('/?utm_source=x#systems'), 'https://dacquadolce.com/');
assert.equal(shareableUrl('/systems/dd5ro?fbclid=abc'), 'https://dacquadolce.com/systems/dd5ro');

// Private and one-time pages share the home page instead.
for (const path of [
  '/operations',
  '/account',
  '/forgot-password',
  '/reset-password/secret-token',
  '/verify-email/secret-token',
  '/systems',
  '/systems/a/b',
  '/unknown',
]) {
  assert.equal(shareableUrl(path), 'https://dacquadolce.com/', path);
}

assert.equal(displayUrl('https://dacquadolce.com/'), 'dacquadolce.com');
assert.equal(displayUrl('https://dacquadolce.com/support'), 'dacquadolce.com/support');

// The QR code is drawn locally: no external QR service (it would leak the
// URL and break the CSP's img-src 'self' data:).
const component = readFileSync(
  new URL('../src/components/share/ShareButton.tsx', import.meta.url),
  'utf8',
);
assert.match(component, /from "qrcode\.react"/);
assert.doesNotMatch(component, /https?:\/\/(?!dacquadolce\.com)[a-z]/i);

// Safari (and DuckDuckGo on Apple devices) don't focus a clicked button: focus
// goes to the nearest focusable ancestor, the page's <main tabIndex={-1}>. The
// panel closes when focus leaves it, so without these two the buttons never
// got their click there (2026-12-10). Chromium focuses the button, so only a
// check like this catches a regression.
const panelTag = component.slice(
  component.indexOf('className="share-panel"'),
  component.indexOf('aria-labelledby={headingId}'),
);
assert.match(panelTag, /^\s*tabIndex=\{-1\}$/m, 'the panel must be focusable');
const toggleTag = component.slice(
  component.indexOf('className="share-toggle"'),
  component.indexOf('<svg'),
);
assert.match(
  toggleTag,
  /onMouseDown=\{\(event\) => \{\s*event\.preventDefault\(\);/,
  'the Share toggle must keep focus where it is on mousedown',
);

// Where the button appears: home header and product pages, never Operations.
const srcRoot = new URL('../src/', import.meta.url);
const read = (path) => readFileSync(new URL(path, srcRoot), 'utf8');

function sourceFiles(dir, out = []) {
  for (const entry of readdirSync(new URL(dir, srcRoot), { withFileTypes: true })) {
    const path = `${dir}${entry.name}`;
    if (entry.isDirectory()) sourceFiles(`${path}/`, out);
    else if (/\.(tsx?|css)$/.test(entry.name)) out.push(path);
  }
  return out;
}

const files = sourceFiles('');
const usedIn = files.filter((path) => /<ShareButton\b/.test(read(path))).sort();
assert.deepEqual(usedIn, ['App.tsx', 'components/catalog/ProductDetailPage.tsx']);
for (const path of usedIn) {
  assert.match(read(path), /share-anchor/, `${path} must mark the row the panel drops from`);
}
for (const path of files.filter((p) => p.startsWith('components/operations/'))) {
  assert.doesNotMatch(read(path), /ShareButton|components\/share|\.\.\/share\//, path);
}

// One place for the look: every Share rule is in the one labelled section of
// styles.css, and no other stylesheet mentions it.
const styles = read('styles.css');
const sectionStart = styles.indexOf('Share button (2026-12-09)');
assert.ok(sectionStart > 0, 'styles.css has the Share button section');
assert.doesNotMatch(styles.slice(0, sectionStart), /\.share-/);
assert.match(styles.slice(sectionStart), /\.share-toggle\b/);
for (const path of files.filter((p) => p.endsWith('.css') && p !== 'styles.css')) {
  assert.doesNotMatch(read(path), /\.share-/, path);
}
