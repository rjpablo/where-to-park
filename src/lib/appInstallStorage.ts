import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { planInstallLog } from './appInstall';
import { logActivityResult } from './activityLog';
import { isDeviceId } from './contact';
import { DEVICE_ID_KEY } from './deviceId';

const LOGGED_KEY = 'wheretopark.appInstallLogged';
const PENDING_KEY = 'wheretopark.appInstallPending';

let inflight: Promise<void> | null = null;

/**
 * Records App installed once for a new Android or iOS install.
 * An update of an install that already had a device id is not counted.
 */
export function noteAppInstall(): Promise<void> {
  if (!inflight) {
    inflight = run().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

async function run(): Promise<void> {
  let logged = false;
  let pending = false;
  let hasDeviceId = false;
  try {
    logged = (await AsyncStorage.getItem(LOGGED_KEY)) === '1';
    pending = (await AsyncStorage.getItem(PENDING_KEY)) === '1';
    hasDeviceId = isDeviceId(await AsyncStorage.getItem(DEVICE_ID_KEY));
  } catch {
    return;
  }

  const plan = planInstallLog({ platform: Platform.OS, logged, pending, hasDeviceId });
  if (plan === 'skip') return;
  if (plan === 'mark_existing') {
    try {
      await AsyncStorage.setItem(LOGGED_KEY, '1');
    } catch {
      // Next launch tries again. Nothing is sent.
    }
    return;
  }

  try {
    await AsyncStorage.setItem(PENDING_KEY, '1');
  } catch {
    // Still try this launch. A later launch can retry when the flag is saved.
  }

  const ok = await logActivityResult('app_install');
  if (!ok) return;
  try {
    await AsyncStorage.setItem(LOGGED_KEY, '1');
    await AsyncStorage.removeItem(PENDING_KEY);
  } catch {
    // The server keeps one row per device, so a retry stays a single install.
  }
}
