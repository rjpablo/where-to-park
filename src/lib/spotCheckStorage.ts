import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  parsePendingSpotCheck,
  rememberSpotCheck,
  type PendingSpotCheck,
} from './spotCheck';

const KEY = 'wheretopark.spotCheck';

let current: PendingSpotCheck | null = null;
let loaded = false;
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run);
  queue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function ensureLoaded(): Promise<void> {
  if (loaded) return;
  try {
    current = parsePendingSpotCheck(await AsyncStorage.getItem(KEY));
  } catch {
    // Keep the in-memory listing. A missing store just starts fresh.
  }
  loaded = true;
}

async function persist(next: PendingSpotCheck | null): Promise<void> {
  current = next;
  try {
    if (next) await AsyncStorage.setItem(KEY, JSON.stringify(next));
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // The question still applies for this session.
  }
}

function update(
  change: (current: PendingSpotCheck | null) => PendingSpotCheck | null
): Promise<PendingSpotCheck | null> {
  return enqueue(async () => {
    await ensureLoaded();
    const next = change(current);
    if (next !== current) await persist(next);
    return current;
  });
}

/** Navigate opened a maps app for this listing. The latest one replaces an older one. */
export function notePendingSpotCheck(locationId: string, name: string | null | undefined): void {
  void update((pending) => rememberSpotCheck(pending, locationId, name));
}

/** The listing to ask about after the app is open again. Stays until they answer. */
export function readPendingSpotCheck(): Promise<PendingSpotCheck | null> {
  return enqueue(async () => {
    await ensureLoaded();
    return current;
  });
}

export function clearPendingSpotCheck(): Promise<void> {
  return update(() => null).then(() => undefined);
}
