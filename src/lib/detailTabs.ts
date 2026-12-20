/** Listing details tabs: Rates first and selected, then Reviews and Photos, About last. */

export type DetailTab = 'rates' | 'reviews' | 'photos' | 'about';

export const DEFAULT_DETAIL_TAB: DetailTab = 'rates';

export const DETAIL_TABS: { key: DetailTab }[] = [
  { key: 'rates' },
  { key: 'reviews' },
  { key: 'photos' },
  { key: 'about' },
];

/** 'Rates', 'Reviews (3)', 'Photos (4)', 'About'; counts left off at 0. */
export function tabLabel(tab: DetailTab, reviewCount: number, photoCount: number): string {
  if (tab === 'reviews') return reviewCount > 0 ? `Reviews (${reviewCount})` : 'Reviews';
  if (tab === 'photos') return photoCount > 0 ? `Photos (${photoCount})` : 'Photos';
  if (tab === 'about') return 'About';
  return 'Rates';
}

/** Square grid cell size for `columns` across `width`, with `gap` between cells. */
export function gridCellSize(width: number, columns = 3, gap = 4): number {
  if (!(width > 0) || columns < 1) return 0;
  return Math.floor((width - gap * (columns - 1)) / columns);
}
