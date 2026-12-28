// Web (and any non-native) build: AdMob is native-only. An active custom banner
// ad fills the same slot. The Android/iOS banner is AdBanner.native.tsx.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useBottomInset } from '../hooks/useBottomInset';
import { useCustomAd } from '../hooks/useCustomAd';
import { shouldShowAds } from '../lib/ads';
import { theme } from '../lib/theme';
import { useAuthStore } from '../stores/authStore';
import { CustomAdSlot } from './CustomAdSlot';

export type AdBannerProps = {
  /** Called with true once an ad is on screen, false when it collapses or goes away. */
  onShownChange?: (shown: boolean) => void;
  testID?: string;
};

export function AdBanner({ onShownChange, testID = 'ad-banner' }: AdBannerProps) {
  const isAdmin = useAuthStore((s) => !!s.user?.is_admin);
  const show = shouldShowAds({ is_admin: isAdmin });
  const { ad, failed, setFailed } = useCustomAd('banner', show);
  const inset = useBottomInset(0);
  const shown = show && !!ad && !failed;

  React.useEffect(() => {
    onShownChange?.(shown);
  }, [shown, onShownChange]);

  if (!shown || !ad) return null;
  return (
    <View style={inset} testID={testID}>
      <View style={styles.wrap}>
        <CustomAdSlot ad={ad} onFailed={() => setFailed(true)} testID={`${testID}-image`} />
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
