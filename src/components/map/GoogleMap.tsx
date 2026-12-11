import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Image, LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type Details, type Region } from 'react-native-maps';
import type { MapHandle, MapProps, MapViewport } from './types';
import { DEFAULT_MAP_ZOOM, mapCenter } from './style';
import {
  cameraForPlace,
  cameraForPoints,
  cameraOnCenter,
  coordinateOffset,
  NO_INSETS,
} from './camera';
import {
  PIN_CENTER_Y,
  PIN_HEIGHT,
  PIN_LABEL_SIZE,
  PIN_WIDTH,
  USER_PUCK,
  pinImageName,
  pinLabelText,
} from './pins';
import { PinClusterer, fromGoogleZoom, toGoogleZoom, type ClusterItem } from './googleClusters';

/**
 * PAD-17: Google Maps on Android (react-native-maps, PROVIDER_GOOGLE). Same props and
 * handle as the MapLibre adapter. Zooms in and out of this file are MapLibre zooms;
 * Google's are one level higher (see googleClusters.ts).
 */
const PIN_IMAGES = {
  'pin-open': require('../../../assets/map/pin-open.png'),
  'pin-full': require('../../../assets/map/pin-full.png'),
  'pin-stale': require('../../../assets/map/pin-stale.png'),
};

type Cam = { center: { latitude: number; longitude: number }; zoom: number };

