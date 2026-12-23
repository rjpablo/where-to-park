/**
 * PAD-35: forced app update. Pure logic (no React Native) so it is unit-tested.
 * The minimum is the admin setting system_settings.min_app_version (migration 0119),
 * read through get_min_app_version(). No minimum set means no check.
 */

/** 1 to 4 dot-separated numbers, each 1-6 digits, e.g. '1', '1.1', '1.1.5'. Same as the DB check. */
export const APP_VERSION_PATTERN = /^\d{1,6}(\.\d{1,6}){0,3}$/;

export function isValidAppVersion(value: unknown): value is string {
  return typeof value === 'string' && APP_VERSION_PATTERN.test(value.trim());
}

/** The stored minimum as a version string, or null when unset / empty / invalid. */
export function parseMinAppVersion(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  return APP_VERSION_PATTERN.test(v) ? v : null;
}

function parts(v: string): number[] {
  return v
    .trim()
    .split('.')
    .map((p) => Number(p));
}

/**
 * Numeric, part-by-part comparison: '1.10.0' > '1.9.0'. Missing parts count as 0, so
 * '1.1' equals '1.1.0'. Returns <0, 0 or >0 like a comparator.
 */
export function compareAppVersions(a: string, b: string): number {
  const pa = parts(a);
  const pb = parts(b);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/**
 * Whether the installed app must be updated. The web never blocks (it always loads the
 * latest deploy). No / invalid minimum, or an unknown / unreadable installed version,
 * never blocks. An installed version equal to the minimum is allowed.
 */
export function updateRequired(options: {
  platform: string;
  installedVersion: string | null | undefined;
  minVersion: unknown;
}): boolean {
  const { platform, installedVersion, minVersion } = options;
  if (platform === 'web') return false;
  const min = parseMinAppVersion(minVersion);
  if (!min) return false;
  if (!isValidAppVersion(installedVersion)) return false;
  return compareAppVersions(installedVersion, min) < 0;
}

/** Admin settings field: empty clears the minimum; otherwise a version name like 1.1.5. */
export function parseMinAppVersionInput(
  raw: string
): { version: string | null } | { error: string } {
  const v = raw.trim();
  if (v === '') return { version: null };
  if (!APP_VERSION_PATTERN.test(v)) {
    return { error: 'Enter a version like 1.1.5 (numbers separated by dots), or leave it empty' };
  }
  return { version: v };
}
