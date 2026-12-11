import { Platform, UIManager } from 'react-native';

/**
 * Whether this native build contains react-native-maps. Builds and dev clients made before
 * PAD-17 do not, so the app stays on MapLibre there. On Android react-native-maps registers
 * one view manager, 'AIRMap', which draws Google Maps; iOS uses 'AIRGoogleMap' for Google.
 */
const VIEW_MANAGER = Platform.OS === 'android' ? 'AIRMap' : 'AIRGoogleMap';

export function googleNativeAvailable(): boolean {
  try {
    const ui = UIManager as unknown as {
      hasViewManagerConfig?: (name: string) => boolean;
      getViewManagerConfig?: (name: string) => unknown;
    };
    if (typeof ui.hasViewManagerConfig === 'function') return ui.hasViewManagerConfig(VIEW_MANAGER);
    return !!ui.getViewManagerConfig?.(VIEW_MANAGER);
  } catch {
    return false;
  }
}
