/** Listing details tabs: Rates first and selected, then Reviews and Photos, About last. */

export type DetailTab = 'rates' | 'reviews' | 'photos' | 'about' | 'activities';

export const DEFAULT_DETAIL_TAB: DetailTab = 'rates';

export const DETAIL_TABS: { key: DetailTab }[] = [
  { key: 'rates' },
  { key: 'reviews' },
  { key: 'photos' },
  { key: 'about' },
];

/**
 * Tabs shown on Listing Details. "Activities" (last) is added only for admins and
 * for owners/managers of this listing.
 */
export function detailTabsFor(canViewActivities: boolean): { key: DetailTab }[] {
  return canViewActivities ? [...DETAIL_TABS, { key: 'activities' }] : [...DETAIL_TABS];
}

/**
 * Who sees the Activities tab: admins, and owner or manager members of the
 * listing's operator. Attendants (staff) and drivers do not. Mirrors
 * public.can_view_listing_activity (migration 0127).
 */
export function canViewListingActivities(
  isAdmin: boolean | null | undefined,
  memberRole: string | null | undefined
): boolean {
  return !!isAdmin || memberRole === 'owner' || memberRole === 'manager';
}

/** 'Rates', 'Reviews (3)', 'Photos (4)', 'About'; counts left off at 0. */
export function tabLabel(tab: DetailTab, reviewCount: number, photoCount: number): string {
  if (tab === 'reviews') return reviewCount > 0 ? `Reviews (${reviewCount})` : 'Reviews';
  if (tab === 'photos') return photoCount > 0 ? `Photos (${photoCount})` : 'Photos';
  if (tab === 'about') return 'About';
  if (tab === 'activities') return 'Activities';
  return 'Rates';
}

/** Square grid cell size for `columns` across `width`, with `gap` between cells. */
export function gridCellSize(width: number, columns = 3, gap = 4): number {
  if (!(width > 0) || columns < 1) return 0;
  return Math.floor((width - gap * (columns - 1)) / columns);
}
