export const LISTING_TYPES = ['commercial', 'residential', 'public'] as const;

export type ListingType = (typeof LISTING_TYPES)[number];

export const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  commercial: 'Commercial',
  residential: 'Residential',
  public: 'Public',
};

/** Chip and review label. An unknown value stays blank. */
export function listingTypeLabel(type: string | null | undefined): string {
  if (type === 'commercial' || type === 'residential' || type === 'public') {
    return LISTING_TYPE_LABELS[type];
  }
  return '';
}
