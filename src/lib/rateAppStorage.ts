import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  afterRateLater,
  afterSentToStore,
  onAnsweredYes,
  parseRatePrompt,
  pendingRatePrompt,
  type RatePromptRecord,
} from './rateApp';

const KEY = 'wheretopark.rateApp';

let current: RatePromptRecord = parseRatePrompt(null);
let loaded = false;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<(show: boolean) => void>();

function enqueue<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run);
  queue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function ensureLoaded(): Promise<void> {
  if (loaded) return;
  try {
    current = parseRatePrompt(await AsyncStorage.getItem(KEY));
  } catch {
    // Keep the in-memory record. A missing store just starts fresh.
  }
  loaded = true;
}

async function persist(next: RatePromptRecord): Promise<void> {
  current = next;
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // The choice still applies for this session.
  }
}

function update(change: (record: RatePromptRecord) => RatePromptRecord): Promise<RatePromptRecord> {
  return enqueue(async () => {
    await ensureLoaded();
    const next = change(current);
    if (next !== current) await persist(next);
    return current;
  });
}

/** The rating card listens so a Yes can open it without waiting for another resume. */
export function subscribeRatePrompt(listener: (show: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * They answered Yes to the spot question. Android only. True when the rating
 * prompt should show now.
 */
export function noteYesForRatePrompt(now: number): Promise<boolean> {
  if (Platform.OS !== 'android') return Promise.resolve(false);
  let show = false;
  return update((record) => {
    const decision = onAnsweredYes(record, now);
    show = decision.show;
    return decision.record;
  }).then(() => {
    if (show) listeners.forEach((listener) => listener(true));
    return show;
  });
}

/** The Android app is in the foreground again. True when a pending Yes should show. */
export function settleRatePrompt(now: number): Promise<boolean> {
  let show = false;
  return update((record) => {
    const decision = pendingRatePrompt(record, now);
    show = decision.show;
    return decision.record;
  }).then(() => show);
}

export function rememberRateLater(now: number): Promise<void> {
  return update((record) => afterRateLater(record, now)).then(() => undefined);
}

export function rememberSentToStore(): Promise<void> {
  return update(afterSentToStore).then(() => undefined);
}
