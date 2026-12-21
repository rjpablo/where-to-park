/** Saved-vehicle list rules. Self-contained so node tests can load this file. */

/** Material Community icon for a saved vehicle's type. */
export function vehicleTypeIcon(
  type: string
): 'car' | 'car-estate' | 'van-passenger' | 'motorbike' | 'truck' {
  switch (type) {
    case 'suv':
      return 'car-estate';
    case 'van':
      return 'van-passenger';
    case 'motorcycle':
      return 'motorbike';
    case 'truck':
      return 'truck';
    default:
      return 'car';
  }
}

export type SavedVehicleRow = {
  id: string;
  nickname: string;
  is_default?: boolean | null;
};

/** Next unused "Vehicle N" name. N starts at 1. */
export function nextVehicleName(names: readonly string[]): string {
  const used = new Set(names.map((name) => name.trim().toLowerCase()));
  let n = 1;
  while (used.has(`vehicle ${n}`)) n += 1;
  return `Vehicle ${n}`;
}

/** Next unused "{label} N" name, such as "Car 1" or "Truck 2". N starts at 1. */
export function nextTypedVehicleName(names: readonly string[], label: string): string {
  const word = label.trim();
  if (!word) return nextVehicleName(names);
  const used = new Set(names.map((name) => name.trim().toLowerCase()));
  let n = 1;
  while (used.has(`${word.toLowerCase()} ${n}`)) n += 1;
  return `${word} ${n}`;
}

/**
 * A type change replaces the name while it still matches the last suggestion.
 * A name the person edited stays, and the suggestion stays with it.
 */
export function vehicleNameForTypeChange(
  currentName: string,
  suggestedName: string,
  nextName: string
): { name: string; suggested: string } {
  if (currentName.trim() !== suggestedName.trim()) {
    return { name: currentName, suggested: suggestedName };
  }
  return { name: nextName, suggested: nextName };
}

/** The current vehicle is first. The rest stay in their existing order. */
export function orderSavedVehicles<T extends { is_default?: boolean | null }>(
  vehicles: readonly T[]
): T[] {
  const current = vehicles.filter((vehicle) => vehicle.is_default);
  const rest = vehicles.filter((vehicle) => !vehicle.is_default);
  return [...current, ...rest];
}

export function currentSavedVehicle<T extends { is_default?: boolean | null }>(
  vehicles: readonly T[]
): T | null {
  return vehicles.find((vehicle) => vehicle.is_default) ?? null;
}

/**
 * When the list has vehicles and none is current, the first one should become
 * current. An empty list, or a list that already has one, needs nothing.
 */
export function vehicleToMakeCurrent<T extends { id: string; is_default?: boolean | null }>(
  vehicles: readonly T[]
): string | null {
  if (vehicles.length === 0 || vehicles.some((vehicle) => vehicle.is_default)) return null;
  return vehicles[0]?.id ?? null;
}

/**
 * Deleting the current vehicle while others remain asks for a new current one.
 * The only vehicle stays. Any other vehicle can be deleted.
 */
export function currentVehicleDelete(
  isCurrent: boolean,
  otherCount: number
): 'delete' | 'choose' | 'keep' {
  if (!isCurrent) return 'delete';
  if (otherCount > 0) return 'choose';
  return 'keep';
}
