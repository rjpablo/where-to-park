// AdMob settings and rules. Import-free (unit tested); the native SDK lives in
// src/components/AdBanner.tsx and src/lib/adsInit.ts.

/** Google's official test banner unit (adaptive banner). Always used in development. */
export const TEST_BANNER_UNIT_ID = 'ca-app-pub-3940256099942544/9214589741';

/** Where To Park's real Android banner unit (AdMob → Where To Park → Ad units). */
export const PROD_BANNER_UNIT_ID = 'ca-app-pub-3932328959688671/2477081254';

/** Google's official test native ad. Always used in development. */
export const TEST_NATIVE_UNIT_ID = 'ca-app-pub-3940256099942544/2247696110';

/** Native ad under the "Did you get a spot?" question. */
export const PROD_NATIVE_UNIT_ID = 'ca-app-pub-3932328959688671/3187206890';

/**
 * The banner unit to request. Development builds (__DEV__) always get Google's test unit,
 * so taps there never count as invalid traffic. Release builds use
 * EXPO_PUBLIC_ADMOB_BANNER_ID when set (e.g. per EAS profile), else PROD_BANNER_UNIT_ID.
 */
export function bannerUnitId(isDev: boolean, envUnitId?: string | null): string {
  if (isDev) return TEST_BANNER_UNIT_ID;
  const fromEnv = envUnitId?.trim();
  return fromEnv ? fromEnv : PROD_BANNER_UNIT_ID;
}

/**
 * The native unit to request. Development builds always get Google's test unit.
 * Release builds use EXPO_PUBLIC_ADMOB_NATIVE_ID when set, else PROD_NATIVE_UNIT_ID.
 */
export function nativeUnitId(isDev: boolean, envUnitId?: string | null): string {
  if (isDev) return TEST_NATIVE_UNIT_ID;
  const fromEnv = envUnitId?.trim();
  return fromEnv ? fromEnv : PROD_NATIVE_UNIT_ID;
}

/** Admins never see ads. Guests, drivers, operators and staff do. */
export function shouldShowAds(user: { is_admin?: boolean | null } | null | undefined): boolean {
  return !user?.is_admin;
}
