/** Listing reservation-fee settings. Self-contained so node tests can load this file. */

export const RESERVATION_UNPAID_DEFAULT_MINUTES = 5;
export const RESERVATION_VALIDITY_DEFAULT_MINUTES = 30;

export type DurationUnit = 'minutes' | 'hours' | 'days';

export const DURATION_UNITS: { value: DurationUnit; label: string }[] = [
  { value: 'minutes', label: 'minutes' },
  { value: 'hours', label: 'hours' },
  { value: 'days', label: 'days' },
];

const UNIT_MINUTES: Record<DurationUnit, number> = {
  minutes: 1,
  hours: 60,
  days: 1440,
};

export function isDurationUnit(value: unknown): value is DurationUnit {
  return value === 'minutes' || value === 'hours' || value === 'days';
}

/** Whole pesos, at least 1. Blank is missing. */
export function reservationFeeError(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim();
  if (!text) return 'Enter a reservation fee.';
  if (!/^\d+$/.test(text)) return 'Enter the reservation fee in whole pesos.';
  const n = Number(text);
  if (!Number.isFinite(n) || n < 1) return 'The reservation fee must be at least ₱1.';
  return null;
}

export function parseReservationFee(raw: string | null | undefined): number | null {
  if (reservationFeeError(raw)) return null;
  return Number((raw ?? '').trim());
}

/** Convert a whole number and unit into minutes. */
export function durationToMinutes(amount: string, unit: DurationUnit): number | null {
  const text = amount.trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 1) return null;
  return n * UNIT_MINUTES[unit];
}

export function durationError(amount: string, unit: DurationUnit, label: string): string | null {
  const minutes = durationToMinutes(amount, unit);
  if (minutes == null || minutes < 1) return `Enter ${label} as at least 1 minute.`;
  return null;
}

/** Split stored minutes into the largest unit that still shows a whole number. */
export function minutesToDuration(minutes: number | null | undefined): {
  amount: string;
  unit: DurationUnit;
} {
  const n = Number(minutes);
  if (!Number.isFinite(n) || n < 1) return { amount: '5', unit: 'minutes' };
  if (n % 1440 === 0) return { amount: String(n / 1440), unit: 'days' };
  if (n % 60 === 0) return { amount: String(n / 60), unit: 'hours' };
  return { amount: String(n), unit: 'minutes' };
}

export function reservationPolicyError(opts: {
  enabled: boolean;
  freeParking: boolean;
  fee: string;
  unpaidAmount: string;
  unpaidUnit: DurationUnit;
  validityAmount: string;
  validityUnit: DurationUnit;
}): string | null {
  if (!opts.enabled) return null;
  if (opts.freeParking) return 'Free parking cannot take reservation requests.';
  return (
    reservationFeeError(opts.fee) ||
    durationError(opts.unpaidAmount, opts.unpaidUnit, 'the unpaid cancel window') ||
    durationError(opts.validityAmount, opts.validityUnit, 'reservation validity')
  );
}
