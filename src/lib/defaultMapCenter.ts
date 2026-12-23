/**
 * The map centre Find Parking uses when location access is denied.
 * Stored as system_settings.default_map_center (migration 0120) and read
 * through get_default_map_center(). No centre saved means the Philippines view.
 */

export type MapCenter = { lat: number; lng: number };

function finite(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** A stored {lat, lng}, or null when missing or outside the earth. */
export function parseDefaultMapCenter(value: unknown): MapCenter | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { lat?: unknown; lng?: unknown };
  const lat = finite(raw.lat);
  const lng = finite(raw.lng);
  if (lat == null || lng == null) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/**
 * The camera centre when Find Parking opens without a place to search.
 * Only denied or blocked access uses the saved centre, and only when nothing
 * else (a shared link or a device fix) already chose a centre. Unavailable,
 * still waiting, and a missing setting leave the caller on the country view.
 */
export function mapCenterWhenLocationDenied(
  permission: string,
  configured: MapCenter | null,
  hasSearchCenter: boolean
): MapCenter | null {
  if (hasSearchCenter || !configured) return null;
  if (permission !== 'denied' && permission !== 'blocked') return null;
  return configured;
}

/** Place name for System Settings. Coordinates stand in until a name is known. */
export function defaultCenterPlaceLabel(
  name: string | null | undefined,
  center: MapCenter | null
): string {
  if (!center) return 'No default location is set.';
  const place = (name ?? '').trim();
  if (place) return place;
  return `${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}`;
}
