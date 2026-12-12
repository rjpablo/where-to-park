import {
  PIN_CENTER_Y,
  PIN_COLORS,
  PIN_HEIGHT,
  PIN_RADIUS,
  PIN_STROKE,
  PIN_WIDTH,
  teardropPoints,
  type PinImageName,
} from './pins';

/** Web only: the teardrop pins drawn on a canvas (shared by the MapLibre and Google web maps). */
export const PIN_PIXEL_RATIO = 2;

/** Draws the teardrop pin on a canvas (same geometry as the native PNGs). */
export function pinImageData(name: PinImageName): ImageData | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = PIN_WIDTH * PIN_PIXEL_RATIO;
  canvas.height = PIN_HEIGHT * PIN_PIXEL_RATIO;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(PIN_PIXEL_RATIO, PIN_PIXEL_RATIO);
  const cx = PIN_WIDTH / 2;
  const fill = (pts: [number, number][], color: string) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  fill(
    teardropPoints(cx + 0.6, PIN_CENTER_Y + 1, PIN_RADIUS + PIN_STROKE, PIN_HEIGHT - 0.2),
    'rgba(0,0,0,0.24)'
  );
  fill(teardropPoints(cx, PIN_CENTER_Y, PIN_RADIUS + PIN_STROKE, PIN_HEIGHT - 1), '#ffffff');
  fill(
    teardropPoints(cx, PIN_CENTER_Y, PIN_RADIUS, PIN_HEIGHT - 1 - PIN_STROKE * 1.6),
    PIN_COLORS[name]
  );
  if (name === 'pin-place') {
    ctx.beginPath();
    ctx.arc(cx, PIN_CENTER_Y, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

const urlCache: Partial<Record<PinImageName, string>> = {};

/** The pin as a PNG data URL (for DOM markers). */
export function pinDataUrl(name: PinImageName): string {
  const hit = urlCache[name];
  if (hit) return hit;
  const data = pinImageData(name);
  if (!data || typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = data.width;
  canvas.height = data.height;
  canvas.getContext('2d')?.putImageData(data, 0, 0);
  const url = canvas.toDataURL('image/png');
  urlCache[name] = url;
  return url;
}
