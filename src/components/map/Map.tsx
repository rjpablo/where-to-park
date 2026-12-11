import React, { forwardRef, useEffect } from 'react';
import { View } from 'react-native';
import { useMapProviderStore } from '../../stores/mapProviderStore';
import { effectiveMapProvider } from '../../lib/mapProviderChoice';
import { MapLibreMap } from './MapLibreMap';
import { googleMapsApiKey } from './googleConfig';
import { googleNativeAvailable } from './googleAvailability';
import type { MapHandle, MapProps } from './types';

/**
 * PAD-17: the one map component the screens use. It draws with MapLibre (default) or
 * Google Maps, chosen by system_settings.map_provider. Both adapters take the same
 * MapProps and expose the same MapHandle, so callers do not know which one is on.
 */
type MapAdapter = React.ForwardRefExoticComponent<MapProps & React.RefAttributes<MapHandle>>;

let googleAdapter: MapAdapter | null | undefined;
function loadGoogleAdapter(): MapAdapter | null {
  if (googleAdapter !== undefined) return googleAdapter;
  try {
    // Loaded only when Google is chosen, so MapLibre-only builds never touch it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    googleAdapter = require('./GoogleMap').GoogleMap as MapAdapter;
  } catch (err) {
    console.warn('Google Maps adapter failed to load; using MapLibre', err);
    googleAdapter = null;
  }
  return googleAdapter;
}

/** A Google map that throws while drawing is replaced by MapLibre for this session. */
let googleFailed = false;

class GoogleFallback extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: googleFailed };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    googleFailed = true;
    console.warn('Google Maps failed; using MapLibre', err);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export const Map = forwardRef<MapHandle, MapProps>(function Map(props, ref) {
  const setting = useMapProviderStore((s) => s.setting);
  const ready = useMapProviderStore((s) => s.ready);
  const load = useMapProviderStore((s) => s.load);
  useEffect(() => {
    void load();
  }, [load]);

  // Wait for the cached setting (a local read) so the map does not open twice.
  if (!ready) return <View style={[{ flex: 1 }, props.style]} />;

  const provider = effectiveMapProvider(setting, {
    hasKey: !!googleMapsApiKey(),
    nativeAvailable: googleNativeAvailable(),
  });
  const Google = provider === 'google' && !googleFailed ? loadGoogleAdapter() : null;
  const fallback = <MapLibreMap key="maplibre" ref={ref} {...props} />;
  if (!Google) return fallback;
  return (
    <GoogleFallback fallback={fallback}>
      <Google key="google" ref={ref} {...props} />
    </GoogleFallback>
  );
});
