import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

/**
 * Ask for photo-library access before opening the gallery picker.
 * Android uses the system photo picker and does not need media-library permission.
 * iOS still needs the permission for the library UI (and for editing flows).
 */
export async function ensurePickerLibraryAccess(): Promise<void> {
  if (Platform.OS === 'android' || Platform.OS === 'web') return;
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Photo library permission is required');
  }
}