export const GoogleMap = forwardRef<MapHandle, MapProps>(function GoogleMap(
  {
    region,
    initialZoom = DEFAULT_MAP_ZOOM,
    pins = [],
    onPinPress,
    onMapPress,
    style,
    showsUserLocation = true,
    clusterPins = true,
    overlayInsets = NO_INSETS,
    onViewportChange,
    userLocation,
  },
  ref
) {
  const mapRef = useRef<MapView>(null);
  const sizeRef = useRef({ width: 0, height: 0 });
  const insetsRef = useRef(overlayInsets);
  insetsRef.current = overlayInsets;
  const [lng0, lat0] = mapCenter(region);
  const initialCamera = useRef({
    center: { latitude: lat0, longitude: lng0 },
    zoom: toGoogleZoom(initialZoom),
    heading: 0,
    pitch: 0,
  }).current;
  const cameraState = useRef<Cam>({ center: initialCamera.center, zoom: initialZoom });
  const viewportRef = useRef<MapViewport | null>(null);
  const ownMoves = useRef(0);
  const ignoreUntil = useRef(0);
  const firstRegion = useRef(true);
  const [googleZoom, setGoogleZoom] = useState(Math.floor(toGoogleZoom(initialZoom)));
  // Custom marker views are drawn once into a bitmap; redraw briefly after changes.
  const [tracks, setTracks] = useState(true);

  const clusterer = useMemo(() => new PinClusterer({ radius: 60, maxZoom: 15 }), []);
  const items = useMemo<ClusterItem[]>(() => {
    clusterer.load(pins, clusterPins);
    return clusterer.items(googleZoom);
  }, [clusterer, pins, clusterPins, googleZoom]);

  useEffect(() => {
    setTracks(true);
    const t = setTimeout(() => setTracks(false), 800);
    return () => clearTimeout(t);
  }, [items, userLocation]);

  const move = useCallback((center: [number, number], zoom: number, duration: number) => {
    cameraState.current = { center: { latitude: center[1], longitude: center[0] }, zoom };
    ownMoves.current += 1;
    const camera = {
      center: { latitude: center[1], longitude: center[0] },
      zoom: toGoogleZoom(zoom),
    };
    if (duration > 0) mapRef.current?.animateCamera(camera, { duration });
    else mapRef.current?.setCamera(camera);
  }, []);

  useEffect(() => {
    if (firstRegion.current) {
      firstRegion.current = false;
      return;
    }
    if (!region) return;
    move([region.longitude, region.latitude], initialZoom, 1000);
  }, [region, initialZoom, move]);

  useImperativeHandle(ref, () => ({
    focus: (target, options) => {
      const camera = options?.atCenter
        ? cameraOnCenter(target, sizeRef.current)
        : cameraForPlace(target, sizeRef.current, insetsRef.current);
      if (camera) move(camera.center, camera.zoom, 1200);
    },
    nudge: (dyPx: number) => {
      const current = cameraState.current;
      if (!current || !dyPx) return;
      const next = coordinateOffset(current.center, current.zoom, 0, dyPx);
      move([next.longitude, next.latitude], current.zoom, 0);
    },
    settle: () => {
      ignoreUntil.current = Date.now() + 500;
    },
    readViewport: () => {
      const view = viewportRef.current;
      if (!view) return null;
      return { ...view, center: cameraState.current.center, zoom: cameraState.current.zoom };
    },
  }));

  const report = useCallback(
    async (fromRegion: Region | null, details: Details | undefined, initial: boolean) => {
      const map = mapRef.current;
      if (!map) return;
      let zoom: number | null = null;
      let center = fromRegion
        ? { latitude: fromRegion.latitude, longitude: fromRegion.longitude }
        : cameraState.current.center;
      let bounds: MapViewport['bounds'] | null = null;
      try {
        const [cam, box] = await Promise.all([map.getCamera(), map.getMapBoundaries()]);
        if (cam?.zoom != null) zoom = fromGoogleZoom(cam.zoom);
        if (cam?.center) center = cam.center;
        bounds = {
          ne: { latitude: box.northEast.latitude, longitude: box.northEast.longitude },
          sw: { latitude: box.southWest.latitude, longitude: box.southWest.longitude },
        };
      } catch {
        if (fromRegion) {
          bounds = {
            ne: {
              latitude: fromRegion.latitude + fromRegion.latitudeDelta / 2,
              longitude: fromRegion.longitude + fromRegion.longitudeDelta / 2,
            },
            sw: {
              latitude: fromRegion.latitude - fromRegion.latitudeDelta / 2,
              longitude: fromRegion.longitude - fromRegion.longitudeDelta / 2,
            },
          };
          const w = sizeRef.current.width || 360;
          zoom = fromGoogleZoom(
            Math.log2((360 * (w / 256)) / Math.max(1e-9, fromRegion.longitudeDelta))
          );
        }
      }
      if (zoom == null || !bounds) return;
      setGoogleZoom(Math.floor(toGoogleZoom(zoom)));

      const commanded = cameraState.current;
      const closeToCommand =
        Math.abs(commanded.center.latitude - center.latitude) < 1e-4 &&
        Math.abs(commanded.center.longitude - center.longitude) < 1e-4 &&
        Math.abs(commanded.zoom - zoom) < 0.05;
      const ownMove = !initial && ownMoves.current > 0 && closeToCommand && !details?.isGesture;
      if (ownMove) ownMoves.current -= 1;
      else {
        if (!initial) ownMoves.current = 0;
        cameraState.current = { center, zoom };
      }
      const changed =
        Math.abs(commanded.center.latitude - center.latitude) > 1e-7 ||
        Math.abs(commanded.center.longitude - center.longitude) > 1e-7 ||
        Math.abs(commanded.zoom - zoom) > 0.01;
      // Google reports gestures itself; without that flag, an uncommanded change is the user.
      const gesture = details?.isGesture ?? (changed && !ownMove);
      const user = !initial && !ownMove && gesture && Date.now() >= ignoreUntil.current;
      const next: MapViewport = { center, zoom, bounds, isUserInteraction: user };
      viewportRef.current = next;
      onViewportChange?.(next);
    },
    [onViewportChange]
  );

  const expandCluster = (clusterId: number) => {
    const points = clusterer.leaves(clusterId);
    const camera = cameraForPoints(points, sizeRef.current, {
      insets: insetsRef.current,
      fallbackZoom: Math.max(clusterer.expansionZoom(clusterId), 16),
    });
    if (camera) move(camera.center, camera.zoom, 600);
  };

  return (
    <View
      style={[styles.map, style]}
      onLayout={(e: LayoutChangeEvent) => {
        sizeRef.current = {
          width: e.nativeEvent.layout.width,
          height: e.nativeEvent.layout.height,
        };
      }}
    >
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={styles.map}
        initialCamera={initialCamera}
        showsUserLocation={showsUserLocation && !userLocation}
        showsMyLocationButton={false}
        showsCompass
        toolbarEnabled={false}
        showsPointsOfInterest={false}
        moveOnMarkerPress={false}
        onMapReady={() => void report(null, undefined, true)}
        onRegionChangeComplete={(r, details) => void report(r, details, false)}
        onPress={(e) => {
          if (e.nativeEvent.action === 'marker-press') return;
          const c = e.nativeEvent.coordinate;
          if (c && onMapPress) onMapPress({ latitude: c.latitude, longitude: c.longitude });
        }}
      >
        {userLocation ? (
          <Marker
            key="user-location"
            coordinate={userLocation.coordinate}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={tracks}
            tappable={false}
            zIndex={1}
          >
            <View style={styles.puckHalo}>
              <View style={styles.puckDot} />
            </View>
          </Marker>
        ) : null}
        {items.map((item) =>
          item.kind === 'cluster' ? (
            <Marker
              key={item.key}
              coordinate={item.coordinate}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={tracks}
              zIndex={2}
              onPress={(e) => {
                e.stopPropagation?.();
                expandCluster(item.clusterId);
              }}
            >
              <View style={styles.cluster}>
                <Text style={styles.clusterText}>{String(item.slots)}</Text>
              </View>
            </Marker>
          ) : (
            <Marker
              key={item.key}
              coordinate={item.pin.coordinate}
              anchor={{ x: 0.5, y: 1 }}
              tracksViewChanges={tracks}
              zIndex={3}
              onPress={(e) => {
                e.stopPropagation?.();
                onPinPress?.(item.pin.id);
              }}
            >
              <View style={styles.pin}>
                <Image
                  source={PIN_IMAGES[pinImageName(item.pin) as keyof typeof PIN_IMAGES]}
                  style={styles.pinImage}
                />
                <Text style={styles.pinText} numberOfLines={1}>
                  {pinLabelText(item.pin)}
                </Text>
              </View>
            </Marker>
          )
        )}
      </MapView>
    </View>
  );
});

const styles = StyleSheet.create({
  map: { flex: 1 },
  pin: { width: PIN_WIDTH, height: PIN_HEIGHT },
  pinImage: { width: PIN_WIDTH, height: PIN_HEIGHT },
  pinText: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: PIN_CENTER_Y - 7,
    lineHeight: 14,
    textAlign: 'center',
    color: '#ffffff',
    fontSize: PIN_LABEL_SIZE,
    fontWeight: '700',
  },
  cluster: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(37,99,235,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clusterText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  puckHalo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: `${USER_PUCK.halo}2e`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  puckDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: USER_PUCK.dot,
    borderWidth: 3,
    borderColor: USER_PUCK.ring,
  },
});
