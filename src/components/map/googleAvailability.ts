import { UIManager } from 'react-native';

/**
 * Whether this native build contains react-native-maps' Google map view. Builds and dev
 * clients made before PAD-17 do not, so the app stays on MapLibre there.
 */
export function googleNativeAvailable(): boolean {
  try {
    const ui = UIManager as unknown as {
      hasViewManagerConfig?: (name: string) => boolean;
      getViewManagerConfig?: (name: string) => unknown;
    };
    if (typeof ui.hasViewManagerConfig === 'function')
      return ui.hasViewManagerConfig('AIRGoogleMap');
    return !!ui.getViewManagerConfig?.('AIRGoogleMap');
  } catch {
    return false;
  }
}
