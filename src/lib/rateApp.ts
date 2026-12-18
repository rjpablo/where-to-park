/**
 * When to ask for a Play Store rating. Shown after the Android app is opened
 * again following Navigate. Play Store does not report whether a rating was
 * submitted, so opening the listing is the last ask.
 *
 * Remind me later waits 14 days. A parking trip is occasional, so a shorter
 * wait would nag, and the prompt still waits for another return from Navigate.
 */

export const RATE_LATER_MS = 14 * 24 * 60 * 60 * 1000;

export type RatePromptRecord = {
  /** Navigate opened a maps app, and the app has not settled that return yet. */
  pendingReturn: boolean;
  /** Do not show again before this time (ms since epoch). */
  laterUntil: number | null;
  /** A star was tapped and the Play Store listing was opened. */
  sentToStore: boolean;
};

export const EMPTY_RATE_PROMPT: RatePromptRecord = {
  pendingReturn: false,
  laterUntil: null,
  sentToStore: false,
};

export function parseRatePrompt(raw: string | null | undefined): RatePromptRecord {
  if (!raw) return EMPTY_RATE_PROMPT;
  try {
    const value = JSON.parse(raw) as {
      pendingReturn?: unknown;
      laterUntil?: unknown;
      sentToStore?: unknown;
    };
    if (!value || typeof value !== 'object') return EMPTY_RATE_PROMPT;
    const later = value.laterUntil;
    return {
      pendingReturn: value.pendingReturn === true,
      laterUntil: typeof later === 'number' && Number.isFinite(later) ? later : null,
      sentToStore: value.sentToStore === true,
    };
  } catch {
    return EMPTY_RATE_PROMPT;
  }
}

/** Remember that Navigate handed the driver to a maps app. */
export function markNavigatePending(record: RatePromptRecord): RatePromptRecord {
  if (record.sentToStore || record.pendingReturn) return record;
  return { ...record, pendingReturn: true };
}

/**
 * The app became active again, or was opened with a pending return still saved.
 * A return inside the later window is consumed so it does not fire when the
 * window ends on its own.
 */
export function onReturnFromNavigate(
  record: RatePromptRecord,
  now: number
): { show: boolean; record: RatePromptRecord } {
  if (record.sentToStore || !record.pendingReturn) return { show: false, record };
  if (record.laterUntil != null && now < record.laterUntil) {
    return { show: false, record: { ...record, pendingReturn: false } };
  }
  return { show: true, record };
}

export function afterRateLater(record: RatePromptRecord, now: number): RatePromptRecord {
  return { ...record, pendingReturn: false, laterUntil: now + RATE_LATER_MS };
}

export function afterSentToStore(record: RatePromptRecord): RatePromptRecord {
  return { ...record, pendingReturn: false, sentToStore: true };
}
