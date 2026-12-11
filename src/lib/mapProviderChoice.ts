/**
 * PAD-17: which map provider draws the maps. Pure logic (no React Native) so it is
 * unit-tested. The setting comes from system_settings.map_provider (migration 0107).
 */
export type MapProviderName = 'maplibre' | 'google';

export const DEFAULT_MAP_PROVIDER: MapProviderName = 'maplibre';

/** Only the exact value 'google' picks Google Maps; anything else is MapLibre. */
export function parseMapProvider(value: unknown): MapProviderName {
  return typeof value === 'string' && value.trim().toLowerCase() === 'google'
    ? 'google'
    : DEFAULT_MAP_PROVIDER;
}

/**
 * The provider to draw with. Google needs an API key in this build and, on
 * Android, the react-native-maps native module (a dev client or build made
 * after PAD-17). Without either, the app stays on MapLibre.
 */
export function effectiveMapProvider(
  setting: MapProviderName,
  { hasKey, nativeAvailable }: { hasKey: boolean; nativeAvailable: boolean }
): MapProviderName {
  if (setting !== 'google') return 'maplibre';
  return hasKey && nativeAvailable ? 'google' : 'maplibre';
}
