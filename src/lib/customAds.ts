/** Custom web ads that stand in for AdMob banner and native ads. Import-free for unit tests. */

export const CUSTOM_AD_TYPES = ['banner', 'native'] as const;
export type CustomAdType = (typeof CUSTOM_AD_TYPES)[number];

/** Same height as the AdMob banner slot (`maxHeight` 50). Width is the screen. */
export const CUSTOM_AD_BANNER_HEIGHT = 50;

/** Same height as the AdMob native media slot. Width is the screen. */
export const CUSTOM_AD_NATIVE_HEIGHT = 140;

/** Default wait after the slot starts before the custom ad is drawn. */
export const CUSTOM_AD_RENDER_DELAY_MS = 1000;
export const CUSTOM_AD_DELAY_MIN_MS = 0;
export const CUSTOM_AD_DELAY_MAX_MS = 10000;

/** A saved delay, or the default when the value is missing or out of range. */
export function parseCustomAdDelayMs(value: unknown): number {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\d+$/.test(value.trim())
        ? Number(value.trim())
        : NaN;
  if (!Number.isInteger(n) || n < CUSTOM_AD_DELAY_MIN_MS || n > CUSTOM_AD_DELAY_MAX_MS) {
    return CUSTOM_AD_RENDER_DELAY_MS;
  }
  return n;
}

/** Admin entry: a whole number of milliseconds from 0 to 10000. */
export function parseCustomAdDelayInput(raw: string): { delayMs: number } | { error: string } {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return { error: 'Enter a whole number of milliseconds.' };
  const delayMs = Number(text);
  if (delayMs < CUSTOM_AD_DELAY_MIN_MS || delayMs > CUSTOM_AD_DELAY_MAX_MS) {
    return {
      error: `Enter a delay from ${CUSTOM_AD_DELAY_MIN_MS} to ${CUSTOM_AD_DELAY_MAX_MS} milliseconds.`,
    };
  }
  return { delayMs };
}

export function customAdDelayFromRpc(data: unknown): number {
  if (!data || typeof data !== 'object') return CUSTOM_AD_RENDER_DELAY_MS;
  return parseCustomAdDelayMs((data as { delay_ms?: unknown }).delay_ms);
}

/** Remaining wait before a custom ad may render. Load time counts toward the delay. */
export function customAdRenderWaitMs(
  elapsedMs: number,
  delayMs: number = CUSTOM_AD_RENDER_DELAY_MS
): number {
  const delay = parseCustomAdDelayMs(delayMs);
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return delay;
  return Math.max(0, delay - elapsedMs);
}

export type CustomAd = {
  id: string;
  type: CustomAdType;
  image_path: string;
  link_url: string;
  active: boolean;
};

const URL_PATTERN = /^https?:\/\/\S+$/i;

export function parseCustomAdType(value: unknown): CustomAdType | null {
  return value === 'banner' || value === 'native' ? value : null;
}

export function customAdTypeLabel(type: string | null | undefined): string {
  if (type === 'native') return 'Native';
  if (type === 'banner') return 'Banner';
  return '';
}

export function customAdSlotHeight(type: CustomAdType): number {
  return type === 'native' ? CUSTOM_AD_NATIVE_HEIGHT : CUSTOM_AD_BANNER_HEIGHT;
}

export function parseCustomAdUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  return URL_PATTERN.test(url) ? url : null;
}

export function parseCustomAd(value: unknown): CustomAd | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const type = parseCustomAdType(row.type);
  const id = typeof row.id === 'string' ? row.id : '';
  const imagePath = typeof row.image_path === 'string' ? row.image_path.trim() : '';
  const linkUrl = parseCustomAdUrl(row.link_url);
  if (!id || !type || !imagePath || !linkUrl) return null;
  return {
    id,
    type,
    image_path: imagePath,
    link_url: linkUrl,
    active: row.active !== false,
  };
}

export function parseCustomAds(value: unknown): CustomAd[] {
  if (!Array.isArray(value)) return [];
  const rows: CustomAd[] = [];
  for (const item of value) {
    const row = parseCustomAd(item);
    if (row) rows.push(row);
  }
  return rows;
}

export function customAdFormError(input: {
  type?: string | null;
  hasImage?: boolean | null;
  linkUrl?: string | null;
}): string | null {
  if (!parseCustomAdType(input.type)) return 'Choose Banner or Native.';
  if (!input.hasImage) return 'Add an image.';
  if (!parseCustomAdUrl(input.linkUrl)) return 'Enter a link that starts with http:// or https://.';
  return null;
}

/** Active ads of one type, in saved order. */
export function activeCustomAdsOfType(ads: CustomAd[], type: CustomAdType): CustomAd[] {
  return ads.filter((ad) => ad.active && ad.type === type);
}

/** Payload stored when a custom ad is tapped. */
export function customAdClickActivity(ad: CustomAd): {
  source: CustomAdType;
  metadata: { ad_id: string; ad_type: CustomAdType };
} {
  return {
    source: ad.type,
    metadata: { ad_id: ad.id, ad_type: ad.type },
  };
}

export function customAdTypeCounts(
  ads: CustomAd[],
  type: CustomAdType
): { active: number; total: number } {
  let active = 0;
  let total = 0;
  for (const ad of ads) {
    if (ad.type !== type) continue;
    total += 1;
    if (ad.active) active += 1;
  }
  return { active, total };
}

/** System Settings line: how many ads of this type are active. */
export function customAdTypeActiveLabel(ads: CustomAd[], type: CustomAdType): string {
  const { active, total } = customAdTypeCounts(ads, type);
  return `${customAdTypeLabel(type)}: ${active} of ${total} active`;
}

export const CUSTOM_AD_LIST_TABS = ['all', 'banner', 'native'] as const;
export type CustomAdListTab = (typeof CUSTOM_AD_LIST_TABS)[number];

export function customAdListTabLabel(tab: CustomAdListTab): string {
  if (tab === 'all') return 'All';
  return customAdTypeLabel(tab);
}

/** Ads shown on one Custom Ads tab. All keeps every type. */
export function customAdsForTab(ads: CustomAd[], tab: CustomAdListTab): CustomAd[] {
  if (tab === 'all') return ads;
  return ads.filter((ad) => ad.type === tab);
}

/** One active ad of that type. `pick` is 0..1; omit it to use Math.random. */
export function pickCustomAd(
  ads: CustomAd[],
  type: CustomAdType,
  pick: number = Math.random()
): CustomAd | null {
  const matches = activeCustomAdsOfType(ads, type);
  if (matches.length === 0) return null;
  const index = Math.min(matches.length - 1, Math.max(0, Math.floor(pick * matches.length)));
  return matches[index] ?? null;
}
