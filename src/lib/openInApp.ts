/**
 * The website's own "Open in the app" prompt. Chrome may already offer this;
 * the prompt is for when the page stays in the browser. Android only: iOS is
 * not released. Choosing it opens this page in the installed app, or the Play
 * Store listing when the app is not installed.
 *
 * Path list matches APP_LINK_PATH_PREFIXES in webLinks.js. The unit test checks.
 */

export const ANDROID_PACKAGE = 'com.thebadcompany.wheretopark';

export const PLAY_STORE_LISTING = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;

export const OPEN_IN_APP_DISMISS_KEY = 'wheretopark.openInAppDismissed';

/** Same list as APP_LINK_PATH_PREFIXES in webLinks.js. */
export const OPEN_IN_APP_PATH_PREFIXES = [
  '/search',
  '/location',
  '/auth',
  '/privacy',
  '/contact',
  '/profile',
  '/accounts',
  '/vehicles',
  '/shortcuts',
  '/notifications',
  '/sessions',
  '/reserve',
  '/chat',
  '/operator',
  '/staff',
  '/admin',
] as const;

const OAUTH_CALLBACK_PATH = '/oauth-callback';

/** Android browser only. The native app, iOS, and desktop browsers are not prompted. */
export function isAndroidBrowser(platform: string, userAgent: string): boolean {
  if (platform !== 'web') return false;
  if (!/Android/i.test(userAgent)) return false;
  if (/iPhone|iPad|iPod/i.test(userAgent)) return false;
  return true;
}

/** Pages the installed app can open. Google's website return stays in the browser. */
export function pageOpensInApp(pathname: string): boolean {
  const path = pathname || '/';
  if (path === OAUTH_CALLBACK_PATH || path.startsWith(`${OAUTH_CALLBACK_PATH}/`)) return false;
  if (path === '/') return true;
  return OPEN_IN_APP_PATH_PREFIXES.some((prefix) => path.startsWith(prefix));
}

/**
 * Chrome intent that opens wheretopark://<page> in this package.
 * S.browser_fallback_url sends a phone without the app to the Play listing.
 * Null when this page must stay in the browser.
 */
export function openInAppIntentUrl(pageUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(pageUrl);
  } catch {
    return null;
  }
  if (!pageOpensInApp(parsed.pathname)) return null;
  const path = parsed.pathname.replace(/^\//, '');
  const route = path.length === 0 ? 'search' : path;
  const data = `${route}${parsed.search}`.replace(/#/g, '%23').replace(/;/g, '%3B');
  const fallback = encodeURIComponent(PLAY_STORE_LISTING);
  return `intent://${data}#Intent;scheme=wheretopark;package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`;
}

export function openInAppPromptVisible(
  platform: string,
  userAgent: string,
  pageUrl: string,
  dismissed: boolean
): boolean {
  if (dismissed) return false;
  if (!isAndroidBrowser(platform, userAgent)) return false;
  return openInAppIntentUrl(pageUrl) != null;
}
