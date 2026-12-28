import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import {
  CUSTOM_AD_LIST_TABS,
  CUSTOM_AD_RENDER_DELAY_MS,
  customAdDelayFromRpc,
  customAdListTabLabel,
  customAdsForTab,
  customAdTypeLabel,
  parseCustomAdDelayInput,
  parseCustomAds,
  type CustomAd,
  type CustomAdListTab,
} from '../../src/lib/customAds';
import { clearCustomAdCache } from '../../src/lib/customAdLoad';
import { customAdImageUrl } from '../../src/lib/storageUpload';
import { supabase } from '../../src/lib/supabase';
import { theme } from '../../src/lib/theme';
import { showToast } from '../../src/stores/toastStore';
import { useAuthStore } from '../../src/stores/authStore';

/** Admin › System Settings › Custom Ads. Add, edit, or delete web ads, grouped by type. */
export default function CustomAdsScreen() {
  const router = useRouter();
  const bottomInset = useBottomInset(theme.spacing.lg);
  const user = useAuthStore((s) => s.user);
  const [ads, setAds] = useState<CustomAd[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteAd, setDeleteAd] = useState<CustomAd | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [tab, setTab] = useState<CustomAdListTab>('all');
  const [delayText, setDelayText] = useState(String(CUSTOM_AD_RENDER_DELAY_MS));
  const [savedDelayText, setSavedDelayText] = useState(String(CUSTOM_AD_RENDER_DELAY_MS));
  const [delayEditing, setDelayEditing] = useState(false);
  const [delaySaving, setDelaySaving] = useState(false);
  const delayEditingRef = React.useRef(false);
  delayEditingRef.current = delayEditing;
  const shown = customAdsForTab(ads, tab);

  const load = React.useCallback(async () => {
    setError(null);
    const [adsResult, delayResult] = await Promise.all([
      supabase.rpc('admin_list_custom_ads'),
      supabase.rpc('get_custom_ad_delay'),
    ]);
    if (adsResult.error || adsResult.data?.error) {
      setError(adsResult.error?.message || String(adsResult.data?.error) || 'Could not load custom ads');
      setAds([]);
    } else {
      setAds(parseCustomAds(adsResult.data));
    }
    if (!delayResult.error) {
      const next = String(customAdDelayFromRpc(delayResult.data));
      setSavedDelayText(next);
      if (!delayEditingRef.current) setDelayText(next);
    }
    setLoaded(true);
  }, []);

  const saveDelay = async () => {
    const parsed = parseCustomAdDelayInput(delayText);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    setDelaySaving(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_set_custom_ad_delay', {
      p_delay_ms: parsed.delayMs,
    });
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error) || 'Could not save the delay');
    } else {
      const next = String(customAdDelayFromRpc(data));
      setDelayText(next);
      setSavedDelayText(next);
      setDelayEditing(false);
      clearCustomAdCache();
      showToast('Delay saved', 'success');
    }
    setDelaySaving(false);
  };

  useFocusEffect(
    React.useCallback(() => {
      if (user?.is_admin) void load();
    }, [load, user?.is_admin])
  );

  const confirmDelete = async () => {
    if (!deleteAd) return;
    setDeleting(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_delete_custom_ad', {
      p_id: deleteAd.id,
    });
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
    } else {
      if (typeof data?.image_path === 'string' && data.image_path) {
        await supabase.storage.from('custom-ad-images').remove([data.image_path]);
      }
      setDeleteAd(null);
      showToast('Custom ad deleted', 'success');
      await load();
    }
    setDeleting(false);
  };

  if (!user?.is_admin) {
    return (
      <View style={styles.container} testID="custom-ads-denied">
        <Text style={styles.meta}>Admins only</Text>
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={bottomInset}
        testID={loaded ? 'custom-ads-ready' : 'custom-ads-loading'}
      >
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Text style={styles.label}>Delay (milliseconds)</Text>
        <View style={styles.delayRow}>
          <TextInput
            value={delayText}
            onChangeText={setDelayText}
            keyboardType="number-pad"
            editable={delayEditing && loaded && !delaySaving}
            style={styles.delayInput}
            accessibilityLabel="Custom ad delay in milliseconds"
            testID="custom-ads-delay"
          />
          {delayEditing ? (
            <Button
              title="Save"
              onPress={() => void saveDelay()}
              loading={delaySaving}
              disabled={!loaded}
              testID="custom-ads-delay-save"
            />
          ) : (
            <Button
              title="Edit"
              variant="outline"
              onPress={() => {
                setDelayText(savedDelayText);
                setError(null);
                setDelayEditing(true);
              }}
              disabled={!loaded}
              testID="custom-ads-delay-edit"
            />
          )}
        </View>
        <Text style={styles.hint}>
          How long the website waits before a custom ad appears. A whole number from 0 to 10000. The
          default is 1000.
        </Text>
        <View style={styles.tabs} accessibilityRole="tablist" testID="custom-ads-tabs">
          {CUSTOM_AD_LIST_TABS.map((key) => (
            <TouchableOpacity
              key={key}
              style={[styles.tab, tab === key && styles.tabActive]}
              onPress={() => setTab(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === key }}
              testID={`custom-ads-tab-${key}`}
            >
              <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>
                {customAdListTabLabel(key)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {!loaded ? (
          <Text style={styles.meta}>Loading…</Text>
        ) : shown.length === 0 ? (
          <Text style={styles.meta} testID="custom-ads-empty">
            {tab === 'all' ? 'No custom ads yet.' : `No ${customAdListTabLabel(tab)} ads yet.`}
          </Text>
        ) : (
          shown.map((ad) => {
            const imageUrl = customAdImageUrl(ad.image_path);
            return (
              <View key={ad.id} style={styles.card} testID={`custom-ad-${ad.id}`}>
                <View style={styles.copy}>
                  <Text style={styles.place}>{customAdTypeLabel(ad.type)}</Text>
                  <Text style={styles.meta}>{ad.active ? 'Active' : 'Inactive'}</Text>
                  <Text style={styles.meta}>{ad.link_url}</Text>
                  <View style={styles.row}>
                    <Button
                      title="Edit"
                      variant="outline"
                      onPress={() =>
                        router.push({
                          pathname: '/admin/custom-ad',
                          params: { id: ad.id },
                        })
                      }
                      style={styles.rowButton}
                      testID={`custom-ad-edit-${ad.id}`}
                    />
                    <Button
                      title="Delete"
                      variant="dangerOutline"
                      onPress={() => setDeleteAd(ad)}
                      style={styles.rowButton}
                      testID={`custom-ad-delete-${ad.id}`}
                    />
                  </View>
                </View>
                {imageUrl ? (
                  <Image
                    source={{ uri: imageUrl }}
                    style={styles.thumb}
                    resizeMode="contain"
                    testID={`custom-ad-image-${ad.id}`}
                  />
                ) : (
                  <View style={styles.thumb} />
                )}
              </View>
            );
          })
        )}
        <Button
          title="+ Add"
          onPress={() => router.push('/admin/custom-ad')}
          testID="custom-ads-add"
        />
      </ScrollView>
      <Modal
        visible={!!deleteAd}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteAd(null);
        }}
      >
        <Pressable
          style={styles.deleteBackdrop}
          onPress={() => {
            if (!deleting) setDeleteAd(null);
          }}
        >
          <Pressable style={styles.deleteDialog} testID="custom-ad-delete-dialog">
            <Text style={styles.place}>Delete this custom ad?</Text>
            <Text style={styles.meta}>The website will stop showing this ad.</Text>
            <Button
              title="Delete"
              variant="danger"
              onPress={() => void confirmDelete()}
              loading={deleting}
              testID="custom-ad-delete-confirm"
            />
            <Button
              title="Keep it"
              variant="outline"
              onPress={() => setDeleteAd(null)}
              disabled={deleting}
              testID="custom-ad-delete-keep"
            />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.lg, backgroundColor: theme.colors.background },
  label: { ...theme.typography.body, fontWeight: '600', marginBottom: theme.spacing.sm },
  delayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  delayInput: {
    ...theme.typography.body,
    flex: 1,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
  },
  hint: {
    ...theme.typography.caption,
    color: theme.colors.text.tertiary,
    marginBottom: theme.spacing.md,
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.md,
  },
  tab: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: theme.colors.primary },
  tabText: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, fontWeight: '600' },
  tabTextActive: { color: theme.colors.primary },
  card: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    backgroundColor: theme.colors.surface,
  },
  copy: { flex: 1 },
  place: { ...theme.typography.body, fontWeight: '600', marginBottom: theme.spacing.sm },
  meta: {
    ...theme.typography.caption,
    color: theme.colors.text.tertiary,
    marginBottom: theme.spacing.md,
  },
  row: { flexDirection: 'row', gap: theme.spacing.sm },
  rowButton: { flex: 1 },
  thumb: {
    width: 96,
    height: 50,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.surfaceDark,
  },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginBottom: theme.spacing.sm,
  },
  deleteBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  deleteDialog: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
});
