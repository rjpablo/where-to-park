/** A tapped cluster splits into the pins and smaller clusters inside it. */
export const CLUSTER_BREAKUP_MS = 550

/** [longitude, latitude], matching GeoJSON. */
export type LngLat = [number, number]

type PointFeature = {
  geometry?: { coordinates?: unknown } | null
  properties?: Record<string, unknown> | null
}

export type BreakupPiece = {
  id: string
  kind: 'pin' | 'cluster'
  to: LngLat
  properties: Record<string, string | number>
}

/** Ease-out progress from 0 to 1. */
export function breakupProgress(elapsedMs: number, durationMs = CLUSTER_BREAKUP_MS): number {
  if (durationMs <= 0) return 1
  const t = Math.max(0, Math.min(1, elapsedMs / durationMs))
  return 1 - (1 - t) ** 3
}

export function breakupLngLat(from: LngLat, to: LngLat, progress: number): LngLat {
  return [from[0] + (to[0] - from[0]) * progress, from[1] + (to[1] - from[1]) * progress]
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function lngLat(feature: PointFeature): LngLat | null {
  const coords = feature.geometry?.coordinates
  if (!Array.isArray(coords) || coords.length < 2) return null
  const lng = Number(coords[0])
  const lat = Number(coords[1])
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null
  return [lng, lat]
}

/** Immediate children of a cluster: pins and smaller clusters, at their own coordinates. */
export function breakupPieces(children: readonly unknown[]): BreakupPiece[] {
  const pieces: BreakupPiece[] = []
  for (const value of children) {
    const child = value as PointFeature
    if (!child || typeof child !== 'object') continue
    const to = lngLat(child)
    if (!to) continue
    const props = child.properties ?? {}
    if (props.cluster) {
      const tracked =
        props.trackedSlots == null
          ? props.availableSlots == null
            ? num(props.point_count)
            : num(props.availableSlots)
          : num(props.trackedSlots)
      pieces.push({
        id: `break-cluster-${props.cluster_id}`,
        kind: 'cluster',
        to,
        properties: { piece: 'cluster', trackedSlots: tracked, untracked: num(props.untracked) },
      })
    } else if (props.id != null) {
      pieces.push({
        id: `break-pin-${props.id}`,
        kind: 'pin',
        to,
        properties: {
          piece: 'pin',
          id: String(props.id),
          pinLabel: props.pinLabel == null ? '' : String(props.pinLabel),
          isFull: num(props.isFull),
          isStale: num(props.isStale),
        },
      })
    }
  }
  return pieces
}

export function leafIds(leaves: readonly unknown[]): string[] {
  return leaves
    .map((value) => (value as PointFeature)?.properties?.id)
    .filter((id) => id != null)
    .map(String)
}

/** One frame of the split: every child sits between the parent cluster and its own place. */
export function breakupFrame(
  parent: LngLat,
  pieces: BreakupPiece[],
  progress: number
): GeoJSON.Feature[] {
  return pieces.map((piece) => ({
    type: 'Feature',
    id: piece.id,
    properties: piece.properties,
    geometry: {
      type: 'Point',
      coordinates: breakupLngLat(parent, piece.to, progress),
    },
  }))
}

/**
 * Camera for a tapped cluster. The framed view is the one that keeps every child
 * on the map. A missing frame falls back to the zoom where the cluster opens.
 */
export function breakupCamera(
  expansionZoom: number,
  framed: { center: LngLat; zoom: number } | null,
  parent: LngLat
): { center: LngLat; zoom: number } {
  if (!framed || !Number.isFinite(framed.zoom)) return { center: parent, zoom: expansionZoom }
  return { center: framed.center, zoom: framed.zoom }
}

/**
 * Zoom that shows this split. The framed zoom wins, so the children stay on the map
 * instead of the camera moving past them.
 */
export function breakupZoom(expansionZoom: number, framedZoom: number | null): number {
  return breakupCamera(
    expansionZoom,
    framedZoom == null ? null : { center: [0, 0], zoom: framedZoom },
    [0, 0]
  ).zoom
}
