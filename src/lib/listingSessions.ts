/** Listing Sessions and Reservations list: active stays, inactive stays, and tab split. */

export type ListingStay = {
  status?: string | null;
  is_reservation?: boolean | null;
  auto_cancelled_at?: string | null;
  started_at?: string | null;
  plate?: string | null;
  area_id?: string | null;
};

/** Active means the stay is still open: active or overdue, same as Availability. */
export function listingStayIsActive(s: ListingStay | null | undefined): boolean {
  return !!s && (s.status === 'active' || s.status === 'overdue');
}

/**
 * Reservations tab membership. A cancelled reservation stays a reservation even after
 * it ends, so it does not move onto the Sessions tab.
 */
export function listingStayIsReservation(
  s: ListingStay | null | undefined,
  now: number = Date.now()
): boolean {
  if (!s) return false;
  if (s.is_reservation === true) return true;
  if (s.is_reservation === false) return false;
  if (!s.started_at || (s.status && !listingStayIsActive(s))) return false;
  const t = new Date(s.started_at).getTime();
  return Number.isFinite(t) && t > now;
}

function normalizePlate(v: string | null | undefined): string {
  return (v ?? '').replace(/\s+/g, '').toUpperCase();
}

/** True when this listing has at least one reservation on record. */
export function listingHasRecordedReservations(
  rows: ListingStay[] | null | undefined,
  now: number = Date.now()
): boolean {
  return (rows || []).some((row) => listingStayIsReservation(row, now));
}

/** Keep the stays that belong on this tab, optionally only the open ones, then the plate. */
export function filterListingStays<T extends ListingStay>(
  rows: T[],
  opts: {
    reservations: boolean;
    activeOnly: boolean;
    plate?: string;
    areaId?: string | null;
    now?: number;
  }
): T[] {
  const now = opts.now ?? Date.now();
  const q = normalizePlate(opts.plate);
  return rows.filter((row) => {
    if (opts.areaId && row.area_id !== opts.areaId) return false;
    if (listingStayIsReservation(row, now) !== opts.reservations) return false;
    if (opts.activeOnly && !listingStayIsActive(row)) return false;
    if (q && !normalizePlate(row.plate).includes(q)) return false;
    return true;
  });
}
