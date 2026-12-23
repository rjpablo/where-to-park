/** Distance filter range for search results (km). */
export const MIN_DISTANCE_KM = 0.5;
/**
 * Default search radius and slider maximum. An admin can replace it in system
 * settings. The search always uses that configured maximum.
 */
export const MAX_DISTANCE_KM = 50;
export const DEFAULT_DISTANCE_KM = 1.5;

/**
 * Opening zoom of the search map. On a typical phone the farthest corner is
 * about 3.5 km away (map area ~412×800 dp at Baguio's latitude). See distance.test.ts.
 */
export const SEARCH_START_ZOOM = 13.25;

/** Radius used when a search result is shown on the map: the farthest corner is 0.5 km out. */
export const LISTING_FOCUS_RADIUS_M = 500;

/**
 * A picked suggestion. The map's farthest corner is this far from the place,
 * and the search covers that circle, not the wider map or the place's own bounds.
 * A smaller configured search limit wins.
 */
export const PLACE_PICK_RADIUS_M = 3_000;

/** Metres searched and shown for a picked suggestion. */
export function placePickRadiusM(capKm: number | null | undefined = MAX_DISTANCE_KM): number {
  return Math.min(PLACE_PICK_RADIUS_M, Math.round(searchCapKm(capKm) * 1000));
}

/** How long a dragged distance must stay put before the list and pins use it. */
export const DISTANCE_SLIDER_SETTLE_MS = 100;

export type DistanceFilterStep =
  | { action: 'skip' }
  | { action: 'keep' }
  | { action: 'wait' }
  | { action: 'apply' };

/**
 * While the thumb is moving, the list waits until the distance stays put.
 * Further events at that same distance leave the wait running.
 * The distance already in use changes nothing. Releasing, tapping, or an accessibility step applies now.
 */
export function distanceFilterStep(
  km: number,
  appliedKm: number,
  pendingKm: number | null,
  released: boolean
): DistanceFilterStep {
  if (!released && pendingKm != null && km === pendingKm) return { action: 'keep' };
  if (km === appliedKm) return { action: 'skip' };
  if (released) return { action: 'apply' };
  return { action: 'wait' };
}

const EARTH_CIRCUMFERENCE_M = 40075016.686;

/** Metres per screen point at a zoom level (MapLibre, 512px tiles) and latitude. */
export function metersPerPoint(zoom: number, latitude: number): number {
  return (EARTH_CIRCUMFERENCE_M * Math.cos((latitude * Math.PI) / 180)) / (512 * 2 ** zoom);
}

/** Distance from the map centre to a corner for a map of the given size (points). */
export function centerToCornerMeters(
  width: number,
  height: number,
  zoom: number,
  latitude: number
): number {
  return Math.hypot(width / 2, height / 2) * metersPerPoint(zoom, latitude);
}

/**
 * Zoom at which the farthest map corner is `cornerMeters` from the centre.
 * A smaller distance is a closer zoom.
 */
export function zoomForCornerMeters(
  width: number,
  height: number,
  cornerMeters: number,
  latitude: number
): number | null {
  if (width <= 0 || height <= 0 || !(cornerMeters > 0)) return null;
  const half = Math.hypot(width / 2, height / 2);
  const cos = Math.cos((latitude * Math.PI) / 180);
  if (cos <= 0) return null;
  const zoom = Math.log2((half * EARTH_CIRCUMFERENCE_M * cos) / (512 * cornerMeters));
  return Number.isFinite(zoom) ? Math.max(0, zoom) : null;
}

/** Whole-kilometre range an admin may store as the search cap. */
export const SEARCH_CAP_MIN_KM = 1;
export const SEARCH_CAP_MAX_KM = 500;

/** Cap used for a search. A missing or unusable value keeps the 50 km default. */
export function searchCapKm(capKm: number | null | undefined): number {
  const n = typeof capKm === 'number' ? capKm : Number(capKm);
  if (!Number.isFinite(n) || n < MIN_DISTANCE_KM) return MAX_DISTANCE_KM;
  return n;
}

/** Admin entry: a whole number of kilometres from 1 to 500. */
export function parseSearchCapKm(raw: string): { km: number } | { error: string } {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return { error: 'Enter a whole number of kilometres' };
  const km = Number(text);
  if (km < SEARCH_CAP_MIN_KM || km > SEARCH_CAP_MAX_KM) {
    return { error: `Enter a distance from ${SEARCH_CAP_MIN_KM} to ${SEARCH_CAP_MAX_KM} km` };
  }
  return { km };
}

export function clampDistanceKm(km: number, maxKm = MAX_DISTANCE_KM): number {
  const max = Math.max(MIN_DISTANCE_KM, Number.isFinite(maxKm) ? maxKm : MAX_DISTANCE_KM);
  if (!Number.isFinite(km)) return Math.min(DEFAULT_DISTANCE_KM, max);
  return Math.min(max, Math.max(MIN_DISTANCE_KM, km));
}

/** Friendly steps: 0.5 km up to 10 km, then whole km. */
function stepFor(km: number): number {
  return km < 10 ? 0.5 : 1;
}

/** Round to friendly steps (0.5 km up to 10 km, then whole km), within [min, maxKm]. */
export function roundDistanceKm(km: number, maxKm = MAX_DISTANCE_KM): number {
  const c = clampDistanceKm(km, maxKm);
  const step = stepFor(c);
  return clampDistanceKm(Math.round(c / step) * step, maxKm);
}

