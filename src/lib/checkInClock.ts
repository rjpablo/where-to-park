/** Seconds left until a confirmed reservation must be checked in. Null when there is no deadline. */
export function checkInSeconds(
  validUntil: string | null | undefined,
  now = Date.now()
): number | null {
  if (!validUntil) return null;
  const due = new Date(validUntil).getTime();
  if (!Number.isFinite(due)) return null;
  return Math.max(0, Math.floor((due - now) / 1000));
}

export type CheckInClockParts = {
  prefix: string;
  time: string;
  suffix: string;
};

/** Countdown copy, with the time kept separate so the screen can bold only that. */
export function checkInClockParts(
  validUntil: string | null | undefined,
  now = Date.now()
): CheckInClockParts | null {
  const totalSeconds = checkInSeconds(validUntil, now);
  if (totalSeconds == null || totalSeconds < 1) return null;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return {
    prefix: 'Please check in within ',
    time: `${minutes}:${seconds}`,
    suffix: ' to avoid forfeiting your reservation.',
  };
}

/** Countdown until a ready reservation must be checked in. */
export function checkInClock(
  validUntil: string | null | undefined,
  now = Date.now()
): string | null {
  const parts = checkInClockParts(validUntil, now);
  if (!parts) return null;
  return `${parts.prefix}${parts.time}${parts.suffix}`;
}
