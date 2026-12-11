/** Search filters and how they map onto the search_nearby RPC. */

export type SearchFilters = {
  vehicleType: string | null;
  /** Only listings offering this rate type (null = All). */
  rateType: string | null;
  /** Include full listings (off by default: full listings are hidden). */
  showFull: boolean;
  /** Only free parking listings. */
  freeOnly: boolean;
  /** PAD-9: only listings with EV chargers. */
  evOnly: boolean;
  /** Only show results within this distance of the search origin. */
  distanceKm: number;
};

export function searchFilterParams(filters: SearchFilters) {
  return {
    p_vehicle_type: filters.vehicleType,
    p_monthly_only: false,
    p_rate_type: filters.rateType,
    p_hide_full: !filters.showFull,
    p_free_only: filters.freeOnly,
    p_ev_only: filters.evOnly,
  };
}

/** vehicle_type enum, in display order. */
export const VEHICLE_TYPES = ['car', 'suv', 'van', 'motorcycle', 'truck'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  car: 'Car',
  suv: 'SUV',
  van: 'Van',
  motorcycle: 'Motorcycle',
  truck: 'Truck',
};

export type DropdownOption<T extends string> = { value: T | null; label: string };

/** 'All' (no vehicle filter) plus each vehicle type. */
export const VEHICLE_FILTER_OPTIONS: DropdownOption<VehicleType>[] = [
  { value: null, label: 'All vehicles' },
  ...VEHICLE_TYPES.map((v) => ({ value: v, label: VEHICLE_TYPE_LABELS[v] })),
];

export function isVehicleType(value: unknown): value is VehicleType {
  return typeof value === 'string' && (VEHICLE_TYPES as readonly string[]).includes(value);
}

/** Starting vehicle filter: the signed-in user's default vehicle's type, else All (null). */
export function defaultVehicleFilter(
  signedIn: boolean,
  defaultVehicleType: string | null | undefined
): VehicleType | null {
  return signedIn && isVehicleType(defaultVehicleType) ? defaultVehicleType : null;
}

export function optionLabel<T extends string>(options: DropdownOption<T>[], value: T | null) {
  return options.find((o) => o.value === value)?.label ?? options[0]?.label ?? 'All';
}

/** Ignore a smaller move so a tiny bounce does not flip the filter row. */
export const FILTER_SCROLL_TOP = 4;
export const FILTER_SCROLL_DELTA = 8;

/**
 * Scrolling down the results collapses the filters. Scrolling up, or sitting at
 * the top of the list, restores the editable filters.
 */
export function compactFiltersOnScroll(
  compact: boolean,
  offsetY: number,
  previousOffsetY: number
): boolean {
  if (offsetY <= FILTER_SCROLL_TOP) return false;
  const delta = offsetY - previousOffsetY;
  if (delta >= FILTER_SCROLL_DELTA) return true;
  if (delta <= -FILTER_SCROLL_DELTA) return false;
  return compact;
}

/** Sort by and the distance note describe the rows, so an empty list hides both. */
export function showSortAndDistanceNote(resultCount: number): boolean {
  return resultCount > 0;
}

/** Read-only summary of the collapsed filters and sort. The screen lets it wrap. */
export function readonlyFilterSummary(input: {
  vehicle: string;
  rate: string;
  freeOnly: boolean;
  evOnly: boolean;
  showFull: boolean;
  distance: string;
  sort: string;
}): string {
  const parts = [input.vehicle, input.rate];
  if (input.freeOnly) parts.push('Free parking');
  if (input.evOnly) parts.push('EV chargers');
  if (input.showFull) parts.push('Show Full');
  parts.push(input.distance, `Sort by: ${input.sort}`);
  return parts.join(' · ');
}

export const SORT_OPTIONS = ['distance', 'price', 'rating', 'eta', 'availability'] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

/** Chip labels; 'availability' ('open spots', last) sorts by most available spots first. */
export const SORT_LABELS: Record<SortOption, string> = {
  distance: 'distance',
  price: 'price',
  availability: 'open spots',
  rating: 'rating',
  eta: 'eta',
};
