/**
 * Teardrop pin geometry shared by the native PNGs (scripts/generate-map-pins.py)
 * and the web canvas renderer. The pin's tip sits exactly on the coordinate
 * (icon anchor "bottom"); cluster pins stay round.
 */
export const PIN_WIDTH = 34;
export const PIN_HEIGHT = 44;
export const PIN_RADIUS = 14;
export const PIN_STROKE = 2.5;
export const PIN_CENTER_Y = 16;

export const PIN_COLORS = {
  // Every listing that is not full, verified or not. White label text sits on this fill.
  'pin-open': '#2563eb',
  // Grey: Full listings, shown only with 'Show Full'.
  'pin-full': '#6b7280',
  'pin-stale': '#f59e0b',
  'pin-place': '#2563eb',
} as const;

export type PinImageName = keyof typeof PIN_COLORS;

/** Label size and the offset (in ems) that centres the label inside the bulb. */
export const PIN_LABEL_SIZE = 11;
export const PIN_LABEL_OFFSET: [number, number] = [
  0,
  -(PIN_HEIGHT - PIN_CENTER_Y) / PIN_LABEL_SIZE,
];

/** MapLibre expression choosing the pin image from the feature's status flags. */
export const PIN_IMAGE_EXPRESSION = [
  'case',
  // Full keeps the grey pin. Every other listing uses the blue pin.
  ['==', ['to-boolean', ['get', 'isFull']], true],
  'pin-full',
  'pin-open',
];

/** Points of the teardrop outline (1x px), tip first. */
export function teardropPoints(
  cx: number,
  cy: number,
  r: number,
  tipY: number,
  steps = 48
): [number, number][] {
  const d = tipY - cy;
  const phi = Math.acos(r / d);
  const pts: [number, number][] = [[cx, tipY]];
  for (let i = 0; i <= steps; i++) {
    const a = phi + ((2 * Math.PI - 2 * phi) * i) / steps;
    pts.push([cx + r * Math.sin(a), cy + r * Math.cos(a)]);
  }
  return pts;
}

/**
 * Cluster aggregation. `trackedSlots` is the sum of free spots on listings that
 * report a number. `untracked` is how many listings do not. The label is that
 * sum plus one less than the untracked count, with a "+" when any listing does
 * not track spots. Same rule as combinedSpotLabel in availability.ts.
 */
const CLUSTER_SPOT_COUNT = [
  '+',
  ['to-number', ['get', 'trackedSlots']],
  ['max', 0, ['-', ['to-number', ['get', 'untracked']], 1]],
];

export const CLUSTER_PROPERTIES = {
  trackedSlots: ['+', ['get', 'trackedSlots']],
  untracked: ['+', ['get', 'untracked']],
};

export const CLUSTER_LABEL_EXPRESSION = [
  'case',
  ['>', ['to-number', ['get', 'untracked']], 0],
  ['concat', ['to-string', CLUSTER_SPOT_COUNT], '+'],
  ['to-string', CLUSTER_SPOT_COUNT],
];

/** Current-location puck colours (shared by native and web maps). */
export const USER_PUCK = { dot: '#2563eb', ring: '#ffffff', halo: '#2563eb' };

/** The pin image for one listing (same rule as PIN_IMAGE_EXPRESSION, for marker-based maps). */
export function pinImageName(pin: { isFull?: boolean; isStale?: boolean }): PinImageName {
  if (pin.isFull) return 'pin-full';
  return 'pin-open';
}

/** The number inside a listing pin ('' = a plain pin). */
export function pinLabelText(pin: { pinLabel?: string; availableCount: number }): string {
  return pin.pinLabel ?? String(pin.availableCount);
}
