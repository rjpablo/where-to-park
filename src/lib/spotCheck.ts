/**
 * After Navigate, ask whether the driver got a spot at that listing.
 * Yes and It was full are stored. I didn't go is not.
 * Every answer is logged as one activity, with the choice in the metadata.
 */

export type SpotAnswer = 'yes' | 'full' | 'skipped';

export type PendingSpotCheck = {
  locationId: string;
  name: string;
};

const LISTING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function spotCheckQuestion(name: string): string {
  const place = name.trim();
  if (!place) return 'Did you get a spot?';
  return `Did you get a spot at ${place}?`;
}

/** Yes and It was full are written. I didn't go is not. */
export function spotAnswerSaved(answer: SpotAnswer): answer is 'yes' | 'full' {
  return answer === 'yes' || answer === 'full';
}

/** One activity type for every answer. The choice is stored in metadata. */
export function spotCheckActivity(answer: SpotAnswer): { response: SpotAnswer } {
  return { response: answer };
}

/** Keep the latest listing Navigate opened. A bad id leaves the previous one. */
export function rememberSpotCheck(
  current: PendingSpotCheck | null,
  locationId: string,
  name: string | null | undefined
): PendingSpotCheck | null {
  const id = locationId.trim().toLowerCase();
  if (!LISTING_ID.test(id)) return current;
  const place = (name ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  return { locationId: id, name: place };
}

export function parsePendingSpotCheck(raw: string | null | undefined): PendingSpotCheck | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as { locationId?: unknown; name?: unknown };
    if (!value || typeof value !== 'object' || typeof value.locationId !== 'string') return null;
    const name = typeof value.name === 'string' ? value.name : '';
    return rememberSpotCheck(null, value.locationId, name);
  } catch {
    return null;
  }
}
