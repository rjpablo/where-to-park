import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
// MapLibre React Native v11 (New Architecture only; MapLibre GL JS-style API).
import {
  Camera,
  GeoJSONSource,
  Images,
  Layer,
  Map as MLMap,
  UserLocation,
  type CameraRef,
  type GeoJSONSourceRef,
  type MapRef,
} from '@maplibre/maplibre-react-native';
import { MapHandle, MapProps, MapViewport } from './types';
import { DEFAULT_MAP_ZOOM, MAP_LABEL_FONT, MAP_STYLE_URL, mapCenter } from './style';
import {
  cameraForPlace,
  cameraForPoints,
  cameraOnCenter,
  coordinateOffset,
  NO_INSETS,
  type LngLat,
} from './camera';
import {
  CLUSTER_BREAKUP_MS,
  breakupFrame,
  breakupPieces,
  breakupProgress,
  breakupZoom,
  leafIds,
} from './clusterBreakup';
import {
  CLUSTER_LABEL_EXPRESSION,
  CLUSTER_PROPERTIES,
  PIN_IMAGE_EXPRESSION,
  PIN_LABEL_OFFSET,
  PIN_LABEL_SIZE,
  USER_PUCK,
} from './pins';

/** v11 bounds are [west, south, east, north]. */
function viewportFrom(
  center: [number, number] | number[],
  zoom: number,
  bounds: [number, number, number, number] | number[],
  isUserInteraction: boolean
): MapViewport {
  const [lng, lat] = center;
  const [west, south, east, north] = bounds;
  return {
    center: { latitude: lat, longitude: lng },
    zoom,
    bounds: {
      ne: { latitude: north, longitude: east },
      sw: { latitude: south, longitude: west },
    },
    isUserInteraction,
  };
}

const PIN_IMAGES = {
  'pin-open': require('../../../assets/map/pin-open.png'),
  'pin-full': require('../../../assets/map/pin-full.png'),
  'pin-stale': require('../../../assets/map/pin-stale.png'),
};

