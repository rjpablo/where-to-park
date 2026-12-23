/**
 * When to ask for a Play Store rating. Shown after the first Yes on
 * "Did you get a spot?". Play Store does not report whether a rating was
 * submitted, so opening the listing is the last ask.
 *
 * Remind me later waits 1 day, and the prompt still waits for another Yes.
 */

export const RATE_LATER_MS = 24 * 60 * 60 * 1000;

export type RatePromptRecord = {
  /** A Yes qualified a rating ask that has not been settled yet. */
  pendingPrompt: boolean;
  /** Do not show again before this time (ms since epoch). */
  laterUntil: number | null;
  /** A star was tapped and the Play Store listing was opened. */
  sentToStore: boolean;
};

export const EMPTY_RATE_PROMPT: RatePromptRecord = {
  pendingPrompt: false,
  laterUntil: null,
  sentToStore: false,
};

export function parseRatePrompt(raw: string | null | undefined): RatePromptRecord {
  if (!raw) return EMPTY_RATE_PROMPT;
  try {
    const value = JSON.parse(raw) as {
      pendingPrompt?: unknown;
      laterUntil?: unknown;
      sentToStore?: unknown;
    };
    if (!value || typeof value !== 'object') return EMPTY_RATE_PROMPT;
    const later = value.laterUntil;
    return {
      pendingPrompt: value.pendingPrompt === true,
      laterUntil: typeof later === 'number' && Number.isFinite(later) ? later : null,
      sentToStore: value.sentToStore === true,
    };
  } catch {
    return EMPTY_RATE_PROMPT;
  }
}

/**
 * They answered Yes. The first Yes shows the prompt. A later Yes shows it
 * again only once the remind-me window has passed.
 */
export function onAnsweredYes(
  record: RatePromptRecord,
  now: number
): { show: boolean; record: RatePromptRecord } {
  if (record.sentToStore) return { show: false, record };
  if (record.laterUntil != null && now < record.laterUntil) return { show: false, record };
  if (record.pendingPrompt) return { show: true, record };
  return { show: true, record: { ...record, pendingPrompt: true } };
}

/**
 * The app is open again with a Yes that has not been settled. A return inside
 * the later window is consumed so it does not fire when the window ends on its own.
 */
export function pendingRatePrompt(
  record: RatePromptRecord,
  now: number
): { show: boolean; record: RatePromptRecord } {
  if (record.sentToStore || !record.pendingPrompt) return { show: false, record };
  if (record.laterUntil != null && now < record.laterUntil) {
    return { show: false, record: { ...record, pendingPrompt: false } };
  }
  return { show: true, record };
}

export function afterRateLater(record: RatePromptRecord, now: number): RatePromptRecord {
  return { ...record, pendingPrompt: false, laterUntil: now + RATE_LATER_MS };
}

export function afterSentToStore(record: RatePromptRecord): RatePromptRecord {
  return { ...record, pendingPrompt: false, sentToStore: true };
}
