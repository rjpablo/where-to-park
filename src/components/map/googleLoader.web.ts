import { googleMapsApiKey } from './googleConfig';

/**
 * PAD-17: loads the Google Maps JavaScript API once (web). Rejects without a key or when
 * the script fails, so the map can fall back to MapLibre.
 */
let loading: Promise<any> | null = null;

export function loadGoogleMaps(): Promise<any> {
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const w = window as any;
    if (w.google?.maps?.importLibrary) {
      resolve(w.google.maps);
      return;
    }
    const key = googleMapsApiKey();
    if (!key) {
      reject(new Error('No Google Maps API key'));
      return;
    }
    const callback = '__wtpGoogleMapsReady';
    w[callback] = () => resolve(w.google.maps);
    // Google calls this on a bad or unauthorised key.
    w.gm_authFailure = () => {
      w.__WTP_GOOGLE_AUTH_FAILED = true;
      reject(new Error('Google Maps rejected the API key'));
    };
    const script = document.createElement('script');
    script.src =
      'https://maps.googleapis.com/maps/api/js?key=' +
      encodeURIComponent(key) +
      '&v=weekly&loading=async&callback=' +
      callback;
    script.async = true;
    script.onerror = () => reject(new Error('Google Maps script failed to load'));
    document.head.appendChild(script);
  }).catch((err) => {
    loading = null;
    throw err;
  });
  return loading;
}
