/** Search filters and how they map onto the search_nearby RPC. */

export type SearchFilters = {
  vehicleType: string | null;
  /** Only listings offering this rate type (null = All). */
  rateType: string | null;
  /** Include full listings (off by default: full listings are hidden). */
  showFull: boolean;
  /** Include listings outside business hours (off by default: closed listings are hidden). */
  includeClosed: boolean;
  /** Only free parking listings. */
  freeOnly: boolean;
  /** PAD-9: only listings with EV chargers. */
  evOnly: boolean;
  /** Only listings that allow reservation requests. */
  reservationsOnly: boolean;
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
    p_include_closed: filters.includeClosed,
    p_reservations_only: filters.reservationsOnly,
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

/**
 * Opacity of the read-only filter summary while the full filter block scrolls
 * with the results. 0 until that block's bottom reaches the summary's bottom.
 * 1 once the block's bottom has moved past the summary's top.
 */
export function filterSummaryOpacity(
  offsetY: number,
  regularHeight: number,
  summaryHeight: number
): number {
  if (regularHeight <= 0 || summaryHeight <= 0) return 0;
  const start = Math.max(0, regularHeight - summaryHeight);
  const span = Math.max(1, summaryHeight);
  return Math.min(1, Math.max(0, (offsetY - start) / span));
}

export const SHEET_FILTERS = [
  'vehicle',
  'rate',
  'reservations',
  'ev',
  'free',
  'full',
  'closed',
] as const;
export type SheetFilter = (typeof SHEET_FILTERS)[number];

/**
 * Vehicle stays first. Filters that are on, or set to something other than All,
 * move in front of the ones still at their default. Each group keeps its usual order.
 */
export function sheetFilterOrder(active: {
  rate: boolean;
  reservations?: boolean;
  free: boolean;
  ev: boolean;
  full: boolean;
  closed?: boolean;
}): SheetFilter[] {
  const rest: Exclude<SheetFilter, 'vehicle'>[] = [
    'rate',
    'reservations',
    'ev',
    'free',
    'full',
    'closed',
  ];
  return [
    'vehicle',
    ...rest.filter((key) => Boolean(active[key])),
    ...rest.filter((key) => !active[key]),
  ];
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
  reservationsOnly?: boolean;
  showFull: boolean;
  includeClosed?: boolean;
  distance: string;
  /** Refresh-on-move hides the distance filter, so the summary leaves it out. */
  showDistance?: boolean;
  sort: string;
}): string {
  const parts = [input.vehicle, input.rate];
  if (input.reservationsOnly) parts.push('Reservations allowed');
  if (input.freeOnly) parts.push('Free parking');
  if (input.evOnly) parts.push('EV chargers');
  if (input.showFull) parts.push('Show Full');
  if (input.includeClosed) parts.push('Include closed');
  if (input.showDistance !== false) parts.push(input.distance);
  parts.push(`Sort by: ${input.sort}`);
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
