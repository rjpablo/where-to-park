/** Android 13 photo picking uses the system picker, so the app does not ask for gallery read access. */
export function photoPickNeedsLibraryPermission(os: string): boolean {
  return os !== 'android';
}

/**
 * Saving a payment QR is write-only. Android 13 and newer can write through MediaStore
 * without READ_MEDIA_IMAGES or READ_MEDIA_VIDEO.
 */
export function qrSaveNeedsLibraryPermission(os: string, osVersion: number | string): boolean {
  if (os === 'web') return false;
  if (os === 'android') {
    const version = typeof osVersion === 'string' ? Number.parseInt(osVersion, 10) : osVersion;
    return !Number.isFinite(version) || version < 33;
  }
  return true;
}
