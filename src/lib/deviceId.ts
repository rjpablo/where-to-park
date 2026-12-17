import AsyncStorage from '@react-native-async-storage/async-storage';
import { isDeviceId, newDeviceId } from './contact';

/** Shared per-device identifier (AsyncStorage on native, localStorage on web). */
export const DEVICE_ID_KEY = 'wtp-device-id';

let cachedPromise: Promise<string> | null = null;

/**
 * Returns the persistent random device ID for this install/browser, creating and saving
 * one on first use. Reused by Contact Us and guest activity logging.
 */
export function getDeviceId(): Promise<string> {
  if (!cachedPromise) {
    cachedPromise = (async () => {
      try {
        const stored = await AsyncStorage.getItem(DEVICE_ID_KEY);
        if (isDeviceId(stored)) return stored;
        const id = newDeviceId();
        await AsyncStorage.setItem(DEVICE_ID_KEY, id);
        return id;
      } catch {
        return newDeviceId();
      }
    })();
  }
  return cachedPromise;
}
