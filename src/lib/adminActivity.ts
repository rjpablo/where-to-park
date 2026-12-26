/**
 * Pure TypeScript helpers and parsers for the admin activity reports
 * (migration 0118). No React Native imports so unit tests run directly under node.
 */

import type { DropdownOption } from './searchFilters';

export type ActivityPlatformFilter = 'android' | 'web';
export type ActivitySort = 'views' | 'navigates' | 'shortcuts' | 'reservations';
export type ActivityActorKind = 'user' | 'guest';

export const PLATFORM_FILTER_OPTIONS: DropdownOption<ActivityPlatformFilter>[] = [
  { value: null, label: 'All platforms' },
  { value: 'android', label: 'Android' },
  { value: 'web', label: 'Web' },
];

export const LISTING_SORT_OPTIONS: DropdownOption<ActivitySort>[] = [
  { value: 'views', label: 'Most views' },
  { value: 'navigates', label: 'Most navigations' },
  { value: 'shortcuts', label: 'Most shortcuts' },
  { value: 'reservations', label: 'Most reservations' },
];

export const ACTOR_KIND_OPTIONS: DropdownOption<ActivityActorKind>[] = [
  { value: null, label: 'All users' },
  { value: 'user', label: 'Signed-in' },
  { value: 'guest', label: 'Guests' },
];

export type ActivityRangePreset = 'today' | 'yesterday' | 'last7' | 'month' | 'custom';

/** Activity date menus start on Today, in Philippine time. */
export const DEFAULT_ACTIVITY_RANGE: ActivityRangePreset = 'today';

export const ACTIVITY_RANGE_PRESETS: { value: ActivityRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7', label: 'Last 7 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom' },
];

export function parseActivityRangePreset(raw: string | undefined): ActivityRangePreset {
  if (
    raw === 'today' ||
    raw === 'yesterday' ||
    raw === 'last7' ||
    raw === 'month' ||
    raw === 'custom'
  ) {
    return raw;
  }
  return DEFAULT_ACTIVITY_RANGE;
}

const USER_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEVICE_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

/** Admin profile for an activity actor. Signed-in users and guests both have one. */
export function activityActorProfilePath(
  userId: string | null | undefined,
  deviceId?: string | null
): string | null {
  if (userId && USER_ID_RE.test(userId)) {
    return `/admin/user/${encodeURIComponent(userId)}?tab=activities`;
  }
  if (!userId && deviceId && DEVICE_ID_RE.test(deviceId)) {
    return `/admin/guest/${encodeURIComponent(deviceId)}?tab=activities`;
  }
  return null;
}

export type AdminGuestProfile = {
  deviceId: string;
};

export function parseAdminGuestProfile(raw: unknown): AdminGuestProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!o.success || !o.device_id) return null;
  const deviceId = String(o.device_id);
  if (!DEVICE_ID_RE.test(deviceId)) return null;
  return { deviceId };
}

export type AdminUserProfile = {
  id: string;
  displayName: string | null;
  avatarUrl: string | null;
  accountType: string;
  isAdmin: boolean;
};

export function parseAdminUserProfile(raw: unknown): AdminUserProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!o.success || !o.id) return null;
  return {
    id: String(o.id),
    displayName: o.display_name ? String(o.display_name) : null,
    avatarUrl: o.avatar_url ? String(o.avatar_url) : null,
    accountType: o.account_type ? String(o.account_type) : 'driver',
    isAdmin: Boolean(o.is_admin),
  };
}

export function buildActivityTypeOptions(
  types: readonly string[],
  labelFor: (type: string) => string
): DropdownOption<string>[] {
  return [
    { value: null, label: 'All activities' },
    ...types.map((t) => ({ value: t, label: labelFor(t) })),
  ];
}

/** Chip text for the Recent Log activity multi-select. */
export function activityTypeFilterSummary(
  selected: readonly string[],
  all: readonly string[],
  labelFor: (type: string) => string
): string {
  if (all.length > 0 && selected.length === all.length && all.every((t) => selected.includes(t))) {
    return 'All activities';
  }
  if (selected.length === 0) return 'No activities';
  if (selected.length === 1) return labelFor(selected[0]);
  return `${selected.length} activities`;
}

/** How many events Recent Log is showing. */
export function activityFeedCountLabel(count: number): string {
  const n = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  return `${n} ${n === 1 ? 'event' : 'events'}`;
}

