import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_OVERVIEW_PINNED_TYPES, parsePinnedActivityTypes } from './activityTypePins';

const KEY = 'wheretopark.overviewPinnedTypes';

export async function loadPinnedActivityTypes(known: readonly string[]): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw == null) return parsePinnedActivityTypes(DEFAULT_OVERVIEW_PINNED_TYPES, known);
    return parsePinnedActivityTypes(JSON.parse(raw), known);
  } catch {
    return parsePinnedActivityTypes(DEFAULT_OVERVIEW_PINNED_TYPES, known);
  }
}

export function savePinnedActivityTypes(pinned: readonly string[]): void {
  void AsyncStorage.setItem(KEY, JSON.stringify(pinned)).catch(() => undefined);
}
