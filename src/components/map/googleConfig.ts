import Constants from 'expo-constants';

/**
 * PAD-17: the Google Maps API key comes from EXPO_PUBLIC_GOOGLE_MAPS_API_KEY (app.config.js
 * also writes it to android.config.googleMaps.apiKey for the native SDK). Never hardcode it.
 */
export function googleMapsApiKey(): string {
  const fromEnv =
    typeof process !== 'undefined' ? process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY : undefined;
  const extra = Constants.expoConfig?.extra as { googleMapsApiKey?: string } | undefined;
  const android = (Constants.expoConfig?.android as any)?.config?.googleMaps?.apiKey as
    string | undefined;
  return (fromEnv || extra?.googleMapsApiKey || android || '').trim();
}
