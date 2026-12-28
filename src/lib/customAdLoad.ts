import {
  CUSTOM_AD_RENDER_DELAY_MS,
  customAdDelayFromRpc,
  parseCustomAds,
  type CustomAd,
} from './customAds';
import { supabase } from './supabase';

export type CustomAdFeed = {
  ads: CustomAd[];
  delayMs: number;
};

let cached: CustomAdFeed | null = null;
let pending: Promise<CustomAdFeed> | null = null;

export function clearCustomAdCache(): void {
  cached = null;
  pending = null;
}

/** Active custom ads and the render delay for the web slots. One in-flight request is shared. */
export async function loadActiveCustomAds(): Promise<CustomAdFeed> {
  if (cached) return cached;
  if (pending) return pending;
  pending = (async () => {
    const [adsResult, delayResult] = await Promise.all([
      supabase.rpc('get_custom_ads'),
      supabase.rpc('get_custom_ad_delay'),
    ]);
    const rows = adsResult.error ? [] : parseCustomAds(adsResult.data).filter((ad) => ad.active);
    const delayMs = delayResult.error
      ? CUSTOM_AD_RENDER_DELAY_MS
      : customAdDelayFromRpc(delayResult.data);
    cached = { ads: rows, delayMs };
    pending = null;
    return cached;
  })();
  return pending;
}
