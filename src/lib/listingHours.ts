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

/** What the review and the listing page show. Blank when hours were never set. */
export function describeListingHours(
  allDay: boolean | null | undefined,
  opens: string | null | undefined,
  closes: string | null | undefined
): string {
  if (allDay) return 'Open all day';
  const open = listingClock(opens);
  const close = listingClock(closes);
  if (!open || !close) return '';
  return `${open} – ${close}`;
}
