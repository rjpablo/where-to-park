import React from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../../src/components/Button';
import { useBottomInset } from '../../../src/hooks/useBottomInset';
import { firstParam } from '../../../src/lib/params';
import { canDriverPayReservation, reservationErrorMessage } from '../../../src/lib/reservations';
import { uploadPaymentReceipt } from '../../../src/lib/storageUpload';
import { supabase } from '../../../src/lib/supabase';
import { theme } from '../../../src/lib/theme';
import { showToast } from '../../../src/stores/toastStore';
import { useAuthStore } from '../../../src/stores/authStore';
import { formatLocalDateTime, formatPeso } from '../../../src/utils/formatters';
import { pickProcessedImage, type ProcessedImage } from '../../../src/utils/processImage';

type SessionRow = {
  id: string;
  driver_id: string;
  approval_status: string | null;
  cancelled_at: string | null;
  is_reservation: boolean | null;
  reservation_fee: number | string | null;
  payment_submitted_at: string | null;
  payment_confirmed_at: string | null;
  valid_until: string | null;
  auto_cancelled_at: string | null;
  status: string;
};

/** Driver pays the reservation fee and attaches proof of payment. */
export default function MakePaymentScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const id = firstParam(useLocalSearchParams<{ id?: string }>().id);
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const [row, setRow] = React.useState<SessionRow | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [photo, setPhoto] = React.useState<ProcessedImage | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    if (!initialized || user) return;
    router.replace(`/auth?next=${encodeURIComponent(`/sessions/pay/${id}`)}`);
  }, [initialized, user, id, router]);

  React.useEffect(() => {
    if (!id || !user) return;
    let live = true;
    (async () => {
      setLoading(true);
      const { data, error: fetchError } = await supabase
        .from('parking_sessions')
        .select(
          'id, driver_id, approval_status, cancelled_at, is_reservation, reservation_fee, payment_submitted_at, payment_confirmed_at, valid_until, auto_cancelled_at, status'
        )
        .eq('id', id)
        .eq('driver_id', user.id)
        .maybeSingle();
      if (!live) return;
      if (fetchError || !data) {
        setError('Could not open this payment.');
        setRow(null);
      } else {
        setError(null);
        setRow(data as SessionRow);
      }
      setLoading(false);
    })();
    return () => {
      live = false;
    };
  }, [id, user]);

  const attach = async () => {
    setError(null);
    try {
      const picked = await pickProcessedImage({ crop: false });
      if (picked) setPhoto(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not attach the photo.');
    }
  };

  const submit = async () => {
    if (!id || !photo) return;
    setSaving(true);
    setError(null);
    const uploaded = await uploadPaymentReceipt({
      sessionId: id,
      filename: photo.filename,
      base64: photo.base64,
      contentType: photo.contentType,
    });
    setSaving(false);
    if (uploaded.error) {
      setError(reservationErrorMessage(uploaded.error));
      return;
    }
    showToast('Proof of payment submitted', 'success');
    router.replace(`/sessions/${id}` as never);
  };

  if (!initialized || !user || loading) {
    return (
      <View style={[styles.container, styles.centered]} testID="make-payment-loading">
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  if (!row || !canDriverPayReservation(row)) {
    return (
      <View style={[styles.container, styles.centered]} testID="make-payment-missing">
        <Text style={styles.error}>{error || 'This payment is no longer open.'}</Text>
      </View>
    );
  }

  const fee = row.reservation_fee != null ? Number(row.reservation_fee) : null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID="make-payment-ready"
    >
      <Text style={styles.title}>Make Payment</Text>
      {fee != null ? (
        <Text style={styles.line} testID="make-payment-fee">
          Reservation fee: {formatPeso(fee)}
        </Text>
      ) : null}
      <Text style={styles.note}>This reservation fee is non-refundable.</Text>
      {row.valid_until ? (
        <Text style={styles.line} testID="make-payment-valid">
          Valid until {formatLocalDateTime(row.valid_until)}
        </Text>
      ) : null}
      <Text style={styles.label}>Attach proof of payment</Text>
      {photo ? (
        <View>
          <Image source={{ uri: photo.uri }} style={styles.thumb} testID="make-payment-thumb" />
          <View style={styles.photoActions}>
            <Button title="Edit" variant="outline" onPress={attach} testID="make-payment-edit" />
            <Button
              title="Remove"
              variant="outline"
              onPress={() => setPhoto(null)}
              testID="make-payment-remove"
            />
          </View>
        </View>
      ) : (
        <TouchableOpacity
          onPress={attach}
          style={styles.attach}
          accessibilityRole="button"
          testID="make-payment-attach"
        >
          <Text style={styles.attachText}>Attach proof of payment</Text>
        </TouchableOpacity>
      )}
      <View style={styles.options} testID="make-payment-options">
        <Text style={styles.label}>Payment Options</Text>
        <Text style={styles.note}>GCash and Maya QR codes will be added here later.</Text>
      </View>
      {error ? (
        <Text style={styles.error} testID="make-payment-error">
          {error}
        </Text>
      ) : null}
      <Button
        title="Submit"
        onPress={submit}
        loading={saving}
        disabled={!photo}
        testID="make-payment-submit"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
  },
  centered: { alignItems: 'center', justifyContent: 'center' },
  title: {
    ...theme.typography.h3,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing.md,
  },
  line: { ...theme.typography.body, color: theme.colors.text.primary, marginTop: theme.spacing.xs },
  note: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.xs,
  },
  label: {
    ...theme.typography.bodySmall,
    fontWeight: '600',
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.xs,
  },
  attach: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.lg,
    alignItems: 'center',
  },
  attachText: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
  thumb: {
    width: 160,
    height: 160,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
  },
  photoActions: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  options: { marginBottom: theme.spacing.lg },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginVertical: theme.spacing.sm,
  },
});