/**
 * Distance from the search centre to the farthest visible corner, rounded UP
 * to a step so the whole visible map is covered. At least 0.5 km, and never
 * past the configured search maximum.
 */
function roundedUpKm(farthestVisibleMeters: number): number {
  const km = Math.max(MIN_DISTANCE_KM, farthestVisibleMeters / 1000);
  const step = stepFor(km);
  const up = Math.ceil(km / step - 1e-9) * step;
  return Math.max(MIN_DISTANCE_KM, up);
}

export function visibleDistanceKm(farthestVisibleMeters: number, capKm = MAX_DISTANCE_KM): number {
  return Math.min(searchCapKm(capKm), roundedUpKm(farthestVisibleMeters));
}

/**
 * Metres sent to a parking search. Refresh-on-move uses the visible map, rounded
 * up, and does not stop at the configured maximum.
 */
export function searchFetchRadiusM(
  farthestVisibleMeters: number,
  capKm = MAX_DISTANCE_KM,
  refreshOnMove = false
): number {
  const km = refreshOnMove ? roundedUpKm(farthestVisibleMeters) : searchCapKm(capKm);
  return Math.round(km * 1000);
}

/** The visible map reaches past the configured search limit. */
export function visibleMapExceedsCap(
  farthestVisibleMeters: number,
  capKm = MAX_DISTANCE_KM
): boolean {
  return farthestVisibleMeters > searchCapKm(capKm) * 1000;
}

/** Toast when a search's map was wider than the configured limit. */
export function searchLimitMessage(
  farthestVisibleMeters: number,
  capKm = MAX_DISTANCE_KM
): string | null {
  if (!visibleMapExceedsCap(farthestVisibleMeters, capKm)) return null;
  return `Search limited to ${formatDistanceKm(searchCapKm(capKm))}.`;
}

/** Results whose distance from the search centre is within the slider. */
export function resultsWithinKm<T extends { distance_m: number }>(rows: T[], km: number): T[] {
  const maxM = km * 1000;
  return rows.filter((row) => {
    const meters = Number(row.distance_m);
    return Number.isFinite(meters) && meters <= maxM;
  });
}

export type ViewBounds = {
  ne: { latitude: number; longitude: number };
  sw: { latitude: number; longitude: number };
};

/**
 * Listings whose pin is inside the visible map. A row with no point is left out.
 * Before the map reports bounds, every row stays.
 */
export function resultsInBounds<T extends { latitude: unknown; longitude: unknown }>(
  rows: T[],
  bounds: ViewBounds | null
): T[] {
  if (!bounds) return rows;
  const north = Math.max(bounds.ne.latitude, bounds.sw.latitude);
  const south = Math.min(bounds.ne.latitude, bounds.sw.latitude);
  const east = Math.max(bounds.ne.longitude, bounds.sw.longitude);
  const west = Math.min(bounds.ne.longitude, bounds.sw.longitude);
  return rows.filter((row) => {
    const lat = Number(row.latitude);
    const lng = Number(row.longitude);
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      lat >= south &&
      lat <= north &&
      lng >= west &&
      lng <= east
    );
  });
}

/** Clamp a distance under a new max (rounded to a slider step). */
export function fitDistanceToMax(preferredKm: number, maxKm: number): number {
  return roundDistanceKm(Math.min(preferredKm, maxKm), maxKm);
}

/** Whether a search sets the slider from the map, or a filter change keeps it. */
export type SearchDistanceMode = 'area' | 'keep';

/**
 * Slider value for a search. A new area uses the visible map when that is
 * inside the configured maximum, and the maximum when the map is wider.
 * A filter or sort change keeps the current value, clamped under the maximum.
 */
export function distanceAfterSearch(
  mode: SearchDistanceMode,
  currentKm: number,
  visibleKm: number,
  capKm = MAX_DISTANCE_KM
): number {
  const cap = searchCapKm(capKm);
  const preferred = mode === 'keep' ? currentKm : visibleKm;
  return fitDistanceToMax(preferred, cap);
}

function ratio(maxKm: number): number {
  return Math.log(clampDistanceKm(maxKm, maxKm) / MIN_DISTANCE_KM);
}

/** Slider position (0..1, logarithmic so short distances get more room) -> km. */
export function positionToKm(position: number, maxKm = MAX_DISTANCE_KM): number {
  const r = ratio(maxKm);
  const t = Math.min(1, Math.max(0, position));
  if (r <= 0) return MIN_DISTANCE_KM;
  return roundDistanceKm(MIN_DISTANCE_KM * Math.exp(t * r), maxKm);
}

export function kmToPosition(km: number, maxKm = MAX_DISTANCE_KM): number {
  const r = ratio(maxKm);
  if (r <= 0) return 1;
  return Math.log(clampDistanceKm(km, maxKm) / MIN_DISTANCE_KM) / r;
}

/** Next/previous step for accessibility increment/decrement. */
export function stepDistanceKm(km: number, direction: 1 | -1, maxKm = MAX_DISTANCE_KM): number {
  const step = km < 10 || (km === 10 && direction < 0) ? 0.5 : 1;
  return roundDistanceKm(km + direction * step, maxKm);
}

export function formatDistanceKm(km: number): string {
  return km < 10 && km % 1 !== 0 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`;
}
