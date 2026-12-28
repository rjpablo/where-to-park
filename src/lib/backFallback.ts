// Where the header Back goes when there is no history to go back to (web refresh, a
// deep link, a notification opening a screen directly). Keyed by expo-router route
// name; returns null for screens that have no Back (the search screen, the entry).

export type RouteParams = Record<string, string | string[] | undefined> | undefined;

const SEARCH = '/search';
const LISTINGS = '/operator/listings';

function one(params: RouteParams, key: string): string | undefined {
  const v = params?.[key];
  const s = Array.isArray(v) ? v[0] : v;
  return s ? String(s) : undefined;
}

const hub = (id: string) => `/operator/hub/${encodeURIComponent(id)}`;
const availability = (id: string) => `/operator/availability?locationId=${encodeURIComponent(id)}`;

/** Listing subpage: back to that listing's menu, or My listings without a listing. */
function listingParent(params: RouteParams, key = 'locationId'): string {
  const id = one(params, key);
  return id ? hub(id) : LISTINGS;
}

const PARENTS: Record<string, (p: RouteParams) => string> = {
  // Driver screens
  auth: () => SEARCH,
  'reset-password': () => '/auth',
  'verify-email': () => LISTINGS,
  profile: () => SEARCH,
  notifications: () => SEARCH,
  shortcuts: () => SEARCH,
  contact: () => SEARCH,
  accounts: () => SEARCH,
  privacy: () => SEARCH,
  vehicles: () => SEARCH,
  'location/[id]': () => SEARCH,
  'reserve/[locationId]': (p) => {
    const id = one(p, 'locationId');
    return id ? `/location/${encodeURIComponent(id)}` : SEARCH;
  },
  'reserve/[locationId]/index': (p) => {
    const id = one(p, 'locationId');
    return id ? `/location/${encodeURIComponent(id)}` : SEARCH;
  },
  'reserve/[locationId]/review': (p) => {
    const id = one(p, 'locationId');
    const session = one(p, 'session');
    if (!id) return SEARCH;
    const q = session ? `?session=${encodeURIComponent(session)}` : '';
    return `/reserve/${encodeURIComponent(id)}${q}`;
  },
  'sessions/index': () => SEARCH,
  'sessions/[id]': () => '/sessions',
  'sessions/[id]/index': () => '/sessions',
  'sessions/pay/[id]': (p) => {
    const id = one(p, 'id');
    return id ? `/sessions/${encodeURIComponent(id)}` : '/sessions';
  },
  // A driver's chat goes back to the listing; an operator's (driverId set) to Messages.
  'chat/[locationId]': (p) => {
    if (one(p, 'driverId')) return '/operator/inbox';
    const id = one(p, 'locationId');
    return id ? `/location/${encodeURIComponent(id)}` : SEARCH;
  },
  // Operator workspace
  'operator/listings': () => SEARCH,
  'operator/reports/index': () => SEARCH,
  'operator/reports/collections': (p) => {
    const id = one(p, 'operatorId');
    return id ? `/operator/reports?operatorId=${encodeURIComponent(id)}` : '/operator/reports';
  },
  'operator/reports/reservation-fees': (p) => {
    const id = one(p, 'operatorId');
    return id ? `/operator/reports?operatorId=${encodeURIComponent(id)}` : '/operator/reports';
  },
  'operator/reports/reservation-fee/[id]': (p) => {
    const id = one(p, 'operatorId');
    return id
      ? `/operator/reports/reservation-fees?operatorId=${encodeURIComponent(id)}`
      : '/operator/reports/reservation-fees';
  },
  'operator/onboarding': () => LISTINGS,
  'operator/hub/[id]': (p) => {
    const id = one(p, 'id');
    return id ? availability(id) : LISTINGS;
  },
  'operator/edit/[id]': (p) => listingParent(p, 'id'),
  'operator/areas': (p) => listingParent(p),
  // Area settings (rj t139u): back to that listing's Areas.
  'operator/area-edit': (p) => {
    const id = one(p, 'locationId');
    return id ? `/operator/areas?locationId=${encodeURIComponent(id)}` : LISTINGS;
  },
  'operator/area-rates': (p) => {
    const id = one(p, 'locationId');
    const area = one(p, 'areaId');
    if (!id) return LISTINGS;
    return `/operator/area-edit?locationId=${encodeURIComponent(id)}${
      area ? `&areaId=${encodeURIComponent(area)}` : ''
    }`;
  },
  'operator/rates': (p) => listingParent(p),
  // New / Edit rate: back to that listing's Rates list.
  'operator/rate-edit': (p) => {
    const id = one(p, 'locationId');
    return id ? `/operator/rates?locationId=${encodeURIComponent(id)}` : LISTINGS;
  },
  'operator/fees': (p) => listingParent(p),
  'operator/staff': (p) => listingParent(p),
  'operator/availability': () => LISTINGS,
  'operator/sessions': (p) => listingParent(p),
  // Available slots editor: back to that listing's Availability screen.
  // (rj t139u: per area; back to the same area.)
  'operator/slots-editor': (p) => {
    const id = one(p, 'locationId');
    const area = one(p, 'areaId');
    return id
      ? `${availability(id)}${area ? `&areaId=${encodeURIComponent(area)}` : ''}`
      : LISTINGS;
  },
  'staff/checkin': (p) => listingParent(p),
  // One session: back to that listing's Availability screen (🟧 Session board dropped).
  'staff/session': (p) => {
    const id = one(p, 'locationId');
    if (!id) return LISTINGS;
    if (one(p, 'from') === 'listing-sessions') {
      return `/operator/sessions?locationId=${encodeURIComponent(id)}`;
    }
    return availability(id);
  },
  // Edit details / Apply payment (rj t131u): back to that session's page.
  'staff/session-edit': (p) => sessionParent(p),
  'staff/session-pay': (p) => sessionParent(p),
  'staff/session-fee': (p) => sessionParent(p),
  // Messages: from a listing's page back to it; from the sidebar back to search.
  'operator/inbox': (p) => {
    const id = one(p, 'locationId');
    return id ? hub(id) : SEARCH;
  },
  // Admin (opened from the sidebar on the search screen)
  'admin/verify': () => SEARCH,
  'admin/reports': () => SEARCH,
  'admin/contact': () => SEARCH,
  'admin/contact-item': () => '/admin/contact',
  'admin/push': () => SEARCH,
  'admin/activity/index': () => SEARCH,
  'admin/activity/[locationId]': () => '/admin/activity',
  'admin/user/[userId]': () => '/admin/activity',
  'admin/guest/[deviceId]': () => '/admin/activity',
  'admin/settings': () => SEARCH,
  'admin/custom-ads': () => '/admin/settings',
  'admin/custom-ad': () => '/admin/custom-ads',
};

function sessionParent(p: RouteParams | undefined): string {
  const id = one(p, 'id');
  if (!id) return LISTINGS;
  const q = [`id=${encodeURIComponent(id)}`];
  const loc = one(p, 'locationId');
  if (loc) q.push(`locationId=${encodeURIComponent(loc)}`);
  const from = one(p, 'from');
  if (from) q.push(`from=${encodeURIComponent(from)}`);
  return `/staff/session?${q.join('&')}`;
}

export function backFallback(routeName: string, params?: RouteParams): string | null {
  const parent = PARENTS[routeName];
  return parent ? parent(params) : null;
}

export const BACK_FALLBACK_ROUTES = Object.keys(PARENTS);
