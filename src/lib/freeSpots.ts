/** Availability "Free Spots" -/+ buttons (rj, Dec 13 2026; migration 0109). */

/** The free-spot count an area shows (never below 0). */
export function freeSpotsShown(areaCounted: number | null | undefined): number {
  const n = Math.floor(Number(areaCounted) || 0);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

/** The count after pressing - (-1) or + (+1). "-" stops at 0; "+" has no upper limit. */
export function stepFreeSpots(current: number, delta: -1 | 1): number {
  return Math.max(0, freeSpotsShown(current) + delta);
}

/** "-" is disabled when the count is 0. */
export function canDecreaseFreeSpots(current: number | null | undefined): boolean {
  return freeSpotsShown(current) > 0;
}
