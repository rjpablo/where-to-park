/**
 * Whether this launch should record an app install.
 * A brand-new device id is an install. A pending flag means the last attempt
 * did not finish. An id that already existed, with nothing pending, is an
 * update of an install from before this was recorded.
 */

export type InstallLogPlan = 'skip' | 'mark_existing' | 'record';

export function planInstallLog(input: {
  platform: string;
  logged: boolean;
  pending: boolean;
  hasDeviceId: boolean;
}): InstallLogPlan {
  if (input.platform !== 'android' && input.platform !== 'ios') return 'skip';
  if (input.logged) return 'skip';
  if (!input.hasDeviceId || input.pending) return 'record';
  return 'mark_existing';
}
