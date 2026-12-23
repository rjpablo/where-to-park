import { Linking, Platform } from 'react-native';
import { googleMapsUrl, navigationUrl, type NavApp, type NavTarget } from './navigation';
import { notePendingSpotCheck } from './spotCheckStorage';

/**
 * Open turn-by-turn directions in the chosen map app (Profile → preferred_nav_app;
 * phone default for guests). Shared by the details page and the results rows.
 * A successful open remembers the listing so the app can ask whether they got a
 * spot when it is opened again.
 */
export async function openNavigation(app: NavApp, target: NavTarget): Promise<void> {
  const noted = () => {
    if (target.locationId) notePendingSpotCheck(target.locationId, target.name);
  };
  try {
    await Linking.openURL(navigationUrl(app, target, Platform.OS));
    noted();
  } catch {
    // No app handles geo: (or the chosen app is missing): use Google Maps on the web.
    Linking.openURL(googleMapsUrl(target))
      .then(noted)
      .catch(() => {});
  }
}
