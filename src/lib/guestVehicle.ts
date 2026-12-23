import AsyncStorage from '@react-native-async-storage/async-storage';

/** Vehicles kept on this device for a guest. Nothing is written to an account. */
export const GUEST_VEHICLE_KEY = 'wheretopark.guestVehicle';

const VEHICLE_TYPES = ['car', 'suv', 'van', 'motorcycle', 'truck'] as const;
type GuestVehicleType = (typeof VEHICLE_TYPES)[number];

export type GuestVehicle = {
  id: string;
  nickname: string;
  vehicle_type: GuestVehicleType;
  plate: string;
  is_default: boolean;
};

export type GuestVehicleInput = {
  name: string;
  vehicleType: string;
  plate: string;
};

function isGuestVehicleType(value: unknown): value is GuestVehicleType {
  return typeof value === 'string' && (VEHICLE_TYPES as readonly string[]).includes(value);
}

function readVehicle(value: unknown, fallbackDefault: boolean): GuestVehicle | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const nickname = typeof row.nickname === 'string' ? row.nickname.trim() : '';
  if (!nickname || !isGuestVehicleType(row.vehicle_type)) return null;
  const id = typeof row.id === 'string' && row.id.trim() ? row.id.trim() : 'guest-vehicle';
  const plate = typeof row.plate === 'string' ? row.plate.trim() : '';
  return {
    id,
    nickname,
    vehicle_type: row.vehicle_type,
    plate,
    is_default: typeof row.is_default === 'boolean' ? row.is_default : fallbackDefault,
  };
}

/** One current vehicle when the list is not empty. Extra marks keep the first. */
function withOneCurrent(vehicles: GuestVehicle[]): GuestVehicle[] {
  if (vehicles.length === 0) return [];
  const current = vehicles.find((vehicle) => vehicle.is_default);
  const id = current?.id ?? vehicles[0].id;
  return vehicles.map((vehicle) => ({ ...vehicle, is_default: vehicle.id === id }));
}

/**
 * Reads the guest list. An older save stored one vehicle object; that still loads
 * as the current vehicle. Unreadable rows are dropped.
 */
export function parseGuestVehicles(raw: string | null | undefined): GuestVehicle[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (Array.isArray(data)) {
    const rows = data
      .map((item) => readVehicle(item, false))
      .filter((vehicle): vehicle is GuestVehicle => vehicle != null);
    return withOneCurrent(rows);
  }
  const single = readVehicle(data, true);
  return single ? withOneCurrent([single]) : [];
}

export function createGuestVehicleId(now = Date.now(), rand = Math.random()): string {
  return `guest-${now.toString(36)}-${Math.floor(rand * 1e9).toString(36)}`;
}

/** Adds a vehicle. The first one is current. A blank name or unknown type is refused. */
export function addGuestVehicle(
  vehicles: readonly GuestVehicle[],
  input: GuestVehicleInput,
  id: string
): GuestVehicle[] | null {
  const nickname = input.name.trim();
  const vehicleType = input.vehicleType;
  if (!nickname || !id.trim() || !isGuestVehicleType(vehicleType)) return null;
  return [
    ...vehicles,
    {
      id: id.trim(),
      nickname,
      vehicle_type: vehicleType,
      plate: input.plate.trim(),
      is_default: vehicles.length === 0,
    },
  ];
}

/** Changes the name, type, and plate. Which vehicle is current stays. */
export function editGuestVehicle(
  vehicles: readonly GuestVehicle[],
  id: string,
  input: GuestVehicleInput
): GuestVehicle[] | null {
  if (!vehicles.some((vehicle) => vehicle.id === id)) return null;
  const nickname = input.name.trim();
  const vehicleType = input.vehicleType;
  if (!nickname || !isGuestVehicleType(vehicleType)) return null;
  return vehicles.map((vehicle) =>
    vehicle.id === id
      ? {
          ...vehicle,
          nickname,
          vehicle_type: vehicleType,
          plate: input.plate.trim(),
        }
      : vehicle
  );
}

export function markGuestVehicleCurrent(
  vehicles: readonly GuestVehicle[],
  id: string
): GuestVehicle[] {
  if (!vehicles.some((vehicle) => vehicle.id === id)) return [...vehicles];
  return vehicles.map((vehicle) => ({ ...vehicle, is_default: vehicle.id === id }));
}

/**
 * Removes a vehicle. The only vehicle stays. Deleting the current one while
 * others remain makes the first remaining vehicle current.
 */
export function removeGuestVehicle(
  vehicles: readonly GuestVehicle[],
  id: string
): GuestVehicle[] | 'keep' {
  const target = vehicles.find((vehicle) => vehicle.id === id);
  if (!target) return [...vehicles];
  const others = vehicles.filter((vehicle) => vehicle.id !== id);
  if (target.is_default && others.length === 0) return 'keep';
  return withOneCurrent(others);
}

export async function loadGuestVehicles(): Promise<GuestVehicle[]> {
  try {
    return parseGuestVehicles(await AsyncStorage.getItem(GUEST_VEHICLE_KEY));
  } catch {
    return [];
  }
}

/** Writes the whole guest list. A storage failure changes nothing. */
export async function storeGuestVehicles(vehicles: readonly GuestVehicle[]): Promise<boolean> {
  try {
    await AsyncStorage.setItem(GUEST_VEHICLE_KEY, JSON.stringify(vehicles));
    return true;
  } catch {
    return false;
  }
}
