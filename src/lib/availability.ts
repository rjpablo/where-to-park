/** Minimal listing fields needed to count free slots (matches search_nearby rows). */
export type SlotCountable = {
  tracking_mode: 'count' | 'open_full' | 'slots';
  available_count: number | null;
  /** False when the listing is Full. A Full listing does not add a "+". */
  open_status?: boolean | null;
  /** True when the listing is outside business hours. Closed listings contribute 0 spots. */
  is_closed?: boolean | null;
};

/** A listing drivers can park at that does not report a free-spot number. */
export function omitsSpotCount(listing: SlotCountable): boolean {
  if (listing.is_closed) return false;
  if (listing.open_status === false) return false;
  if (listing.tracking_mode === 'open_full') return true;
  const n = Number(listing.available_count);
  return listing.available_count == null || !Number.isFinite(n);
}

/**
 * Free slots a listing contributes before the untracked adjustment.
 * A listing that does not track spots contributes 0.
 */
export function availableSlots(listing: SlotCountable): number {
  if (listing.is_closed || omitsSpotCount(listing) || listing.tracking_mode === 'open_full') return 0;
  return Math.max(0, Math.floor(Number(listing.available_count) || 0));
}

/**
 * Combined free spots. Tracked listings add their number. Listings that do not
 * track spots add one less than how many of them there are (one of them adds
 * nothing), and the total is marked with a "+" because more spots may exist.
 */
export function combinedSpotCount(
  tracked: number,
  untracked: number
): { count: number; more: boolean } {
  const extra = untracked > 0 ? untracked - 1 : 0;
  return { count: tracked + extra, more: untracked > 0 };
}

/** Cluster pin text, e.g. "6" or "6+". */
export function combinedSpotLabel(tracked: number, untracked: number): string {
  const { count, more } = combinedSpotCount(tracked, untracked);
  return more ? `${count}+` : String(count);
}

/** A listing's free spaces from the one server source (0064: the free_spaces computed field /
 *  location_free_spaces); falls back to the cached available_count when not selected. */
export function freeSpaces(loc: {
  free_spaces?: number | null;
  available_count?: number | null;
}): number {
  const n = loc.free_spaces ?? loc.available_count;
  return Math.max(0, Math.floor(Number(n) || 0));
}

export function spotTotal(listings: SlotCountable[]): { count: number; more: boolean } {
  let tracked = 0;
  let untracked = 0;
  for (const listing of listings) {
    if (omitsSpotCount(listing)) untracked += 1;
    else tracked += availableSlots(listing);
  }
  return combinedSpotCount(tracked, untracked);
}

export function totalAvailableSlots(listings: SlotCountable[]): number {
  return spotTotal(listings).count;
}

/** Results sheet summary, e.g. "4 listings · 6+ spots available". */
export function searchSummary(listings: SlotCountable[]): string {
  const n = listings.length;
  if (n === 0) return 'No listings found';
  const { count, more } = spotTotal(listings);
  const label = more ? `${count}+` : String(count);
  const word = count === 1 && !more ? 'spot' : 'spots';
  return `${n} ${n === 1 ? 'listing' : 'listings'} · ${label} ${word} available`;
}

/**
 * Availability badge text for count / slot listings (results sheet and listing page, rj
 * t126u): the free count only, '1 spot', '0 spots', '12 spots' (no '/capacity'). A missing
 * or invalid count shows 'Unknown' (the badge's existing fallback) rather than a number.
 */
export function spotsLabel(available: number | string | null | undefined): string {
  if (available == null || available === '') return 'Unknown';
  const n = Number(available);
  if (!Number.isFinite(n) || n < 0) return 'Unknown';
  const whole = Math.floor(n);
  return `${whole} ${whole === 1 ? 'spot' : 'spots'}`;
}

/** Available slots editor: free spaces after changing held (Reserved + Unavailable) spaces. */
export function heldPreview(free: number, oldHeld: number, newHeld: number): number {
  return Math.max(0, Math.floor(free + oldHeld - newHeld));
}

/** Plain message for set_manual_counts errors. */
export function manualCountsError(code: unknown): string {
  const c = String(code ?? '');
  if (c === 'no_longer_available') return "That's more spaces than are free right now.";
  if (c === 'Permission denied') return "You don't have access to this listing.";
  return c || 'Something went wrong';
}
