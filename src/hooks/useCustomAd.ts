import { useEffect, useState } from 'react';
import { loadActiveCustomAds } from '../lib/customAdLoad';
import {
  customAdRenderWaitMs,
  pickCustomAd,
  type CustomAd,
  type CustomAdType,
} from '../lib/customAds';

/** Load one active custom ad of this type, then wait out the render delay. */
export function useCustomAd(type: CustomAdType, enabled: boolean) {
  const [ad, setAd] = useState<CustomAd | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setAd(null);
    setFailed(false);
    if (!enabled) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const started = Date.now();
    void loadActiveCustomAds().then(({ ads, delayMs }) => {
      if (!live) return;
      const picked = pickCustomAd(ads, type);
      if (!picked) return;
      const wait = customAdRenderWaitMs(Date.now() - started, delayMs);
      timer = setTimeout(() => {
        if (live) setAd(picked);
      }, wait);
    });
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [enabled, type]);

  return { ad, failed, setFailed };
}
