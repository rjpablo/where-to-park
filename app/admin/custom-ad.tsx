import React, { useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import {
  customAdFormError,
  customAdSlotHeight,
  customAdTypeLabel,
  parseCustomAds,
  type CustomAdType,
} from '../../src/lib/customAds';
import { firstParam } from '../../src/lib/params';
import { customAdImageUrl, uploadCustomAdImage } from '../../src/lib/storageUpload';
import { supabase } from '../../src/lib/supabase';
import { theme } from '../../src/lib/theme';
import { showToast } from '../../src/stores/toastStore';
import { useAuthStore } from '../../src/stores/authStore';
import { pickProcessedImage, type ProcessedImage } from '../../src/utils/processImage';

const TYPE_OPTIONS = [
  { value: 'banner' as const, label: 'Banner' },
  { value: 'native' as const, label: 'Native' },
];

/** Admin › System Settings › Custom Ad Details. */
export default function CustomAdDetailsScreen() {
  const router = useRouter();
  const bottomInset = useBottomInset(theme.spacing.lg);
  const user = useAuthStore((s) => s.user);
  const id = firstParam(useLocalSearchParams<{ id?: string }>().id);
  const [type, setType] = useState<CustomAdType | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [active, setActive] = useState(true);
  const [imagePath, setImagePath] = useState<string | null>(null);
  const [photo, setPhoto] = useState<ProcessedImage | null>(null);
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typeOpen, setTypeOpen] = useState(false);

  React.useEffect(() => {
    if (!id || !user?.is_admin) {
      setLoading(false);
      return;
    }
    let live = true;
    (async () => {
      const { data, error: rpcError } = await supabase.rpc('admin_list_custom_ads');
      if (!live) return;
      if (rpcError || data?.error) {
        setError(rpcError?.message || String(data?.error) || 'Could not load this custom ad.');
        setLoading(false);
        return;
      }
      const row = parseCustomAds(data).find((item) => item.id === id);
      if (!row) {
        setError('This custom ad is no longer available.');
        setLoading(false);
        return;
      }
      setType(row.type);
      setLinkUrl(row.link_url);
      setActive(row.active);
      setImagePath(row.image_path);
      setLoading(false);
    })();
    return () => {
      live = false;
    };
  }, [id, user?.is_admin]);

  const pickImage = async () => {
    setError(null);
    try {
      const picked = await pickProcessedImage({ crop: false });
      if (picked) setPhoto(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not attach the image.');
    }
  };

  const save = async () => {
    const formError = customAdFormError({
      type,
      hasImage: !!photo || !!imagePath,
      linkUrl,
    });
    if (formError || !type) {
      setError(formError || 'Choose Banner or Native.');
      return;
    }
    setSaving(true);
    setError(null);
    const adId = id || Crypto.randomUUID();
    let nextPath = imagePath;
    if (photo) {
      const uploaded = await uploadCustomAdImage({
        adId,
        base64: photo.base64,
        contentType: photo.contentType,
      });
      if (uploaded.error || !uploaded.path) {
        setSaving(false);
        setError(uploaded.error || 'Could not upload the image.');
        return;
      }
      nextPath = uploaded.path;
    }
    const { data, error: rpcError } = await supabase.rpc('admin_save_custom_ad', {
      p_type: type,
      p_image_path: nextPath,
      p_link_url: linkUrl.trim(),
      p_active: active,
      p_id: adId,
    });
    setSaving(false);
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
      return;
    }
    showToast(id ? 'Custom ad saved' : 'Custom ad added', 'success');
    router.replace('/admin/custom-ads');
  };

  if (!user?.is_admin) {
    return (
      <View style={styles.container} testID="custom-ad-denied">
        <Text style={styles.meta}>Admins only</Text>
      </View>
    );
  }

  const preview = photo?.uri || customAdImageUrl(imagePath);
  const previewHeight = type ? customAdSlotHeight(type) : 50;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID={loading ? 'custom-ad-loading' : 'custom-ad-ready'}
    >
      {error ? (
        <Text style={styles.error} testID="custom-ad-error">
          {error}
        </Text>
      ) : null}
      <Text style={styles.label}>Type</Text>
      <TouchableOpacity
        onPress={() => setTypeOpen(true)}
        style={styles.input}
        accessibilityRole="button"
        accessibilityLabel="Type"
        testID="custom-ad-type"
      >
        <Text style={type ? styles.choice : styles.placeholder}>
          {type ? customAdTypeLabel(type) : 'Choose type'}
        </Text>
      </TouchableOpacity>
      <Text style={styles.label}>Image</Text>
      {preview ? (
        <View style={[styles.preview, { height: previewHeight }]} testID="custom-ad-image-preview">
          <Image source={{ uri: preview }} style={styles.previewImage} resizeMode="contain" />
        </View>
      ) : null}
      <TouchableOpacity
        onPress={() => void pickImage()}
        style={styles.attach}
        accessibilityRole="button"
        testID="custom-ad-image-pick"
      >
        <Text style={styles.attachText}>{preview ? 'Change image' : 'Select image'}</Text>
      </TouchableOpacity>
      <Text style={styles.label}>Link</Text>
      <TextInput
        value={linkUrl}
        onChangeText={setLinkUrl}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!loading && !saving}
        style={styles.input}
        accessibilityLabel="Link"
        testID="custom-ad-link"
      />
      <View style={styles.activeRow}>
        <Text style={styles.label}>{active ? 'Active' : 'Inactive'}</Text>
        <Switch
          value={active}
          onValueChange={setActive}
          disabled={loading || saving}
          testID="custom-ad-active"
        />
      </View>
      <Button
        title="Submit"
        onPress={() => void save()}
        loading={saving}
        disabled={loading}
        testID="custom-ad-submit"
      />
      <Modal
        visible={typeOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTypeOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setTypeOpen(false)}>
          <View style={styles.menu} testID="custom-ad-type-menu">
            {TYPE_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.value}
                style={styles.menuItem}
                onPress={() => {
                  setType(option.value);
                  setTypeOpen(false);
                }}
                testID={`custom-ad-type-${option.value}`}
              >
                <Text style={styles.choice}>{option.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.lg, backgroundColor: theme.colors.background },
  label: { ...theme.typography.body, fontWeight: '600', marginBottom: theme.spacing.sm },
  input: {
    ...theme.typography.body,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  choice: { ...theme.typography.body, color: theme.colors.text.primary },
  placeholder: { ...theme.typography.body, color: theme.colors.text.tertiary },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  menu: {
    backgroundColor: theme.colors.background,
    borderRadius: theme.borderRadius.md,
    paddingVertical: theme.spacing.sm,
  },
  menuItem: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md },
  preview: {
    width: '100%',
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
    marginBottom: theme.spacing.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: { width: '100%', height: '100%' },
  attach: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
  },
  attachText: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
  activeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.lg,
  },
  meta: { ...theme.typography.body, color: theme.colors.text.secondary },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginBottom: theme.spacing.sm,
  },
});