/**
 * Feed filter argument. Null means every type (no filter). An empty list means
 * nothing matches. A subset is those types, in the master list's order.
 */
export function activityTypesForFeed(
  selected: readonly string[],
  all: readonly string[]
): string[] | null {
  if (selected.length === 0) return [];
  if (all.length > 0 && selected.length === all.length && all.every((t) => selected.includes(t))) {
    return null;
  }
  const chosen = new Set(selected);
  return all.filter((t) => chosen.has(t));
}

/**
 * Recent Log's activity menu and the feed filter. Types turned off in System
 * Settings are left out of both. Null means every known type is selected.
 */
export function recentLogActivityTypes(
  selected: readonly string[],
  disabled: readonly string[],
  all: readonly string[]
): { options: string[]; selection: string[]; filter: string[] | null } {
  const off = new Set(disabled);
  const options = all.filter((type) => !off.has(type));
  const chosen = new Set(selected);
  const coversVisible = options.length > 0 && options.every((type) => chosen.has(type));
  const selection = coversVisible ? options : options.filter((type) => chosen.has(type));
  return { options, selection, filter: activityTypesForFeed(selection, all) };
}

export type OverviewSummary = {
  activeActors: number;
  activeUsers: number;
  activeGuests: number;
  signUps: number;
  searches: number;
  listingViews: number;
  listingNavigates: number;
  reservations: number;
};

export type OverviewTypeRow = {
  activityType: string;
  total: number;
  uniqueActors: number;
};

export type OverviewDailyRow = {
  day: string;
  searches: number;
  listingViews: number;
  listingNavigates: number;
  signUps: number;
};

export type ActivityOverview = {
  summary: OverviewSummary;
  byType: OverviewTypeRow[];
  daily: OverviewDailyRow[];
};

export type ListingSummaryRow = {
  locationId: string;
  locationName: string;
  views: number;
  uniqueViewers: number;
  navigates: number;
  navRatePct: number;
  shortcutsAdded: number;
  reservations: number;
  reviews: number;
  chats: number;
  totalEvents: number;
};

export type ListingSummaryPage = {
  totalCount: number;
  items: ListingSummaryRow[];
};

export type ListingDetailCounts = {
  views: number;
  uniqueViewers: number;
  navigates: number;
  navigatesFromDetails: number;
  navigatesFromList: number;
  navRatePct: number;
  shortcutsAdded: number;
  shortcutsRemoved: number;
  tabViews: number;
  photoOpens: number;
  reviews: number;
  reports: number;
  reserveStarts: number;
  reservations: number;
  chatOpens: number;
  chatMessages: number;
};

export type ListingActivityDetail = {
  locationId: string;
  locationName: string;
  counts: ListingDetailCounts;
  sources: { source: string; count: number }[];
  navApps: { navApp: string; count: number }[];
  daily: { day: string; views: number; navigates: number }[];
};

export type ActivityFeedItem = {
  id: number;
  activityType: string;
  userId: string | null;
  userName: string | null;
  deviceId: string | null;
  locationId: string | null;
  locationName: string | null;
  platform: string;
  source: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export type ActivityFeedPage = {
  hasMore: boolean;
  items: ActivityFeedItem[];
};

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export function parseActivityOverview(raw: unknown): ActivityOverview | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, any>;
  if (!o.success || !o.summary) return null;
  const s = o.summary;
  return {
    summary: {
      activeActors: num(s.active_actors),
      activeUsers: num(s.active_users),
      activeGuests: num(s.active_guests),
      signUps: num(s.sign_ups),
      searches: num(s.searches),
      listingViews: num(s.listing_views),
      listingNavigates: num(s.listing_navigates),
      reservations: num(s.reservations),
    },
    byType: Array.isArray(o.by_type)
      ? o.by_type.map((r: any) => ({
          activityType: String(r.activity_type ?? ''),
          total: num(r.total),
          uniqueActors: num(r.unique_actors),
        }))
      : [],
    daily: Array.isArray(o.daily)
      ? o.daily.map((d: any) => ({
          day: String(d.day ?? ''),
          searches: num(d.searches),
          listingViews: num(d.listing_views),
          listingNavigates: num(d.listing_navigates),
          signUps: num(d.sign_ups),
        }))
      : [],
  };
}

