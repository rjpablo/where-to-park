import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PlaceSuggestion } from './geocoding/types';

/**
 * The last places picked from the location search suggestions, kept on this
 * device (AsyncStorage on Android, localStorage on the web) for guests and
 * signed-in users alike. Newest first, no duplicates, at most 3.
 */
export const RECENT_PLACE_SEARCHES_KEY = 'wheretopark.recentPlaceSearches';
export const RECENT_PLACE_SEARCHES_MAX = 3;

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isCoordinate(v: any): boolean {
  return (
    !!v &&
    typeof v === 'object' &&
    isFiniteNumber(v.latitude) &&
    isFiniteNumber(v.longitude) &&
    Math.abs(v.latitude) <= 90 &&
    Math.abs(v.longitude) <= 180
  );
}

/** Keeps only a well-formed stored place; drops anything else. */
function toPlace(v: any): PlaceSuggestion | null {
  if (!v || typeof v !== 'object') return null;
  if (typeof v.id !== 'string' || !v.id) return null;
  if (typeof v.name !== 'string' || !v.name.trim()) return null;
  if (!isCoordinate(v.coordinate) || !isFiniteNumber(v.zoom)) return null;
  const place: PlaceSuggestion = {
    id: v.id,
    name: v.name,
    detail: typeof v.detail === 'string' ? v.detail : '',
    coordinate: { latitude: v.coordinate.latitude, longitude: v.coordinate.longitude },
    zoom: v.zoom,
  };
  if (v.bounds && isCoordinate(v.bounds.ne) && isCoordinate(v.bounds.sw)) {
    place.bounds = {
      ne: { latitude: v.bounds.ne.latitude, longitude: v.bounds.ne.longitude },
      sw: { latitude: v.bounds.sw.latitude, longitude: v.bounds.sw.longitude },
    };
  }
  return place;
}

/** Same place: the same provider id, or the same name and detail. */
export function isSamePlace(a: PlaceSuggestion, b: PlaceSuggestion): boolean {
  if (a.id === b.id) return true;
  return (
    a.name.trim().toLowerCase() === b.name.trim().toLowerCase() &&
    (a.detail ?? '').trim().toLowerCase() === (b.detail ?? '').trim().toLowerCase()
  );
}

/** Reads the stored list; unreadable or corrupt data counts as no history. */
export function parseRecentPlaceSearches(raw: string | null | undefined): PlaceSuggestion[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: PlaceSuggestion[] = [];
  for (const item of data) {
    const place = toPlace(item);
    if (!place || out.some((p) => isSamePlace(p, place))) continue;
    out.push(place);
    if (out.length === RECENT_PLACE_SEARCHES_MAX) break;
  }
  return out;
}

/** Puts a picked place at the top, removes an earlier copy, and keeps 3. */
export function addRecentPlaceSearch(
  list: PlaceSuggestion[],
  place: PlaceSuggestion
): PlaceSuggestion[] {
  const stored = toPlace(place);
  if (!stored) return list.slice(0, RECENT_PLACE_SEARCHES_MAX);
  return [stored, ...list.filter((p) => !isSamePlace(p, stored))].slice(
    0,
    RECENT_PLACE_SEARCHES_MAX
  );
}

export async function loadRecentPlaceSearches(): Promise<PlaceSuggestion[]> {
  try {
    return parseRecentPlaceSearches(await AsyncStorage.getItem(RECENT_PLACE_SEARCHES_KEY));
  } catch {
    return [];
  }
}

// Picks are saved one after another so two quick picks cannot overwrite each other.
let queue: Promise<unknown> = Promise.resolve();

/** Saves a picked suggestion and returns the new list. Storage errors keep the list in memory. */
export function saveRecentPlaceSearch(place: PlaceSuggestion): Promise<PlaceSuggestion[]> {
  const run = queue.then(async () => {
    const next = addRecentPlaceSearch(await loadRecentPlaceSearches(), place);
    try {
      await AsyncStorage.setItem(RECENT_PLACE_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // Without storage the history only lasts for this session.
    }
    return next;
  });
  queue = run.catch(() => {});
  return run;
}
