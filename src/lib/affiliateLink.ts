/** Affiliate link opened from a listing pin, result card, or Navigate tap. */

export const DEFAULT_AFFILIATE_COOLDOWN_MINUTES = 5;

export type AffiliateLinkConfig = {
  url: string | null;
  cooldownMinutes: number;
};

export type AffiliateTapKind = 'listing' | 'navigate';

export type AffiliateTapDecision = {
  arm: boolean;
  openAffiliate: boolean;
  skipMaps: boolean;
};

const URL_PATTERN = /^https?:\/\/\S+$/i;

export function parseAffiliateLinkUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  return URL_PATTERN.test(url) ? url : null;
}

export function parseAffiliateCooldownMinutes(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > 1440) return DEFAULT_AFFILIATE_COOLDOWN_MINUTES;
  return n;
}

export function parseAffiliateLinkConfig(value: unknown): AffiliateLinkConfig {
  const row = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  return {
    url: parseAffiliateLinkUrl(row.url),
    cooldownMinutes: parseAffiliateCooldownMinutes(row.cooldown_minutes),
  };
}

/** Guests count as drivers. Admins never open the affiliate link. */
export function canOpenAffiliateLink(
  user: { is_admin?: boolean | null } | null | undefined
): boolean {
  return !user?.is_admin;
}

export function decideAffiliateTap(input: {
  kind: AffiliateTapKind;
  eligible: boolean;
  url: string | null;
  armed: boolean;
  lastOpenedAt: number | null;
  now: number;
  cooldownMinutes: number;
}): AffiliateTapDecision {
  if (!input.eligible) {
    return { arm: false, openAffiliate: false, skipMaps: false };
  }
  if (!input.armed) {
    return { arm: true, openAffiliate: false, skipMaps: false };
  }
  if (!input.url) {
    return { arm: false, openAffiliate: false, skipMaps: false };
  }
  const waitMs = parseAffiliateCooldownMinutes(input.cooldownMinutes) * 60 * 1000;
  if (input.lastOpenedAt != null && input.now - input.lastOpenedAt < waitMs) {
    return { arm: false, openAffiliate: false, skipMaps: false };
  }
  return {
    arm: false,
    openAffiliate: true,
    skipMaps: input.kind === 'navigate',
  };
}

export function affiliateOpenCountLabel(count: number): string {
  const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  return n === 1 ? 'Opened 1 time' : `Opened ${n} times`;
}

/** Read-only System Settings text for the saved affiliate link. */
export function affiliateLinkFieldLabel(url: string | null | undefined): string {
  const value = typeof url === 'string' ? url.trim() : '';
  return value || 'No affiliate link';
}

export function affiliateLastOpenedLabel(iso: string | null | undefined): string {
  if (!iso) return 'Not opened yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not opened yet';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d);
}
