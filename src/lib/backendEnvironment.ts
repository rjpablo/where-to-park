export const BACKEND_ENVIRONMENTS = ['production', 'staging'] as const;

export type BackendEnvironment = (typeof BACKEND_ENVIRONMENTS)[number];

/** A missing or unknown value is production. */
export function parseBackendEnvironment(value: unknown): BackendEnvironment {
  return value === 'staging' ? 'staging' : 'production';
}

/** Local Metro, a development client, or a preview build. A store build and the public site are production. */
export function isNonProductionBuild(dev: boolean, buildProfile: string | null | undefined): boolean {
  if (dev) return true;
  return buildProfile === 'development' || buildProfile === 'preview';
}

/** Warn when a non-production build is on production, including when the setting was never saved. */
export function showsProductionBackendWarning(
  dev: boolean,
  buildProfile: string | null | undefined,
  environment: BackendEnvironment
): boolean {
  return isNonProductionBuild(dev, buildProfile) && environment !== 'staging';
}
