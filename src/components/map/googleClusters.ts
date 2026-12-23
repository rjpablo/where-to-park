/**
 * PAD-17: pin clustering and zoom for the Google Maps adapters (Google has no GeoJSON
 * cluster layer like MapLibre). Pure, so it is unit-tested.
 *
 * The app's zoom numbers (DEFAULT_MAP_ZOOM, RECENTER_ZOOM, camera.ts) are MapLibre zooms
 * (512px tiles). Google uses 256px tiles, so the same view is one zoom level higher.
 */
import Supercluster from 'supercluster';
import type { Coordinate, LocationPin } from './types';
import type { LngLat } from './camera';

/** Same total as combinedSpotLabel in availability.ts. Kept here so this module stays free of that import. */
function clusterLabel(tracked: number, untracked: number): { slots: number; more: boolean; label: string } {
  const extra = untracked > 0 ? untracked - 1 : 0;
  const slots = tracked + extra;
  const more = untracked > 0;
  return { slots, more, label: more ? `${slots}+` : String(slots) };
}

export function toGoogleZoom(zoom: number): number {
  return zoom + 1;
}

export function fromGoogleZoom(zoom: number): number {
  return zoom - 1;
}

export type ClusterItem =
  | { kind: 'pin'; key: string; pin: LocationPin }
  | {
      kind: 'cluster';
      key: string;
      clusterId: number;
      coordinate: Coordinate;
      /** Listings in the cluster. */
      count: number;
      /** Free spots after the untracked adjustment (the number in the label). */
      slots: number;
      /** True when at least one listing in the cluster does not track spots. */
      more: boolean;
      /** Text drawn on the cluster, e.g. "6+". */
      label: string;
    };

type PinProps = { id: string; tracked: number; untracked: number };
type ClusterProps = { tracked: number; untracked: number };

export class PinClusterer {
  private index: Supercluster<PinProps, ClusterProps>;
  private byId = new Map<string, LocationPin>();
  private clustering = true;
  private readonly maxZoom: number;

  /** `maxZoom` and `radius` are in Google zoom levels / supercluster units. */
  constructor({ radius = 60, maxZoom = 15 }: { radius?: number; maxZoom?: number } = {}) {
    this.maxZoom = maxZoom;
    this.index = this.makeIndex(radius);
  }

  private makeIndex(radius: number) {
    return new Supercluster<PinProps, ClusterProps>({
      radius,
      maxZoom: this.maxZoom,
      map: (props) => ({ tracked: props.tracked, untracked: props.untracked }),
      reduce: (acc, props) => {
        acc.tracked += props.tracked;
        acc.untracked += props.untracked;
      },
    });
  }

  load(pins: LocationPin[], cluster: boolean): void {
    this.clustering = cluster;
    this.byId = new Map(pins.map((p) => [p.id, p]));
    this.index.load(
      pins.map((pin) => ({
        type: 'Feature' as const,
        properties: {
          id: pin.id,
          tracked: pin.availableSlots ?? Math.max(0, pin.availableCount || 0),
          untracked: pin.untracked ? 1 : 0,
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [pin.coordinate.longitude, pin.coordinate.latitude],
        },
      }))
    );
  }

  /** Pins and clusters to draw at a Google zoom. Without clustering every pin is drawn. */
  items(googleZoom: number): ClusterItem[] {
    if (!this.clustering) {
      return [...this.byId.values()].map((pin) => ({ kind: 'pin', key: pin.id, pin }));
    }
    const features = this.index.getClusters([-180, -85, 180, 85], Math.floor(googleZoom));
    return features.map((feature) => this.toItem(feature)).filter((item): item is ClusterItem => !!item);
  }

  private toItem(feature: GeoJSON.Feature<GeoJSON.Point>): ClusterItem | null {
    const [lng, lat] = feature.geometry.coordinates;
    const props = feature.properties as any;
    if (props.cluster) {
      return {
        kind: 'cluster',
        key: `cluster-${props.cluster_id}`,
        clusterId: props.cluster_id,
        coordinate: { latitude: lat, longitude: lng },
        count: props.point_count,
        ...clusterLabel(props.tracked ?? 0, props.untracked ?? 0),
      };
    }
    const pin = this.byId.get(props.id);
    return pin ? { kind: 'pin', key: pin.id, pin } : null;
  }

  /** The pins and smaller clusters this cluster splits into. */
  children(clusterId: number): ClusterItem[] {
    try {
      return this.index
        .getChildren(clusterId)
        .map((feature) => this.toItem(feature as GeoJSON.Feature<GeoJSON.Point>))
        .filter((item): item is ClusterItem => !!item);
    } catch {
      return [];
    }
  }

  /** Every listing coordinate inside a cluster, to frame them all. */
  leaves(clusterId: number): LngLat[] {
    try {
      return this.index
        .getLeaves(clusterId, Infinity, 0)
        .map((f) => f.geometry.coordinates as LngLat);
    } catch {
      return [];
    }
  }

  /** MapLibre-scale zoom at which the cluster splits (a fallback when the leaves coincide). */
  expansionZoom(clusterId: number): number {
    try {
      return fromGoogleZoom(this.index.getClusterExpansionZoom(clusterId));
    } catch {
      return fromGoogleZoom(this.maxZoom + 1);
    }
  }
}

export type ClusterFlight = {
  parentKey: string;
  parent: Coordinate;
  /** Children at the coordinates they fly to. */
  pieces: ClusterItem[];
  started: number;
  duration: number;
};

/** Same ease-out as clusterBreakup.ts. Kept here so this module stays free of a runtime import. */
function breakupProgress(elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0) return 1;
  const t = Math.max(0, Math.min(1, elapsedMs / durationMs));
  return 1 - (1 - t) ** 3;
}

function breakupLngLat(from: LngLat, to: LngLat, progress: number): LngLat {
  return [from[0] + (to[0] - from[0]) * progress, from[1] + (to[1] - from[1]) * progress];
}

/** Hide the tapped cluster and move its children out from that point. */
export function itemsDuringBreakup(
  items: ClusterItem[],
  flight: ClusterFlight,
  now: number
): ClusterItem[] {
  const progress = breakupProgress(now - flight.started, flight.duration);
  const hidden = new Set([flight.parentKey, ...flight.pieces.map((piece) => piece.key)]);
  const flying = flight.pieces.map((piece) => {
    const target =
      piece.kind === 'cluster'
        ? [piece.coordinate.longitude, piece.coordinate.latitude]
        : [piece.pin.coordinate.longitude, piece.pin.coordinate.latitude];
    const [lng, lat] = breakupLngLat(
      [flight.parent.longitude, flight.parent.latitude],
      target as LngLat,
      progress
    );
    const coordinate = { latitude: lat, longitude: lng };
    if (piece.kind === 'cluster') return { ...piece, coordinate };
    return { ...piece, pin: { ...piece.pin, coordinate } };
  });
  return [...items.filter((item) => !hidden.has(item.key)), ...flying];
}
