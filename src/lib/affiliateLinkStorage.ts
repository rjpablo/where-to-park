import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'wheretopark.affiliateLink';

export type AffiliateLinkLocalState = {
  armed: boolean;
  lastOpenedAt: number | null;
};

let current: AffiliateLinkLocalState = { armed: false, lastOpenedAt: null };
let loaded = false;

function parseLocal(raw: string | null): AffiliateLinkLocalState {
  if (!raw) return { armed: false, lastOpenedAt: null };
  try {
    const value = JSON.parse(raw) as { armed?: unknown; lastOpenedAt?: unknown };
    const last =
      typeof value.lastOpenedAt === 'number' && Number.isFinite(value.lastOpenedAt)
        ? value.lastOpenedAt
        : null;
    return { armed: value.armed === true, lastOpenedAt: last };
  } catch {
    return { armed: false, lastOpenedAt: null };
  }
}

export function readAffiliateLinkLocalState(): AffiliateLinkLocalState {
  return current;
}

export async function loadAffiliateLinkLocalState(): Promise<AffiliateLinkLocalState> {
  if (loaded) return current;
  try {
    current = parseLocal(await AsyncStorage.getItem(KEY));
  } catch {
    current = { armed: false, lastOpenedAt: null };
  }
  loaded = true;
  return current;
}

export function writeAffiliateLinkLocalState(next: AffiliateLinkLocalState): void {
  current = next;
  loaded = true;
  void AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
}
