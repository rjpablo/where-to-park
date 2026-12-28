import React from 'react';
import { Image, Linking, Platform, Pressable, StyleSheet } from 'react-native';
import { logActivity } from '../lib/activityLog';
import { customAdClickActivity, customAdSlotHeight, type CustomAd } from '../lib/customAds';
import { customAdImageUrl } from '../lib/storageUpload';
import { theme } from '../lib/theme';

function openCustomAdLink(url: string): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  void Linking.openURL(url);
}

/** One custom ad image in the AdMob slot for that type. The image keeps its aspect ratio. */
export function CustomAdSlot({
  ad,
  onFailed,
  testID = 'custom-ad',
}: {
  ad: CustomAd;
  onFailed?: () => void;
  testID?: string;
}) {
  const url = customAdImageUrl(ad.image_path);
  const height = customAdSlotHeight(ad.type);

  if (!url) return null;

  return (
    <Pressable
      onPress={() => {
        logActivity('custom_ad_click', customAdClickActivity(ad));
        openCustomAdLink(ad.link_url);
      }}
      accessibilityRole="link"
      accessibilityLabel="Ad"
      testID={testID}
      style={[styles.slot, { height }]}
    >
      <Image
        source={{ uri: url }}
        style={styles.image}
        resizeMode="contain"
        onError={() => onFailed?.()}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  slot: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
