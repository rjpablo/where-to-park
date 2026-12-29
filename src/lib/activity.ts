/**
 * Pure TypeScript definitions and normalization helpers for user activity logging
 * (migration 0117). No React Native imports so unit tests run directly under node.
 */

export const ACTIVITY_TYPES = [
  'listing_view',
  'listing_navigate',
  'listing_spot_check',
  'listing_shortcut_add',
  'listing_shortcut_remove',
  'listing_tab_view',
  'listing_photo_open',
  'listing_review_submit',
  'listing_report_submit',
  'listing_reserve_start',
  'listing_reservation_request',
  'listing_chat_open',
  'listing_chat_message',
  'parking_search',
  'search_filter_change',
  'search_share',
  'sign_up',
  'sign_in',
  'sign_out',
  'onboarding_complete',
  'onboarding_skip',
  'vehicle_add',
  'vehicle_select',
  'push_opt_in',
  'web_open_in_app_tap',
  'custom_ad_click',
  'app_install',
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export type ActivityPlatform = 'android' | 'web' | 'ios' | 'unknown' | 'web (and)' | 'web (ios)';

export type ActivityPayload = {
  locationId?: string | null;
  source?: string | null;
  metadata?: Record<string, unknown> | null;
};

const ACTIVITY_LABELS: Record<ActivityType, string> = {
  listing_view: 'Listing view',
  listing_navigate: 'Navigate',
  listing_spot_check: 'Spot check',
  listing_shortcut_add: 'Shortcut added',
  listing_shortcut_remove: 'Shortcut removed',
  listing_tab_view: 'Listing tab view',
  listing_photo_open: 'Photo opened',
  listing_review_submit: 'Review submitted',
  listing_report_submit: 'Report submitted',
  listing_reserve_start: 'Reserve started',
  listing_reservation_request: 'Reservation requested',
  listing_chat_open: 'Chat opened',
  listing_chat_message: 'Chat message sent',
  parking_search: 'Parking search',
  search_filter_change: 'Filter / sort changed',
  search_share: 'Search shared',
  sign_up: 'Sign up',
  sign_in: 'Sign in',
  sign_out: 'Sign out',
  onboarding_complete: 'Onboarding completed',
  onboarding_skip: 'Onboarding skipped',
  vehicle_add: 'Vehicle added',
  vehicle_select: 'Vehicle selected',
  push_opt_in: 'Push notifications enabled',
  web_open_in_app_tap: 'Open in app tapped',
  custom_ad_click: 'Custom ad clicked',
  app_install: 'App installed',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SOURCE_RE = /^[a-z0-9_-]{1,40}$/;

export function isActivityType(value: string | null | undefined): value is ActivityType {
  return !!value && (ACTIVITY_TYPES as readonly string[]).includes(value);
}

export function activityLabel(type: string | null | undefined): string {
  if (!type) return 'Unknown';
  return isActivityType(type) ? ACTIVITY_LABELS[type] : type;
}

/** Readable extra line from activity metadata. */
export function activityDetail(metadata: Record<string, unknown> | null | undefined): string | null {
  const response = metadata?.response;
  if (response === 'yes') return 'Yes';
  if (response === 'full') return 'It was full';
  if (response === 'skipped') return "I didn't go";
  if (metadata?.ad_type === 'banner') return 'Banner';
  if (metadata?.ad_type === 'native') return 'Native';
  return null;
}

export function normalizePlatform(os: string | null | undefined): ActivityPlatform {
  const s = (os ?? '').trim().toLowerCase();
  if (s === 'android' || s === 'web' || s === 'ios' || s === 'web (and)' || s === 'web (ios)') {
    return s;
  }
  return 'unknown';
}

/** Web logs name the device: web (and), web (ios), or web on a computer. */
export function webActivityPlatform(
  userAgent: string | null | undefined,
  touchPoints?: number | null
): ActivityPlatform {
  const ua = userAgent ?? '';
  if (/android/i.test(ua)) return 'web (and)';
  if (/iphone|ipad|ipod/i.test(ua)) return 'web (ios)';
  if (/macintosh/i.test(ua) && (touchPoints ?? 0) > 1) return 'web (ios)';
  return 'web';
}

/** Platform stored with an activity. Native apps keep android or ios. */
export function activityPlatform(
  os: string | null | undefined,
  userAgent?: string | null,
  touchPoints?: number | null
): ActivityPlatform {
  const base = normalizePlatform(os);
  if (base === 'web') return webActivityPlatform(userAgent, touchPoints);
  return base;
}

export function normalizeSource(source: string | null | undefined): string | null {
  if (!source) return null;
  const cleaned = source.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 40);
  return SOURCE_RE.test(cleaned) ? cleaned : null;
}

export function normalizeLocationId(id: string | null | undefined): string | null {
  if (!id) return null;
  const s = id.trim();
  return UUID_RE.test(s) ? s : null;
}

/**
 * Strips undefined/non-JSON-safe values and caps serialized size so metadata always
 * passes the server's 4096-byte JSON object check.
 */
export function sanitizeMetadata(
  meta: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (v === undefined) continue;
    if (typeof v === 'number' && !Number.isFinite(v)) continue;
    out[k] = v;
  }
  try {
    const serialized = JSON.stringify(out);
    if (serialized.length <= 4000) return JSON.parse(serialized) as Record<string, unknown>;
  } catch {
    return {};
  }
  return {};
}

/**
 * Resolves the listing_view source from the ?from= query param, falling back to 'direct'
 * (or 'shared_link' if the URL arrived from outside on web without a ?from= tag).
 */
export function listingViewSource(
  fromParam: string | string[] | null | undefined,
  fallback: 'direct' | 'shared_link' = 'direct'
): string {
  const raw = Array.isArray(fromParam) ? fromParam[0] : fromParam;
  return normalizeSource(raw) ?? fallback;
}

/** Appends ?from=<source> to a /location/<id> route when not already present. */
export function withListingSource(route: string, source: string): string {
  const tag = normalizeSource(source);
  if (!tag || !route.startsWith('/location/')) return route;
  if (/[?&]from=/.test(route)) return route;
  const sep = route.includes('?') ? '&' : '?';
  return `${route}${sep}from=${encodeURIComponent(tag)}`;
}
