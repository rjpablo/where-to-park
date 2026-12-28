import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import {
  NativeAd,
  NativeAdView,
  NativeAsset,
  NativeAssetType,
  NativeMediaView,
} from 'react-native-google-mobile-ads';
import { nativeUnitId, shouldShowAds } from '../lib/ads';
import { theme } from '../lib/theme';
import { useAuthStore } from '../stores/authStore';
import type { AdNativeProps } from './AdNative';

const UNIT_ID = nativeUnitId(__DEV__, process.env.EXPO_PUBLIC_ADMOB_NATIVE_ID);

/**
 * One AdMob native ad. It takes no space until an ad has loaded. A failed load
 * leaves no gap. Admins never get one.
 */
export function AdNative({ testID = 'ad-native' }: AdNativeProps) {
  const isAdmin = useAuthStore((s) => !!s.user?.is_admin);
  const show = shouldShowAds({ is_admin: isAdmin });
  const [nativeAd, setNativeAd] = useState<NativeAd | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!show) return;
    let alive = true;
    const current = { ad: null as NativeAd | null };
    NativeAd.createForAdRequest(UNIT_ID, { requestNonPersonalizedAdsOnly: false })
      .then((loaded) => {
        if (!alive) {
          loaded.destroy();
          return;
        }
        current.ad = loaded;
        setNativeAd(loaded);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      current.ad?.destroy();
      current.ad = null;
    };
  }, [show]);

  if (!show || failed || !nativeAd) return null;

  const iconUrl = nativeAd.icon?.url;
  const showMedia = nativeAd.mediaContent != null && nativeAd.mediaContent.aspectRatio > 0;

  return (
    <View style={styles.wrap} testID={testID}>
      <NativeAdView nativeAd={nativeAd} style={styles.ad}>
        <Text style={styles.badge}>Ad</Text>
        <View style={styles.row}>
          {iconUrl ? (
            <NativeAsset assetType={NativeAssetType.ICON}>
              <Image source={{ uri: iconUrl }} style={styles.icon} />
            </NativeAsset>
          ) : null}
          <View style={styles.copy}>
            <NativeAsset assetType={NativeAssetType.HEADLINE}>
              <Text style={styles.headline} numberOfLines={2}>
                {nativeAd.headline}
              </Text>
            </NativeAsset>
            {nativeAd.body ? (
              <NativeAsset assetType={NativeAssetType.BODY}>
                <Text style={styles.body} numberOfLines={2}>
                  {nativeAd.body}
                </Text>
              </NativeAsset>
            ) : null}
          </View>
        </View>
        {showMedia ? (
          <View style={styles.mediaClip}>
            <NativeMediaView style={styles.media} resizeMode="cover" />
          </View>
        ) : null}
        {nativeAd.callToAction ? (
          <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
            <Text style={styles.cta} numberOfLines={1}>
              {nativeAd.callToAction}
            </Text>
          </NativeAsset>
        ) : null}
      </NativeAdView>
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
  ad: { width: '100%' },
  badge: {
    alignSelf: 'flex-start',
    marginBottom: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.text.tertiary,
    borderRadius: theme.borderRadius.sm,
    color: theme.colors.text.secondary,
    fontSize: 10,
    fontWeight: '700',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  icon: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.sm,
    marginRight: theme.spacing.sm,
    backgroundColor: theme.colors.surface,
  },
  copy: { flex: 1 },
  headline: { ...theme.typography.bodySmall, fontWeight: '700', color: theme.colors.text.primary },
  body: { ...theme.typography.caption, color: theme.colors.text.secondary, marginTop: 2 },
  mediaClip: {
    height: 140,
    marginTop: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
    backgroundColor: theme.colors.surface,
  },
  media: { width: '100%', height: 140 },
  cta: {
    marginTop: theme.spacing.sm,
    overflow: 'hidden',
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.primary,
    color: theme.colors.text.inverse,
    textAlign: 'center',
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    fontWeight: '700',
  },
});
