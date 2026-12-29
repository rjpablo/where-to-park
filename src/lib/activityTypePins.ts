/** Overview activity-type pins. Pinned types show as cards above By activity type. */

/** Types that Overview showed as cards before pins could change them. */
export const DEFAULT_OVERVIEW_PINNED_TYPES = [
  'sign_up',
  'parking_search',
  'listing_view',
  'listing_navigate',
  'listing_reservation_request',
] as const;

export function parsePinnedActivityTypes(raw: unknown, known: readonly string[]): string[] {
  const allowed = new Set(known);
  const values = Array.isArray(raw) ? raw : [];
  const seen = new Set<string>();
  const pinned: string[] = [];
  for (const value of values) {
    if (typeof value !== 'string' || !allowed.has(value) || seen.has(value)) continue;
    seen.add(value);
    pinned.push(value);
  }
  return pinned;
}

export function togglePinnedActivityType(
  pinned: readonly string[],
  type: string,
  known: readonly string[]
): string[] {
  if (!known.includes(type)) return parsePinnedActivityTypes(pinned, known);
  const current = parsePinnedActivityTypes(pinned, known);
  return current.includes(type) ? current.filter((item) => item !== type) : [...current, type];
}

export type OverviewTypeCount = {
  activityType: string;
  total: number;
  uniqueActors: number;
};

/** One card per pinned type, in pin order. A type with no events in the period shows 0. */
export function overviewPinnedCards(
  pinned: readonly string[],
  rows: readonly OverviewTypeCount[]
): OverviewTypeCount[] {
  const byType = new Map(rows.map((row) => [row.activityType, row]));
  return pinned.map(
    (activityType) => byType.get(activityType) ?? { activityType, total: 0, uniqueActors: 0 }
  );
}
