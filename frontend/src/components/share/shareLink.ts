/**
 * The link the header's Share button hands out: the public site's address
 * plus the current page, for public pages only.
 *
 * Plain TS with no React or browser APIs, so `tests/share-link.test.mjs` can
 * import it directly.
 */

/** Production's canonical origin (nginx redirects every other host here). */
export const PUBLIC_SITE_ORIGIN = "https://dacquadolce.com";

const PUBLIC_PAGES = new Set(["/", "/support", "/privacy", "/terms"]);

const SYSTEM_PAGE = /^\/systems\/([A-Za-z0-9._~%-]+)$/;

/**
 * The canonical public URL for `pathname`. Query strings and fragments are
 * never included (they carry tracking or in-page state). Private or
 * one-time pages (Operations, account, password reset, email verification)
 * fall back to the home page.
 */
export function shareableUrl(pathname: string): string {
  // Drop any query or fragment, then any trailing slash ("/support/" → "/support").
  const path = pathname.split(/[?#]/, 1)[0].replace(/(.)\/+$/, "$1") || "/";

  if (PUBLIC_PAGES.has(path)) {
    return PUBLIC_SITE_ORIGIN + path;
  }

  const system = SYSTEM_PAGE.exec(path);
  if (system !== null) {
    return `${PUBLIC_SITE_ORIGIN}/systems/${system[1]}`;
  }

  return `${PUBLIC_SITE_ORIGIN}/`;
}

/** The address as people read it: no scheme, no trailing slash on the home page. */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}
