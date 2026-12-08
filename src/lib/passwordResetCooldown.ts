// The 3-minute wait after Send reset link. The timestamp is when the wait ends.
// Held in memory so a second tap cannot pass before storage answers, and kept
// on the device so leaving the screen does not clear it.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { RESET_LINK_COOLDOWN_MS, resetCooldownRemaining } from './passwordReset';

const KEY = 'wheretopark.resetLinkCooldownUntil';

let until = 0;
let gate = false;

async function readUntil(): Promise<void> {
  const raw = await AsyncStorage.getItem(KEY).catch(() => null);
  const n = Number(raw);
  if (Number.isFinite(n) && n > until) until = n;
}

/** 0 when a reset link can be requested. Otherwise starts the wait and returns 0. */
export async function beginResetCooldown(now = Date.now()): Promise<number> {
  if (gate) return Math.max(resetCooldownRemaining(until, now), 1);
  gate = true;
  try {
    await readUntil();
    const left = resetCooldownRemaining(until, now);
    if (left > 0) return left;
    until = now + RESET_LINK_COOLDOWN_MS;
    await AsyncStorage.setItem(KEY, String(until)).catch(() => undefined);
    return 0;
  } finally {
    gate = false;
  }
}

/** A failed send does not use up the wait. */
export async function cancelResetCooldown(): Promise<void> {
  until = 0;
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
}
