const CLOCK = /^(\d{1,2}):(\d{2})/;

/** HH:MM from a picker value or a Postgres time, or '' when it is not a clock time. */
export function listingClock(value: string | null | undefined): string {
  const match = CLOCK.exec((value ?? '').trim());
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export type ListingHoursField = 'opens' | 'closes';

export function listingHoursIssue(
  allDay: boolean,
  opens: string,
  closes: string
): { field: ListingHoursField; message: string } | null {
  if (allDay) return null;
  if (!listingClock(opens)) return { field: 'opens', message: 'Choose an opening time' };
  if (!listingClock(closes)) return { field: 'closes', message: 'Choose a closing time' };
  return null;
}

/** 12-hour clock for the form, the review, and Listing details. Stored values stay HH:MM. */
export function formatListingClock(value: string | null | undefined): string {
  const clock = listingClock(value);
  if (!clock) return '';
  const [hourText, minutes] = clock.split(':');
  const hour = Number(hourText);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  return `${hour12}:${minutes} ${suffix}`;
}

/** What the review and the listing page show. Blank when hours were never set. */
export function describeListingHours(
  allDay: boolean | null | undefined,
  opens: string | null | undefined,
  closes: string | null | undefined
): string {
  if (allDay) return 'Open all day';
  const open = formatListingClock(opens);
  const close = formatListingClock(closes);
  if (!open || !close) return '';
  return `${open} – ${close}`;
}

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

function clockMinutes(value: string | null | undefined): number | null {
  const clock = listingClock(value);
  if (!clock) return null;
  const [h, m] = clock.split(':');
  return Number(h) * 60 + Number(m);
}

export type ListingHours = {
  open_all_day?: boolean | null;
  opens_at?: string | null;
  closes_at?: string | null;
};

/**
 * Whether a listing is within its business hours at `at` (evaluated in Asia/Manila, UTC+8).
 * Open-all-day, unset hours, and equal open/close times count as open.
 * Overnight schedules (opens_at > closes_at) span midnight cleanly.
 */
export function isListingOpenAt(hours: ListingHours, at: Date = new Date()): boolean {
  if (hours.open_all_day) return true;
  const openMin = clockMinutes(hours.opens_at);
  const closeMin = clockMinutes(hours.closes_at);
  if (openMin == null || closeMin == null) return true;
  if (openMin === closeMin) return true;
  const manila = new Date(at.getTime() + MANILA_OFFSET_MS);
  const nowMin = manila.getUTCHours() * 60 + manila.getUTCMinutes();
  if (openMin < closeMin) {
    return nowMin >= openMin && nowMin < closeMin;
  }
  return nowMin >= openMin || nowMin < closeMin;
}

/** True when a search result is currently outside business hours. */
export function isListingClosed(
  item: ListingHours & { is_closed?: boolean | null },
  at: Date = new Date()
): boolean {
  if (typeof item.is_closed === 'boolean') return item.is_closed;
  return !isListingOpenAt(item, at);
}
