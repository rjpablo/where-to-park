/**
 * Refresh-on-move (migration 0124). Off by default: a pan still offers
 * Search this area and the search radius limit still applies.
 */

export const MAP_MOVE_SETTLE_MS = 300;

/**
 * Focusing a result flies the camera for 1.2s. Viewport events until that
 * flight ends are not a pan, so they do not refresh the search.
 */
export const LISTING_FOCUS_SUPPRESS_MS = 1600;

export function listingFocusActive(now: number, until: number): boolean {
  return Number.isFinite(now) && Number.isFinite(until) && now < until;
}

/** How long a search stays current when the map moves but stays inside it. */
export const SEARCH_REFRESH_MAX_AGE_DEFAULT_MIN = 5;
export const SEARCH_REFRESH_MAX_AGE_MIN = 1;
export const SEARCH_REFRESH_MAX_AGE_MAX = 120;

export type MoveReason = 'place' | 'recenter' | 'gesture' | 'camera';

export type SearchedArea = { lat: number; lng: number; radiusM: number; at: number };

export type MoveBounds = {
  ne: { latitude: number; longitude: number };
  sw: { latitude: number; longitude: number };
};

/** Missing or anything other than true keeps today's search. */
export function parseSearchRefreshOnMove(value: unknown): boolean {
  return value === true;
}

/** Whole minutes a search stays current. Anything else uses 5. */
export function parseSearchRefreshMaxAgeMin(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < SEARCH_REFRESH_MAX_AGE_MIN || n > SEARCH_REFRESH_MAX_AGE_MAX) {
    return SEARCH_REFRESH_MAX_AGE_DEFAULT_MIN;
  }
  return n;
}

/** Admin entry: a whole number of minutes from 1 to 120. */
export function parseSearchRefreshMaxAgeInput(raw: string): { minutes: number } | { error: string } {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return { error: 'Enter a whole number of minutes' };
  const minutes = Number(text);
  if (minutes < SEARCH_REFRESH_MAX_AGE_MIN || minutes > SEARCH_REFRESH_MAX_AGE_MAX) {
    return {
      error: `Enter a time from ${SEARCH_REFRESH_MAX_AGE_MIN} to ${SEARCH_REFRESH_MAX_AGE_MAX} minutes`,
    };
  }
  return { minutes };
}

function distanceM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371008.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A corner outside the last search circle is area that search did not cover. */
export function boundsLeaveSearch(bounds: MoveBounds, searched: SearchedArea): boolean {
  const corners = [
    [bounds.ne.latitude, bounds.ne.longitude],
    [bounds.sw.latitude, bounds.sw.longitude],
    [bounds.ne.latitude, bounds.sw.longitude],
    [bounds.sw.latitude, bounds.ne.longitude],
  ];
  return corners.some(
    ([lat, lng]) => distanceM(searched.lat, searched.lng, lat, lng) > searched.radiusM + 1
  );
}

/**
 * After the map settles: search when this mode is on and the view is a pan,
 * zoom, or recenter that shows ground outside the last search, or the last
 * search is older than maxAgeMin. With no search yet, that move is the search.
 * Choosing a place keeps its own search.
 */
export function shouldRefreshAfterMove(
  refreshOnMove: boolean,
  reason: MoveReason,
  bounds: MoveBounds,
  searched: SearchedArea | null,
  now: number,
  maxAgeMin: number
): boolean {
  if (!refreshOnMove) return false;
  if (reason !== 'gesture' && reason !== 'recenter') return false;
  if (!searched) return true;
  const ageMin = Number.isFinite(maxAgeMin) ? maxAgeMin : SEARCH_REFRESH_MAX_AGE_DEFAULT_MIN;
  if (now - searched.at >= ageMin * 60_000) return true;
  return boundsLeaveSearch(bounds, searched);
}

/** A refresh started by moving the map leaves the camera where that move settled. */
export function searchKeepsCamera(
  refreshOnMove: boolean,
  source: 'map_move' | 'recenter' | string
): boolean {
  return refreshOnMove && (source === 'map_move' || source === 'recenter');
}
