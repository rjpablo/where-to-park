/** Same list as searchFilters VEHICLE_TYPES. Kept here so this file loads under node --test. */
const VEHICLE_TYPES = ['car', 'suv', 'van', 'motorcycle', 'truck'] as const;
export type ListingVehicleType = (typeof VEHICLE_TYPES)[number];

/** The server's undeletable area. Its name stays Main. */
export const MAIN_AREA_NAME = 'Main';

export const AREAS_STEP_NOTE =
  'Add an area for each kind of vehicle so you can track capacity and availability separately (for example, cars and motorcycles), or for an area with its own rates, such as valet parking.';

export type ListingAreaDraft = {
  key: string;
  name: string;
  isMain: boolean;
  vehicleTypes: ListingVehicleType[];
  trackCapacity: boolean;
  capacity: string;
};

export type AreaIssue = {
  areaKey: string;
  field: 'areas' | 'areaName' | 'vehicles' | 'capacity';
  message: string;
};

export function defaultListingAreas(): ListingAreaDraft[] {
  return [
    {
      key: 'main',
      name: MAIN_AREA_NAME,
      isMain: true,
      vehicleTypes: [...VEHICLE_TYPES],
      trackCapacity: false,
      capacity: '10',
    },
  ];
}

export function newListingArea(name: string, key: string): ListingAreaDraft {
  return {
    key,
    name,
    isMain: false,
    vehicleTypes: [...VEHICLE_TYPES],
    trackCapacity: false,
    capacity: '10',
  };
}

export function listingAreaIssues(areas: readonly ListingAreaDraft[]): AreaIssue[] {
  if (areas.length === 0) {
    return [{ areaKey: '', field: 'areas', message: 'Add at least one area' }];
  }
  const issues: AreaIssue[] = [];
  const seen = new Set<string>();
  for (const area of areas) {
    const name = area.name.trim();
    if (!name) {
      issues.push({ areaKey: area.key, field: 'areaName', message: 'Area name is required' });
    } else {
      const folded = name.toLowerCase();
      if (seen.has(folded)) {
        issues.push({
          areaKey: area.key,
          field: 'areaName',
          message: 'Area names must be different',
        });
      } else {
        seen.add(folded);
      }
    }
    if (area.vehicleTypes.length === 0) {
      issues.push({
        areaKey: area.key,
        field: 'vehicles',
        message: 'Choose at least one vehicle type',
      });
    }
    if (area.trackCapacity) {
      const parsed = parseCapacity(area.capacity);
      if ('error' in parsed) {
        issues.push({ areaKey: area.key, field: 'capacity', message: parsed.error });
      }
    }
  }
  return issues;
}

/** Listing-level capacity sent to create_location: the Main area when it tracks spots, otherwise 1. */
export function listingCreateCapacity(areas: readonly ListingAreaDraft[]): {
  capacity: number;
  monitored: boolean;
} {
  const main = areas.find((area) => area.isMain) ?? areas[0];
  if (!main?.trackCapacity) return { capacity: 1, monitored: false };
  const parsed = parseCapacity(main.capacity);
  if ('error' in parsed) return { capacity: 1, monitored: true };
  return { capacity: parsed.capacity, monitored: true };
}

export function areaCapacityReview(area: ListingAreaDraft): string | null {
  if (!area.trackCapacity) return null;
  return `${area.capacity.trim()} spaces`;
}

function parseCapacity(raw: string): { capacity: number } | { error: string } {
  const text = raw.trim();
  if (!/^\d+$/.test(text) || Number(text) < 1) {
    return { error: 'Capacity must be at least 1' };
  }
  return { capacity: Number(text) };
}