export function parseListingSummary(raw: unknown): ListingSummaryPage | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, any>;
  if (!o.success) return null;
  return {
    totalCount: num(o.total_count),
    items: Array.isArray(o.items)
      ? o.items.map((r: any) => ({
          locationId: String(r.location_id ?? ''),
          locationName: String(r.location_name ?? ''),
          views: num(r.views),
          uniqueViewers: num(r.unique_viewers),
          navigates: num(r.navigates),
          navRatePct: num(r.nav_rate_pct),
          shortcutsAdded: num(r.shortcuts_added),
          reservations: num(r.reservations),
          reviews: num(r.reviews),
          chats: num(r.chats),
          totalEvents: num(r.total_events),
        }))
      : [],
  };
}

export function parseListingDetail(raw: unknown): ListingActivityDetail | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, any>;
  if (!o.success || !o.counts) return null;
  const c = o.counts;
  return {
    locationId: String(o.location_id ?? ''),
    locationName: String(o.location_name ?? ''),
    counts: {
      views: num(c.views),
      uniqueViewers: num(c.unique_viewers),
      navigates: num(c.navigates),
      navigatesFromDetails: num(c.navigates_from_details),
      navigatesFromList: num(c.navigates_from_list),
      navRatePct: num(c.nav_rate_pct),
      shortcutsAdded: num(c.shortcuts_added),
      shortcutsRemoved: num(c.shortcuts_removed),
      tabViews: num(c.tab_views),
      photoOpens: num(c.photo_opens),
      reviews: num(c.reviews),
      reports: num(c.reports),
      reserveStarts: num(c.reserve_starts),
      reservations: num(c.reservations),
      chatOpens: num(c.chat_opens),
      chatMessages: num(c.chat_messages),
    },
    sources: Array.isArray(o.sources)
      ? o.sources.map((s: any) => ({ source: String(s.source ?? 'direct'), count: num(s.count) }))
      : [],
    navApps: Array.isArray(o.nav_apps)
      ? o.nav_apps.map((n: any) => ({ navApp: String(n.nav_app ?? 'default'), count: num(n.count) }))
      : [],
    daily: Array.isArray(o.daily)
      ? o.daily.map((d: any) => ({
          day: String(d.day ?? ''),
          views: num(d.views),
          navigates: num(d.navigates),
        }))
      : [],
  };
}

export function parseActivityFeed(raw: unknown): ActivityFeedPage | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, any>;
  if (!o.success) return null;
  return {
    hasMore: Boolean(o.has_more),
    items: Array.isArray(o.items)
      ? o.items.map((r: any) => ({
          id: num(r.id),
          activityType: String(r.activity_type ?? ''),
          userId: r.user_id ? String(r.user_id) : null,
          userName: r.user_name ? String(r.user_name) : null,
          deviceId: r.device_id ? String(r.device_id) : null,
          locationId: r.location_id ? String(r.location_id) : null,
          locationName: r.location_name ? String(r.location_name) : null,
          platform: String(r.platform ?? 'unknown'),
          source: r.source ? String(r.source) : null,
          metadata: r.metadata && typeof r.metadata === 'object' ? r.metadata : {},
          createdAt: String(r.created_at ?? ''),
        }))
      : [],
  };
}

export function sourceLabel(source: string | null | undefined): string {
  switch (source) {
    case 'map_pin':
      return 'Map pin';
    case 'list_row':
      return 'Results list';
    case 'list_navigate':
      return 'Results list Navigate';
    case 'details':
      return 'Listing details';
    case 'shortcut':
      return 'Shortcut';
    case 'notification':
      return 'Notification';
    case 'shared_link':
      return 'Shared link';
    case 'direct':
      return 'Direct';
    case 'place_pick':
      return 'Place search';
    case 'recent_pick':
      return 'Recent search';
    case 'search_area':
      return 'Search this area';
    case 'recenter':
      return 'Locate me';
    case 'initial':
      return 'Initial search';
    default:
      return source || 'Direct';
  }
}

export function navAppLabel(app: string | null | undefined): string {
  switch (app) {
    case 'google_maps':
      return 'Google Maps';
    case 'waze':
      return 'Waze';
    default:
      return 'Phone default';
  }
}

export function actorDisplay(item: Pick<ActivityFeedItem, 'userId' | 'userName' | 'deviceId'>): string {
  if (item.userId) return item.userName || 'Signed-in user';
  if (item.deviceId) return `Guest (${item.deviceId.slice(0, 8)})`;
  return 'Guest';
}

export function formatPct(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0%';
  return `${Number(pct.toFixed(1))}%`;
}
