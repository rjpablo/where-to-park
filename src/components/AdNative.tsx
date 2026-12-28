// Web (and any non-native) build: AdMob is native-only. An active custom native
// ad fills the same slot. The Android ad is AdNative.native.tsx.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useCustomAd } from '../hooks/useCustomAd';
import { shouldShowAds } from '../lib/ads';
import { theme } from '../lib/theme';
import { useAuthStore } from '../stores/authStore';
import { CustomAdSlot } from './CustomAdSlot';

export type AdNativeProps = {
  testID?: string;
};

export function AdNative({ testID = 'ad-native' }: AdNativeProps) {
  const isAdmin = useAuthStore((s) => !!s.user?.is_admin);
  const show = shouldShowAds({ is_admin: isAdmin });
  const { ad, failed, setFailed } = useCustomAd('native', show);

  if (!show || failed || !ad) return null;

  return (
    <View style={styles.wrap} testID={testID}>
      <CustomAdSlot ad={ad} onFailed={() => setFailed(true)} testID={`${testID}-image`} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: theme.spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    paddingBottom: theme.spacing.md,
  },
});
