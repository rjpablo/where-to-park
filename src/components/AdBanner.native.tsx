import React from 'react';
import { StyleSheet, View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { useBottomInset } from '../hooks/useBottomInset';
import { bannerUnitId, shouldShowAds } from '../lib/ads';
import { theme } from '../lib/theme';
import { useAuthStore } from '../stores/authStore';
import type { AdBannerProps } from './AdBanner';

const UNIT_ID = bannerUnitId(__DEV__, process.env.EXPO_PUBLIC_ADMOB_BANNER_ID);

/**
 * A standard-height AdMob banner for the bottom of a screen. It takes no space until an
 * ad has loaded. The navigation-bar inset sits outside the banner (see useBannerSlot),
 * so the ad is not left in the top half of a taller box. An anchored adaptive slot is
 * taller than many creatives, and the creative then sits above a blank band; the height
 * here is capped at a standard banner. Admins never get one. A failed load collapses it
 * for the rest of the screen's life.
 */
export function AdBanner({ onShownChange, testID = 'ad-banner' }: AdBannerProps) {
  const isAdmin = useAuthStore((s) => !!s.user?.is_admin);
  const show = shouldShowAds({ is_admin: isAdmin });
  const [loaded, setLoaded] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const inset = useBottomInset(0);
  const shown = show && loaded && !failed;

  React.useEffect(() => {
    onShownChange?.(shown);
  }, [shown, onShownChange]);

  if (!show || failed) return null;
  return (
    <View style={loaded ? inset : null} testID={testID}>
      <View style={styles.wrap}>
        <BannerAd
          unitId={UNIT_ID}
          size={BannerAdSize.INLINE_ADAPTIVE_BANNER}
          maxHeight={50}
          requestOptions={{ requestNonPersonalizedAdsOnly: false }}
          onAdLoaded={() => setLoaded(true)}
          onAdFailedToLoad={() => setFailed(true)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
});
