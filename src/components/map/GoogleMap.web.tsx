import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import type { MapHandle, MapProps, MapViewport } from './types';
import { BAGUIO, DEFAULT_MAP_ZOOM } from './style';
import {
  cameraForPlace,
  cameraForPoints,
  cameraOnCenter,
  coordinateOffset,
  NO_INSETS,
  type LngLat,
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
import { pinDataUrl } from './pinCanvas';
import {
  PinClusterer,
  fromGoogleZoom,
  itemsDuringBreakup,
  toGoogleZoom,
  type ClusterFlight,
  type ClusterItem,
} from './googleClusters';
import { CLUSTER_BREAKUP_MS, breakupLngLat, breakupProgress, breakupZoom } from './clusterBreakup';
import { loadGoogleMaps } from './googleLoader.web';
import { MapLibreMap } from './MapLibreMap';

/**
 * PAD-17: Google Maps on web (Maps JavaScript API). Same props and handle as the MapLibre
 * adapter. Pins, clusters and the location puck are DOM elements in one OverlayView, so
 * no Map ID or deprecated Marker class is needed. Zooms outside this file are MapLibre
 * zooms; Google's are one level higher.
 */
type DomItem = { el: HTMLElement; lat: number; lng: number; anchor: 'bottom' | 'center' };

export const GoogleMap = forwardRef<MapHandle, MapProps>(function GoogleMap(props, ref) {
  const [failed, setFailed] = useState(false);
  if (failed) return <MapLibreMap ref={ref} {...props} />;
  return <GoogleMapInner ref={ref} {...props} onFail={() => setFailed(true)} />;
});

type InnerProps = MapProps & { onFail: () => void };

const GoogleMapInner = forwardRef<MapHandle, InnerProps>(function GoogleMapInner(
  {
    region,
    initialZoom = DEFAULT_MAP_ZOOM,
    pins = [],
    onPinPress,
    onMapPress,
    style,
    clusterPins = true,
    overlayInsets = NO_INSETS,
    onViewportChange,
    userLocation,
    onFail,
  },
  ref
) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const gmaps = useRef<any>(null);
  const overlay = useRef<any>(null);
  const domItems = useRef<Map<string, DomItem>>(new Map());
  const [ready, setReady] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(Math.floor(toGoogleZoom(initialZoom)));
  const flightRef = useRef<ClusterFlight | null>(null);
  const flightZoom = useRef(0);
  const flightRaf = useRef(0);
  const [flightTick, setFlightTick] = useState(0);
  const clusterer = useRef(new PinClusterer({ radius: 80, maxZoom: 17 })).current;
  const insetsRef = useRef(overlayInsets);
  insetsRef.current = overlayInsets;
  const onViewportRef = useRef(onViewportChange);
  onViewportRef.current = onViewportChange;
  const onMapPressRef = useRef(onMapPress);
  onMapPressRef.current = onMapPress;
  const onPinPressRef = useRef(onPinPress);
  onPinPressRef.current = onPinPress;
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;
  const programmatic = useRef(0);
  const userIntent = useRef(false);
  const ignoreUntil = useRef(0);

  const size = () => ({
    width: container.current?.clientWidth || 0,
    height: container.current?.clientHeight || 0,
  });

  const readViewport = useCallback((isUserInteraction: boolean): MapViewport | null => {
    const m = map.current;
    const b = m?.getBounds?.();
    const c = m?.getCenter?.();
    if (!m || !b || !c) return null;
    const ne = b.getNorthEast();
    const sw = b.getSouthWest();
    return {
      center: { latitude: c.lat(), longitude: c.lng() },
      zoom: fromGoogleZoom(m.getZoom()),
      bounds: {
        ne: { latitude: ne.lat(), longitude: ne.lng() },
        sw: { latitude: sw.lat(), longitude: sw.lng() },
      },
      isUserInteraction,
    };
  }, []);

  const moveTo = useCallback((center: LngLat, zoom: number) => {
    const m = map.current;
    if (!m) return;
    const c = m.getCenter();
    const same =
      c &&
      Math.abs(c.lat() - center[1]) < 1e-9 &&
      Math.abs(c.lng() - center[0]) < 1e-9 &&
      Math.abs(m.getZoom() - toGoogleZoom(zoom)) < 1e-6;
    if (same) return; // No idle would follow, so do not count it.
    programmatic.current += 1;
    userIntent.current = false;
    m.moveCamera({ center: { lat: center[1], lng: center[0] }, zoom: toGoogleZoom(zoom) });
  }, []);

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    const listeners: any[] = [];
    const domCleanup: (() => void)[] = [];
    loadGoogleMaps()
      .then(async (g) => {
        if (cancelled || !container.current) return;
        await g.importLibrary('maps');
        if (cancelled || !container.current) return;
        gmaps.current = g;
        const start = region
          ? { lat: region.latitude, lng: region.longitude }
          : { lat: BAGUIO.latitude, lng: BAGUIO.longitude };
        const m = new g.Map(container.current, {
          center: start,
          zoom: toGoogleZoom(initialZoom),
          isFractionalZoomEnabled: true,
          disableDefaultUI: true,
          zoomControl: true,
          zoomControlOptions: { position: g.ControlPosition.RIGHT_CENTER },
          clickableIcons: false,
          gestureHandling: 'greedy',
          keyboardShortcuts: false,
          // Like the native map (showsPointsOfInterest false): no shop and landmark icons.
          styles: [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }],
        });
        map.current = m;
        (window as any).__WTP_MAP = m;
        (window as any).__WTP_MAP_PROVIDER = 'google';
        container.current.setAttribute('data-map-provider', 'google');

        // One overlay draws every DOM marker at its projected point.
        class DomOverlay extends g.OverlayView {
          onAdd() {}
          draw() {
            const proj = this.getProjection();
            if (!proj) return;
            domItems.current.forEach((item) => {
              const p = proj.fromLatLngToDivPixel(new g.LatLng(item.lat, item.lng));
              if (!p) return;
              const w = item.el.offsetWidth;
              const h = item.el.offsetHeight;
              item.el.style.left = `${p.x - w / 2}px`;
              item.el.style.top = `${item.anchor === 'bottom' ? p.y - h : p.y - h / 2}px`;
            });
          }
          onRemove() {}
        }
        overlay.current = new DomOverlay();
        overlay.current.setMap(m);

        const arm = () => {
          userIntent.current = true;
          programmatic.current = 0;
        };
        const el = container.current;
        el.addEventListener('pointerdown', arm, true);
        el.addEventListener('wheel', arm, { passive: true, capture: true });
        domCleanup.push(() => {
          el.removeEventListener('pointerdown', arm, true);
          el.removeEventListener('wheel', arm, true);
        });
        listeners.push(m.addListener('dragstart', arm));
        let first = true;
        listeners.push(
          m.addListener('idle', () => {
            const zoom = m.getZoom();
            if (Number.isFinite(zoom)) setZoomLevel(Math.floor(zoom));
            let user = false;
            if (first) first = false;
            else if (programmatic.current > 0) programmatic.current -= 1;
            else user = userIntent.current && Date.now() >= ignoreUntil.current;
            userIntent.current = false;
            const view = readViewport(user);
            if (view) onViewportRef.current?.(view);
            el.setAttribute('data-map-idle', 'true');
            (window as any).__WTP_MAP_IDLE = true;
          })
        );
        listeners.push(
          m.addListener('click', (e: any) => {
            if (!e?.latLng) return;
            onMapPressRef.current?.({ latitude: e.latLng.lat(), longitude: e.latLng.lng() });
          })
        );
        setReady(true);
      })
      .catch((err) => {
        console.warn('Google Maps unavailable; using MapLibre', err);
        if (!cancelled) onFailRef.current();
      });
    // A bad key is reported after load; fall back then too.
    const authCheck = window.setInterval(() => {
      if ((window as any).__WTP_GOOGLE_AUTH_FAILED && !cancelled) {
        window.clearInterval(authCheck);
        onFailRef.current();
      }
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(authCheck);
      listeners.forEach((l) => l?.remove?.());
      domCleanup.forEach((f) => f());
      domItems.current.forEach((i) => i.el.remove());
      domItems.current.clear();
      overlay.current?.setMap(null);
      overlay.current = null;
      map.current = null;
    };
    // Created once; region changes move the camera in a later effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-centre when the caller changes `region`.
  const firstRegion = useRef(true);
  useEffect(() => {
    if (firstRegion.current) {
      firstRegion.current = false;
      return;
    }
    if (region) moveTo([region.longitude, region.latitude], initialZoom);
  }, [region, initialZoom, moveTo]);

  const expandCluster = useCallback(
    (item: Extract<ClusterItem, { kind: 'cluster' }>) => {
      const m = map.current;
      if (!m) return;
      const kids = clusterer.children(item.clusterId);
      const points = kids.map((kid) =>
        kid.kind === 'cluster'
          ? ([kid.coordinate.longitude, kid.coordinate.latitude] as LngLat)
          : ([kid.pin.coordinate.longitude, kid.pin.coordinate.latitude] as LngLat)
      );
      const expansion = Math.max(clusterer.expansionZoom(item.clusterId), 16);
      const framed = cameraForPoints(
        points.length ? points : clusterer.leaves(item.clusterId),
        size(),
        { insets: insetsRef.current, fallbackZoom: expansion }
      );
      if (!framed) return;
      const zoom = breakupZoom(expansion, framed.zoom);
      const center: LngLat =
        framed.zoom >= expansion
          ? framed.center
          : [item.coordinate.longitude, item.coordinate.latitude];
      flightRef.current =
        kids.length > 1
          ? {
              parentKey: item.key,
              parent: item.coordinate,
              pieces: kids,
              started: performance.now(),
              duration: CLUSTER_BREAKUP_MS,
            }
          : null;
      flightZoom.current = Math.floor(toGoogleZoom(zoom));
      const start = m.getCenter();
      const startZoom = m.getZoom() ?? toGoogleZoom(zoom);
      const targetZoom = toGoogleZoom(zoom);
      const started = performance.now();
      ignoreUntil.current = Date.now() + CLUSTER_BREAKUP_MS + 500;
      userIntent.current = false;
      if (flightRaf.current) cancelAnimationFrame(flightRaf.current);
      const step = (now: number) => {
        const p = breakupProgress(now - started);
        const at = breakupLngLat([start.lng(), start.lat()], center, p);
        m.moveCamera({
          center: { lng: at[0], lat: at[1] },
          zoom: startZoom + (targetZoom - startZoom) * p,
        });
        setFlightTick(now);
        if (p < 1) flightRaf.current = requestAnimationFrame(step);
      };
      flightRaf.current = requestAnimationFrame(step);
    },
    [clusterer]
  );

  // Pins, clusters, and the puck as DOM elements.
  useEffect(() => {
    const g = gmaps.current;
    const ov = overlay.current;
    if (!ready || !g || !ov) return;
    const pane: HTMLElement | undefined = ov.getPanes?.()?.overlayMouseTarget;
    if (!pane) return;
    clusterer.load(pins, clusterPins);
    if (flightRef.current && zoomLevel >= flightZoom.current) flightRef.current = null;
    const base: ClusterItem[] = clusterer.items(zoomLevel);
    const items: ClusterItem[] = flightRef.current
      ? itemsDuringBreakup(base, flightRef.current, Date.now())
      : base;
    const next = new Map<string, DomItem>();

    const make = (key: string, build: () => HTMLElement, onClick?: () => void) => {
      const old = domItems.current.get(key);
      if (old) {
        domItems.current.delete(key);
        old.el.remove();
      }
      const el = build();
      el.style.position = 'absolute';
      if (onClick) {
        el.style.cursor = 'pointer';
        g.OverlayView.preventMapHitsAndGesturesFrom(el);
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onClick();
        });
      } else {
        el.style.pointerEvents = 'none';
      }
      pane.appendChild(el);
      return el;
    };

    if (userLocation) {
      const el = make('user-location', () => {
        const d = document.createElement('div');
        d.setAttribute('data-testid', 'user-location-puck');
        d.style.cssText = `width:36px;height:36px;border-radius:18px;background:${USER_PUCK.halo}2e;display:flex;align-items:center;justify-content:center`;
        const dot = document.createElement('div');
        dot.style.cssText = `width:14px;height:14px;border-radius:10px;background:${USER_PUCK.dot};border:3px solid ${USER_PUCK.ring};box-shadow:0 1px 3px rgba(0,0,0,.3)`;
        d.appendChild(dot);
        return d;
      });
      next.set('user-location', {
        el,
        lat: userLocation.coordinate.latitude,
        lng: userLocation.coordinate.longitude,
        anchor: 'center',
      });
    }
    for (const item of items) {
      if (item.kind === 'cluster') {
        const el = make(
          item.key,
          () => {
            const d = document.createElement('div');
            d.setAttribute('data-testid', 'map-cluster');
            d.style.cssText =
              'width:40px;height:40px;border-radius:20px;background:rgba(37,99,235,.9);color:#fff;font:700 12px sans-serif;display:flex;align-items:center;justify-content:center';
            d.textContent = String(item.slots);
            return d;
          },
          () => expandCluster(item)
        );
        next.set(item.key, {
          el,
          lat: item.coordinate.latitude,
          lng: item.coordinate.longitude,
          anchor: 'center',
        });
      } else {
        const { pin } = item;
        const el = make(
          item.key,
          () => {
            const d = document.createElement('div');
            d.setAttribute('data-testid', 'map-pin');
            d.setAttribute('data-location-id', pin.id);
            d.title = pin.title;
            d.style.cssText = `width:${PIN_WIDTH}px;height:${PIN_HEIGHT}px;background:url(${pinDataUrl(
              pinImageName(pin)
            )}) center/contain no-repeat`;
            const label = document.createElement('div');
            label.style.cssText = `position:absolute;left:0;right:0;top:${PIN_CENTER_Y - 7}px;line-height:14px;text-align:center;color:#fff;font:700 ${PIN_LABEL_SIZE}px sans-serif`;
            label.textContent = pinLabelText(pin);
            d.appendChild(label);
            return d;
          },
          () => onPinPressRef.current?.(pin.id)
        );
        next.set(item.key, {
          el,
          lat: pin.coordinate.latitude,
          lng: pin.coordinate.longitude,
          anchor: 'bottom',
        });
      }
    }
    domItems.current.forEach((i) => i.el.remove());
    domItems.current = next;
    ov.draw();
    if (container.current) {
      container.current.setAttribute('data-pin-count', String(pins.length));
      container.current.setAttribute('data-cluster', clusterPins ? 'true' : 'false');
    }
    (window as any).__WTP_PIN_COUNT = pins.length;
  }, [ready, pins, clusterPins, zoomLevel, userLocation, clusterer, expandCluster, flightTick]);

  useImperativeHandle(ref, () => ({
    focus: (target, options) => {
      const camera = options?.atCenter
        ? cameraOnCenter(target, size())
        : cameraForPlace(target, size(), insetsRef.current);
      if (camera) moveTo(camera.center, camera.zoom);
    },
    nudge: (dyPx: number) => {
      const m = map.current;
      const c = m?.getCenter?.();
      if (!m || !c || !dyPx) return;
      const zoom = fromGoogleZoom(m.getZoom());
      const next = coordinateOffset({ latitude: c.lat(), longitude: c.lng() }, zoom, 0, dyPx);
      moveTo([next.longitude, next.latitude], zoom);
    },
    settle: () => {
      userIntent.current = false;
      ignoreUntil.current = Date.now() + 500;
    },
    readViewport: () => readViewport(false),
  }));

  return (
    <View style={[styles.container, style]}>
      <div ref={container} style={styles.map as any} data-map-provider="google" />
    </View>
  );
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { width: '100%', height: '100%' },
});
