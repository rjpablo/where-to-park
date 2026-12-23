/** Seconds left until an unpaid reservation is cancelled. Null when there is no deadline. */
export function unpaidReleaseSeconds(
  dueAt: string | null | undefined,
  now = Date.now()
): number | null {
  if (!dueAt) return null;
  const due = new Date(dueAt).getTime();
  if (!Number.isFinite(due)) return null;
  return Math.max(0, Math.floor((due - now) / 1000));
}

export type UnpaidReleaseClockTone = 'normal' | 'warning' | 'danger';

export type UnpaidReleaseClockParts = {
  prefix: string;
  time: string;
  suffix: string;
  tone: UnpaidReleaseClockTone;
};

/** Orange under one minute, red under 10 seconds. */
export function unpaidReleaseClockTone(totalSeconds: number): UnpaidReleaseClockTone {
  if (totalSeconds < 10) return 'danger';
  if (totalSeconds < 60) return 'warning';
  return 'normal';
}

/** Countdown copy, with the time kept separate so the screen can bold only that. */
export function unpaidReleaseClockParts(
  dueAt: string | null | undefined,
  now = Date.now()
): UnpaidReleaseClockParts | null {
  const totalSeconds = unpaidReleaseSeconds(dueAt, now);
  if (totalSeconds == null || totalSeconds < 1) return null;
  const tone = unpaidReleaseClockTone(totalSeconds);
  if (totalSeconds < 60) {
    return {
      prefix: 'Your spot will be released if unpaid in ',
      time: `${totalSeconds}s`,
      suffix: '.',
      tone,
    };
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return {
    prefix: 'Your spot will be released in ',
    time: `${minutes}:${seconds}`,
    suffix: '',
    tone,
  };
}

/** Countdown until an unpaid reservation is cancelled. */
export function unpaidReleaseClock(
  dueAt: string | null | undefined,
  now = Date.now()
): string | null {
  const parts = unpaidReleaseClockParts(dueAt, now);
  if (!parts) return null;
  return `${parts.prefix}${parts.time}${parts.suffix}`;
}

/** True when the unpaid window has ended and proof has not been sent. */
export function unpaidPaymentWindowExpired(
  dueAt: string | null | undefined,
  paymentSubmittedAt: string | null | undefined,
  now = Date.now()
): boolean {
  if (paymentSubmittedAt) return false;
  return unpaidReleaseSeconds(dueAt, now) === 0;
}

export const UNPAID_WINDOW_EXPIRED_NOTE =
  'Sorry, your reservation has been cancelled because the payment window has expired. Please make a new reservation.';
