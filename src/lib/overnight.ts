import type { ListingFieldId, ListingIssue } from './listingForm';

const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** '22:00:00' or '22:00' → '22:00'. Blank when it is not a time. */
export function overnightTimeText(value: unknown): string {
  const match = String(value ?? '').match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

/**
 * When overnight is on, the start, the end and a price are required.
 * The two times have to differ so the window is a real stretch of the day.
 */
export function overnightError(
  enabled: boolean,
  start: string,
  end: string,
  price: string
): string | null {
  if (!enabled) return null;
  if (!TIME_RE.test(start.trim())) return 'Choose an overnight start.';
  if (!TIME_RE.test(end.trim())) return 'Choose an overnight end.';
  if (overnightTimeText(start) === overnightTimeText(end)) {
    return 'Overnight start and end have to be different.';
  }
  const amount = Number(price);
  if (!price.trim() || !Number.isFinite(amount) || amount <= 0) {
    return 'Enter an overnight price greater than 0.';
  }
  return null;
}

/** The first overnight field that failed, for the listing forms. */
export function overnightIssue(
  enabled: boolean,
  start: string,
  end: string,
  price: string
): ListingIssue | null {
  const message = overnightError(enabled, start, end, price);
  if (!message) return null;
  const field: ListingFieldId = message.startsWith('Choose an overnight start')
    ? 'overnightStart'
    : message.startsWith('Enter an overnight price')
      ? 'overnightPrice'
      : 'overnightEnd';
  return { field, message };
}

/** Shown when the hours and price are valid but still open for editing. */
export const OVERNIGHT_SAVE_FIRST = 'Save the overnight hours and price before continuing.';

/**
 * The form stays put while overnight is on and its hours and price are still open.
 * An invalid window is reported before the reminder to save.
 */
export function overnightContinueIssue(
  enabled: boolean,
  editing: boolean,
  start: string,
  end: string,
  price: string
): ListingIssue | null {
  if (!enabled) return null;
  const issue = overnightIssue(enabled, start, end, price);
  if (issue) return issue;
  if (!editing) return null;
  return { field: 'overnightStart', message: OVERNIGHT_SAVE_FIRST };
}

/** Values for set_overnight. A blank time or price is stored as null. */
export function overnightSaveArgs(enabled: boolean, start: string, end: string, price: string) {
  const amount = Number(price);
  return {
    p_enabled: enabled,
    p_start: start.trim() || null,
    p_end: end.trim() || null,
    p_amount: price.trim() && Number.isFinite(amount) ? amount : null,
  };
}

const SAVE_ERRORS: Record<string, string> = {
  overnight_start_required: 'Choose an overnight start.',
  overnight_end_required: 'Choose an overnight end.',
  overnight_times: 'Overnight start and end have to be different.',
  overnight_amount_required: 'Enter an overnight price greater than 0.',
  not_authenticated: 'Sign in to change this listing.',
  'Permission denied': "You don't have access to change this listing.",
};

export function overnightSaveMessage(error: unknown, fallback = 'Could not save overnight.'): string {
  return SAVE_ERRORS[String(error ?? '')] || fallback;
}

/** Hours line on the Overnight fee card, such as "from 7:00 PM to 6:00 AM". */
export function overnightWindowLabel(start: unknown, end: unknown): string | null {
  const from = overnightClockLabel(start);
  const to = overnightClockLabel(end);
  if (!from || !to) return null;
  return `from ${from} to ${to}`;
}

/** Header line when overnight is on, such as "Overnight Allowed (7PM-6:30AM)". */
export function overnightAllowedLabel(
  enabled: boolean,
  start: unknown,
  end: unknown
): string | null {
  if (!enabled) return null;
  const from = overnightShortClock(start);
  const to = overnightShortClock(end);
  if (!from || !to) return null;
  return `Overnight Allowed (${from}-${to})`;
}

/** 7PM or 6:30AM. A time on the hour drops the minutes. */
function overnightShortClock(value: unknown): string {
  const clock = overnightTimeText(value);
  if (!clock) return '';
  const hour = Number(clock.slice(0, 2));
  const minutes = clock.slice(3);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}${minutes === '00' ? '' : `:${minutes}`}${suffix}`;
}

/** 12-hour label, matching the system time picker. Stored values stay HH:MM. */
function overnightClockLabel(value: unknown): string {
  const clock = overnightTimeText(value);
  if (!clock) return '';
  const hour = Number(clock.slice(0, 2));
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${clock.slice(3)} ${suffix}`;
}

/** Review line. Off when the switch is off. */
export function overnightReviewLabel(
  enabled: boolean,
  start: string,
  end: string,
  price: string
): string {
  if (!enabled) return 'Off';
  return `${price.trim()} from ${overnightClockLabel(start)} to ${overnightClockLabel(end)}`;
}
