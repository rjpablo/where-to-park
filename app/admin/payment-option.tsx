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
import * as Crypto from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import { firstParam } from '../../src/lib/params';
import {
  parsePaymentOptions,
  paymentOptionFormError,
  paymentOptionTypeLabel,
  type PaymentOptionType,
} from '../../src/lib/paymentOptions';
import { paymentOptionQrUrl, uploadPaymentOptionQr } from '../../src/lib/storageUpload';
import { supabase } from '../../src/lib/supabase';
import { theme } from '../../src/lib/theme';
import { showToast } from '../../src/stores/toastStore';
import { useAuthStore } from '../../src/stores/authStore';
import { pickProcessedImage, type ProcessedImage } from '../../src/utils/processImage';

const TYPE_OPTIONS = [
  { value: 'gcash' as const, label: 'GCash' },
  { value: 'maya' as const, label: 'Maya' },
];

/** Admin › System Settings › Payment Option Details. */
export default function PaymentOptionDetailsScreen() {
  const router = useRouter();
  const bottomInset = useBottomInset(theme.spacing.lg);
  const user = useAuthStore((s) => s.user);
  const id = firstParam(useLocalSearchParams<{ id?: string }>().id);
  const [type, setType] = useState<PaymentOptionType | null>(null);
  const [accountName, setAccountName] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [qrPath, setQrPath] = useState<string | null>(null);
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
      const { data, error: rpcError } = await supabase.rpc('get_payment_options');
      if (!live) return;
      if (rpcError) {
        setError(rpcError.message || 'Could not load this payment option.');
        setLoading(false);
        return;
      }
      const row = parsePaymentOptions(data).find((item) => item.id === id);
      if (!row) {
        setError('This payment option is no longer available.');
        setLoading(false);
        return;
      }
      setType(row.type);
      setAccountName(row.account_name);
      setAccountNo(row.account_no);
      setQrPath(row.qr_path);
      setLoading(false);
    })();
    return () => {
      live = false;
    };
  }, [id, user?.is_admin]);

  const pickQr = async () => {
    setError(null);
    try {
      const picked = await pickProcessedImage({ crop: false });
      if (picked) setPhoto(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not attach the QR code.');
    }
  };

  const save = async () => {
    const formError = paymentOptionFormError({
      type,
      accountName,
      accountNo,
      hasQr: !!photo || !!qrPath,
    });
    if (formError || !type) {
      setError(formError || 'Choose GCash or Maya.');
      return;
    }
    setSaving(true);
    setError(null);
    const optionId = id || Crypto.randomUUID();
    let nextPath = qrPath;
    if (photo) {
      const uploaded = await uploadPaymentOptionQr({
        optionId,
        base64: photo.base64,
        contentType: photo.contentType,
      });
      if (uploaded.error || !uploaded.path) {
        setSaving(false);
        setError(uploaded.error || 'Could not upload the QR code.');
        return;
      }
      nextPath = uploaded.path;
    }
    const { data, error: rpcError } = await supabase.rpc('admin_save_payment_option', {
      p_type: type,
      p_account_name: accountName.trim(),
      p_account_no: accountNo.trim(),
      p_qr_path: nextPath,
      p_id: optionId,
    });
    setSaving(false);
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
      return;
    }
    showToast(id ? 'Payment option saved' : 'Payment option added', 'success');
    router.replace('/admin/settings');
  };

  if (!user?.is_admin) {
    return (
      <View style={styles.container} testID="payment-option-denied">
        <Text style={styles.meta}>Admins only</Text>
      </View>
    );
  }

  const preview = photo?.uri || paymentOptionQrUrl(qrPath);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID={loading ? 'payment-option-loading' : 'payment-option-ready'}
    >
      {error ? (
        <Text style={styles.error} testID="payment-option-error">
          {error}
        </Text>
      ) : null}
      <Text style={styles.label}>Type</Text>
      <TouchableOpacity
        onPress={() => setTypeOpen(true)}
        style={styles.input}
        accessibilityRole="button"
        accessibilityLabel="Type"
        testID="payment-option-type"
      >
        <Text style={type ? styles.choice : styles.placeholder}>
          {type ? paymentOptionTypeLabel(type) : 'Choose type'}
        </Text>
      </TouchableOpacity>
      <Text style={styles.label}>Account Name</Text>
      <TextInput
        value={accountName}
        onChangeText={setAccountName}
        editable={!loading && !saving}
        style={styles.input}
        accessibilityLabel="Account Name"
        testID="payment-option-account-name"
      />
      <Text style={styles.label}>Account No</Text>
      <TextInput
        value={accountNo}
        onChangeText={(value) => setAccountNo(value.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        editable={!loading && !saving}
        style={styles.input}
        accessibilityLabel="Account No"
        testID="payment-option-account-no"
      />
      <Text style={styles.label}>QR Code</Text>
      {preview ? (
        <Image
          source={{ uri: preview }}
          style={styles.preview}
          testID="payment-option-qr-preview"
        />
      ) : null}
      <TouchableOpacity
        onPress={() => void pickQr()}
        style={styles.attach}
        accessibilityRole="button"
        testID="payment-option-qr-pick"
      >
        <Text style={styles.attachText}>{preview ? 'Change QR code' : 'Select QR code'}</Text>
      </TouchableOpacity>
      <Button
        title="Submit"
        onPress={() => void save()}
        loading={saving}
        disabled={loading}
        testID="payment-option-submit"
      />
      <Modal
        visible={typeOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTypeOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setTypeOpen(false)}>
          <View style={styles.menu} testID="payment-option-type-menu">
            {TYPE_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.value}
                style={styles.menuItem}
                onPress={() => {
                  setType(option.value);
                  setTypeOpen(false);
                }}
                testID={`payment-option-type-${option.value}`}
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
    width: 160,
    height: 160,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
    marginBottom: theme.spacing.sm,
  },
  attach: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    alignItems: 'center',
    marginBottom: theme.spacing.lg,
  },
  attachText: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
  meta: { ...theme.typography.body, color: theme.colors.text.secondary },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginBottom: theme.spacing.sm,
  },
});
