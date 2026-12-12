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
      /** Free slots summed over the cluster's listings (shown on the cluster). */
      slots: number;
    };

type PinProps = { id: string; slots: number };
type ClusterProps = { slots: number };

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
      map: (props) => ({ slots: props.slots }),
      reduce: (acc, props) => {
        acc.slots += props.slots;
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
          slots: pin.availableSlots ?? Math.max(0, pin.availableCount || 0),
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
    const out: ClusterItem[] = [];
    for (const f of features) {
      const [lng, lat] = f.geometry.coordinates;
      const props = f.properties as any;
      if (props.cluster) {
        out.push({
          kind: 'cluster',
          key: `cluster-${props.cluster_id}`,
          clusterId: props.cluster_id,
          coordinate: { latitude: lat, longitude: lng },
          count: props.point_count,
          slots: props.slots ?? 0,
        });
      } else {
        const pin = this.byId.get(props.id);
        if (pin) out.push({ kind: 'pin', key: pin.id, pin });
      }
    }
    return out;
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
