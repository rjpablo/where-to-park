import AsyncStorage from '@react-native-async-storage/async-storage';

/** One vehicle kept on this device for a guest. Nothing is written to the account. */
export const GUEST_VEHICLE_KEY = 'wheretopark.guestVehicle';

const VEHICLE_TYPES = ['car', 'suv', 'van', 'motorcycle', 'truck'] as const;
type GuestVehicleType = (typeof VEHICLE_TYPES)[number];

export type GuestVehicle = {
  id: string;
  nickname: string;
  vehicle_type: GuestVehicleType;
  plate: string;
};

function isGuestVehicleType(value: unknown): value is GuestVehicleType {
  return typeof value === 'string' && (VEHICLE_TYPES as readonly string[]).includes(value);
}

/** Reads a stored guest vehicle. Unreadable or incomplete data counts as none. */
export function parseGuestVehicle(raw: string | null | undefined): GuestVehicle | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  const nickname = typeof row.nickname === 'string' ? row.nickname.trim() : '';
  if (!nickname || !isGuestVehicleType(row.vehicle_type)) return null;
  const id = typeof row.id === 'string' && row.id.trim() ? row.id : 'guest-vehicle';
  const plate = typeof row.plate === 'string' ? row.plate.trim() : '';
  return { id, nickname, vehicle_type: row.vehicle_type, plate };
}

/** A guest vehicle ready to store. A blank name or an unknown type is refused. */
export function guestVehicleRecord(input: {
  name: string;
  vehicleType: string;
  plate: string;
}): GuestVehicle | null {
  const nickname = input.name.trim();
  if (!nickname || !isGuestVehicleType(input.vehicleType)) return null;
  return {
    id: 'guest-vehicle',
    nickname,
    vehicle_type: input.vehicleType,
    plate: input.plate.trim(),
  };
}

export async function loadGuestVehicle(): Promise<GuestVehicle | null> {
  try {
    return parseGuestVehicle(await AsyncStorage.getItem(GUEST_VEHICLE_KEY));
  } catch {
    return null;
  }
}

/** Replaces the guest vehicle on this device. A storage failure saves nothing. */
export async function saveGuestVehicle(input: {
  name: string;
  vehicleType: string;
  plate: string;
}): Promise<GuestVehicle | null> {
  const record = guestVehicleRecord(input);
  if (!record) return null;
  try {
    await AsyncStorage.setItem(GUEST_VEHICLE_KEY, JSON.stringify(record));
  } catch {
    return null;
  }
  return record;
}
