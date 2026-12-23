import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';

/**
 * Save a payment option QR code to the device, or download it on the web.
 *
 * Android: write-only MediaStore save (no READ_MEDIA_*). On API 33+ the OS
 * does not require a storage permission to contribute a new image; older APIs
 * may still prompt for WRITE_EXTERNAL_STORAGE. iOS: add-only photo library
 * permission (NSPhotoLibraryAddUsageDescription).
 */
export async function downloadPaymentOptionQr(url: string, filename: string): Promise<void> {
  if (Platform.OS === 'web') {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Could not download the QR code.');
    const blob = await response.blob();
    const href = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(href);
    return;
  }

  const folder = FileSystem.cacheDirectory;
  if (!folder) throw new Error('Could not download the QR code.');
  const dest = `${folder}${filename}`;
  const downloaded = await FileSystem.downloadAsync(url, dest);
  // writeOnly: true — save without broad photo/video read access (Play policy).
  const permission = await MediaLibrary.requestPermissionsAsync(true);
  if (!permission.granted) {
    throw new Error('Photo library permission is required to save the QR code.');
  }
  await MediaLibrary.saveToLibraryAsync(downloaded.uri);
}