export const MapLibreMap = forwardRef<MapHandle, MapProps>(function MapLibreMap(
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
  const centerCoordinate = useMemo(() => mapCenter(region), [region]);
  const mapViewRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const sourceRef = useRef<GeoJSONSourceRef>(null);
  const breakupRaf = useRef(0);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [breakup, setBreakup] = useState<GeoJSON.FeatureCollection | null>(null);
  const hidden = useMemo(() => new Set(hiddenIds), [hiddenIds]);
  const sizeRef = useRef({ width: 0, height: 0 });
  const insetsRef = useRef(overlayInsets);
  insetsRef.current = overlayInsets;
  const firstRegion = useRef(true);
  const cameraState = useRef<{
    center: { latitude: number; longitude: number };
    zoom: number;
  } | null>(
    region
      ? { center: { latitude: region.latitude, longitude: region.longitude }, zoom: initialZoom }
      : null
  );
  // Camera commands we issued. Their region events must not rewind a newer nudge.
  const ownMoves = useRef(0);
  // Parking search: inertia still in flight must not look like a new pan.
  const ignoreUncommandedUntil = useRef(0);
  const viewportRef = useRef<MapViewport | null>(null);

  const rememberCamera = useCallback((center: number[], zoom: number) => {
    const [lng, lat] = center;
    if (lng == null || lat == null || !Number.isFinite(zoom)) return;
    cameraState.current = { center: { latitude: lat, longitude: lng }, zoom };
  }, []);

  const commandCamera = useCallback(
    (
      center: [number, number],
      zoom: number,
      move: (center: [number, number], zoom: number) => void
    ) => {
      rememberCamera(center, zoom);
      ownMoves.current += 1;
      move(center, zoom);
    },
    [rememberCamera]
  );

  // Re-centre when the caller changes `region` (the camera is otherwise
  // uncontrolled so user pans and cluster zooms are not snapped back).
  useEffect(() => {
    if (firstRegion.current) {
      firstRegion.current = false;
      return;
    }
    commandCamera(centerCoordinate, initialZoom, (center, zoom) => {
      cameraRef.current?.flyTo({ center, zoom, duration: 1000 });
    });
  }, [centerCoordinate, initialZoom, commandCamera]);

  useImperativeHandle(ref, () => ({
    focus: (target, options) => {
      const camera = options?.atCenter
        ? cameraOnCenter(target, sizeRef.current)
        : cameraForPlace(target, sizeRef.current, insetsRef.current);
      if (!camera) return;
      commandCamera(camera.center, camera.zoom, (center, zoom) => {
        cameraRef.current?.flyTo({ center, zoom, duration: 1200 });
      });
    },
    nudge: (dyPx: number) => {
      const current = cameraState.current;
      if (!current || !dyPx) return;
      const next = coordinateOffset(current.center, current.zoom, 0, dyPx);
      commandCamera([next.longitude, next.latitude], current.zoom, (center, zoom) => {
        cameraRef.current?.jumpTo({ center, zoom });
      });
    },
    settle: () => {
      // Inertia after the finger lifts still emits a region event. Ignore it.
      ignoreUncommandedUntil.current = Date.now() + 500;
    },
    readViewport: () => {
      const view = viewportRef.current;
      const cam = cameraState.current;
      if (!view) return null;
      if (!cam) return view;
      return { ...view, center: cam.center, zoom: cam.zoom };
    },
  }));

  const userShape = useMemo(
    () =>
      userLocation
        ? {
            type: 'Feature' as const,
            properties: {},
            geometry: {
              type: 'Point' as const,
              coordinates: [userLocation.coordinate.longitude, userLocation.coordinate.latitude],
            },
          }
        : null,
    [userLocation]
  );

  const expandCluster = async (feature: GeoJSON.Feature) => {
    const source = sourceRef.current;
    if (!source) return;
    try {
      const count = Number(feature.properties?.point_count) || 100;
      // v11 cluster methods take the cluster_id, not the feature.
      const clusterId = Number(feature.properties?.cluster_id);
      if (!Number.isFinite(clusterId)) return;
      const raw = (feature.geometry as GeoJSON.Point | undefined)?.coordinates;
      if (!raw) return;
      const parent: LngLat = [Number(raw[0]), Number(raw[1])];
      const [children, leaves, expansionZoom] = await Promise.all([
        source.getClusterChildren(clusterId),
        source.getClusterLeaves(clusterId, count, 0),
        source.getClusterExpansionZoom(clusterId).catch(() => DEFAULT_MAP_ZOOM + 2),
      ]);
      const pieces = breakupPieces(children);
      const points = pieces.map((piece) => piece.to);
      const expansion = Math.max(expansionZoom, 16);
      const framed = cameraForPoints(points.length ? points : [parent], sizeRef.current, {
        insets: insetsRef.current,
        fallbackZoom: expansion,
      });
      if (!framed) return;
      const zoom = breakupZoom(expansion, framed.zoom);
      const center = framed.zoom >= expansion ? framed.center : parent;
      cancelAnimationFrame(breakupRaf.current);
      setHiddenIds(leafIds(leaves));
      const started = Date.now();
      const step = () => {
        const progress = breakupProgress(Date.now() - started);
        setBreakup({
          type: 'FeatureCollection',
          features: breakupFrame(parent, pieces, progress),
        });
        if (progress < 1) {
          breakupRaf.current = requestAnimationFrame(step);
          return;
        }
        setHiddenIds([]);
        setBreakup(null);
      };
      breakupRaf.current = requestAnimationFrame(step);
      commandCamera(center, zoom, (nextCenter, nextZoom) => {
        cameraRef.current?.easeTo({ center: nextCenter, zoom: nextZoom, duration: CLUSTER_BREAKUP_MS });
      });
    } catch (err) {
      console.warn('Cluster expansion failed', err);
    }
  };

  useEffect(() => () => cancelAnimationFrame(breakupRaf.current), []);

  const pinFeatures = useMemo(
    () =>
      pins.filter((pin) => !hidden.has(pin.id)).map((pin) => ({
        type: 'Feature' as const,
        id: pin.id,
        geometry: {
          type: 'Point' as const,
          coordinates: [pin.coordinate.longitude, pin.coordinate.latitude],
        },
        properties: {
          id: pin.id,
          availableCount: pin.availableCount,
          trackedSlots: pin.availableSlots ?? Math.max(0, pin.availableCount || 0),
          untracked: pin.untracked ? 1 : 0,
          // '' = a plain pin with no number (rj t140u).
          pinLabel: pin.pinLabel ?? String(pin.availableCount),
          isStale: pin.isStale,
          isFull: pin.isFull,
          title: pin.title,
        },
      })),
    [pins, hidden]
  );

  const pinGeoJSON = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: pinFeatures,
    }),
    [pinFeatures]
  );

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
      <MLMap
        ref={mapViewRef}
        style={styles.map}
        mapStyle={MAP_STYLE_URL}
        compass
        logo={false}
        attribution={false}
        onDidFinishLoadingMap={async () => {
          // Report the first viewport so callers know the visible area at start.
          const view = mapViewRef.current;
          if (!view || !onViewportChange) return;
          try {
            const [bounds, center, zoom] = await Promise.all([
              view.getBounds(),
              view.getCenter(),
              view.getZoom(),
            ]);
            if (ownMoves.current === 0) rememberCamera(center, zoom);
            const next = viewportFrom(center, zoom, bounds, false);
            viewportRef.current = next;
            onViewportChange(next);
          } catch (err) {
            console.warn('Initial viewport unavailable', err);
          }
        }}
        onRegionDidChange={(event) => {
          if (!onViewportChange) return;
          const { center, zoom, bounds } = event.nativeEvent;
          if (!center || !bounds) return;
          // Our own jump/fly/ease already stored the destination. A late event
          // for an earlier move must not rewind it, or look like a user pan.
          const [lng, lat] = center;
          const commanded = cameraState.current;
          const closeToCommand =
            !!commanded &&
            Math.abs(commanded.center.latitude - lat) < 1e-4 &&
            Math.abs(commanded.center.longitude - lng) < 1e-4 &&
            Math.abs(commanded.zoom - zoom) < 0.05;
          const changed =
            !commanded ||
            Math.abs(commanded.center.latitude - lat) > 1e-7 ||
            Math.abs(commanded.center.longitude - lng) > 1e-7 ||
            Math.abs(commanded.zoom - zoom) > 0.01;
          // A jump we issued, including one that lands a hair off the request.
          const ownMove = ownMoves.current > 0 && closeToCommand;
          const finishingGesture = Date.now() < ignoreUncommandedUntil.current;
          if (ownMove) ownMoves.current -= 1;
          else {
            ownMoves.current = 0;
            rememberCamera(center, zoom);
          }
          const next = viewportFrom(center, zoom, bounds, changed && !ownMove && !finishingGesture);
          viewportRef.current = next;
          onViewportChange(next);
        }}
        onPress={(event) => {
          const [longitude, latitude] = event.nativeEvent.lngLat || [];
          if (longitude == null || latitude == null || !onMapPress) return;
          onMapPress({ longitude, latitude });
        }}
      >
        <Camera
          ref={cameraRef}
          initialViewState={{ center: centerCoordinate, zoom: initialZoom }}
        />

        <Images images={PIN_IMAGES} />

        {showsUserLocation && !userShape && <UserLocation />}

        {userShape && (
          <GeoJSONSource id="user-location" data={userShape}>
            <Layer
              type="circle"
              id="user-location-halo"
              paint={{
                'circle-radius': 18,
                'circle-color': USER_PUCK.halo,
                'circle-opacity': 0.18,
              }}
            />
            <Layer
              type="circle"
              id="user-location-dot"
              paint={{
                'circle-radius': 7,
                'circle-color': USER_PUCK.dot,
                'circle-stroke-color': USER_PUCK.ring,
                'circle-stroke-width': 3,
              }}
            />
          </GeoJSONSource>
        )}

        {pinGeoJSON.features.length > 0 && (
          <GeoJSONSource
            ref={sourceRef}
            id="location-pins"
            data={pinGeoJSON}
            cluster={clusterPins}
            clusterProperties={CLUSTER_PROPERTIES as any}
            clusterRadius={50}
            clusterMaxZoom={14}
            // Was { width: 44, height: 72 } (centred) in v10; v11 takes padding.
            hitbox={{ top: 36, right: 22, bottom: 36, left: 22 }}
            onPress={(event) => {
              // v11 bubbles source presses up to the Map's onPress: a pin tap must
              // not also count as a tap on the map.
              event.stopPropagation();
              const feature = event.nativeEvent.features?.[0];
              if (!feature) return;
              if (feature.properties?.cluster || feature.properties?.point_count) {
                expandCluster(feature);
                return;
              }
              const locationId = feature.properties?.id;
              if (locationId) onPinPress?.(String(locationId));
            }}
          >
            <Layer
              type="circle"
              id="cluster-circle"
              filter={['has', 'point_count']}
              paint={{
                'circle-color': '#2563eb',
                'circle-radius': 20,
                'circle-opacity': 0.9,
              }}
            />

            <Layer
              type="symbol"
              id="cluster-count"
              filter={['has', 'point_count']}
              layout={{
                'text-field': CLUSTER_LABEL_EXPRESSION as any,
                'text-size': 12,
                'text-font': MAP_LABEL_FONT,
                'text-allow-overlap': true,
              }}
              paint={{ 'text-color': '#ffffff' }}
            />

            {/* Single listings: teardrop pin whose tip marks the exact entrance. */}
            <Layer
              type="symbol"
              id="pin-marker"
              filter={['!', ['has', 'point_count']]}
              layout={{
                'icon-image': PIN_IMAGE_EXPRESSION as any,
                'icon-anchor': 'bottom',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'text-field': ['get', 'pinLabel'],
                'text-size': PIN_LABEL_SIZE,
                'text-font': MAP_LABEL_FONT,
                'text-offset': PIN_LABEL_OFFSET,
                'text-allow-overlap': true,
                'text-ignore-placement': true,
              }}
              paint={{ 'text-color': '#ffffff' }}
            />
          </GeoJSONSource>
        )}
        {breakup ? (
          <GeoJSONSource id="cluster-breakup" data={breakup}>
            <Layer
              type="circle"
              id="breakup-circle"
              filter={['==', ['get', 'piece'], 'cluster']}
              paint={{ 'circle-color': '#2563eb', 'circle-radius': 20, 'circle-opacity': 0.9 }}
            />
            <Layer
              type="symbol"
              id="breakup-count"
              filter={['==', ['get', 'piece'], 'cluster']}
              layout={{
                'text-field': CLUSTER_LABEL_EXPRESSION as any,
                'text-size': 12,
                'text-font': MAP_LABEL_FONT,
                'text-allow-overlap': true,
              }}
              paint={{ 'text-color': '#ffffff' }}
            />
            <Layer
              type="symbol"
              id="breakup-pin"
              filter={['==', ['get', 'piece'], 'pin']}
              layout={{
                'icon-image': PIN_IMAGE_EXPRESSION as any,
                'icon-anchor': 'bottom',
                'icon-allow-overlap': true,
                'icon-ignore-placement': true,
                'text-field': ['get', 'pinLabel'],
                'text-size': PIN_LABEL_SIZE,
                'text-font': MAP_LABEL_FONT,
                'text-offset': PIN_LABEL_OFFSET,
                'text-allow-overlap': true,
                'text-ignore-placement': true,
              }}
              paint={{ 'text-color': '#ffffff' }}
            />
          </GeoJSONSource>
        ) : null}
      </MLMap>
    </View>
  );
});

const styles = StyleSheet.create({
  map: {
    flex: 1,
  },
});
