import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import {
  DEFAULT_MAP_PROVIDER,
  parseMapProvider,
  type MapProviderName,
} from '../lib/mapProviderChoice';

/**
 * PAD-17: system_settings.map_provider (read through get_map_provider()). Loaded once at
 * startup: the cached value first, so the first map opens with it, then the server's.
 * Any error keeps the cached value, else MapLibre.
 */
const CACHE_KEY = 'wtp-map-provider';
const FETCH_TIMEOUT_MS = 8000;

interface MapProviderState {
  /** The admin setting (not yet checked against key / native module availability). */
  setting: MapProviderName;
  /** True once the cache was read; maps wait for it so they do not open twice. */
  ready: boolean;
  load: () => Promise<void>;
}

let loading: Promise<void> | null = null;

export const useMapProviderStore = create<MapProviderState>((set) => ({
  setting: DEFAULT_MAP_PROVIDER,
  ready: false,
  load: () => {
    if (loading) return loading;
    loading = (async () => {
      try {
        const cached = await AsyncStorage.getItem(CACHE_KEY);
        if (cached) set({ setting: parseMapProvider(cached) });
      } catch {
        // No cache: MapLibre until the server answers.
      }
      set({ ready: true });
      try {
        const result = await Promise.race([
          supabase.rpc('get_map_provider'),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('map provider timeout')), FETCH_TIMEOUT_MS)
          ),
        ]);
        if (result.error) throw result.error;
        const next = parseMapProvider(result.data);
        set({ setting: next });
        AsyncStorage.setItem(CACHE_KEY, next).catch(() => {});
      } catch (err) {
        console.warn('Map provider setting unavailable; keeping', err);
      }
    })();
    return loading;
  },
}));
