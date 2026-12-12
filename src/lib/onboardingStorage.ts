import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ONBOARDING_PATH_KEY,
  ONBOARDING_SEEN_KEY,
  hasPriorUse,
  type OnboardingPath,
} from './onboarding';

/** Reads the seen flag and whether earlier app data exists. Storage errors count as "no". */
export async function readOnboardingState(): Promise<{ seen: boolean; priorUse: boolean }> {
  try {
    const [seen, keys] = await Promise.all([
      AsyncStorage.getItem(ONBOARDING_SEEN_KEY),
      AsyncStorage.getAllKeys(),
    ]);
    return { seen: seen === '1', priorUse: hasPriorUse(keys) };
  } catch {
    return { seen: false, priorUse: false };
  }
}

export async function markOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(ONBOARDING_SEEN_KEY, '1');
  } catch {
    // Without storage it shows again next open; nothing else to do.
  }
}

export async function saveOnboardingPath(path: OnboardingPath): Promise<void> {
  try {
    await AsyncStorage.setItem(ONBOARDING_PATH_KEY, path);
  } catch {
    // Saved only for later; losing it changes nothing.
  }
}
