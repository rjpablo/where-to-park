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
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AdBanner } from '../../../src/components/AdBanner';
import { Button } from '../../../src/components/Button';
import { PaymentOptionQr } from '../../../src/components/PaymentOptionQr';
import { useBannerSlot } from '../../../src/hooks/useBannerSlot';
import { firstParam } from '../../../src/lib/params';
import { downloadPaymentOptionQr } from '../../../src/lib/paymentOptionDownload';
import {
  parsePaymentOptions,
  paymentOptionQrFilename,
  paymentOptionTypeLabel,
  type PaymentOption,
} from '../../../src/lib/paymentOptions';
import { canDriverPayReservation, reservationErrorMessage } from '../../../src/lib/reservations';
import {
  UNPAID_WINDOW_EXPIRED_NOTE,
  unpaidPaymentWindowExpired,
  unpaidReleaseClockParts,
  type UnpaidReleaseClockTone,
} from '../../../src/lib/unpaidReleaseClock';
import { paymentOptionQrUrl, uploadPaymentReceipt } from '../../../src/lib/storageUpload';
import { supabase } from '../../../src/lib/supabase';
import { theme } from '../../../src/lib/theme';
import { showToast } from '../../../src/stores/toastStore';
import { useAuthStore } from '../../../src/stores/authStore';
import { formatLocalDateTime, formatPeso } from '../../../src/utils/formatters';
import { pickProcessedImage, type ProcessedImage } from '../../../src/utils/processImage';

function clockToneStyle(tone: UnpaidReleaseClockTone) {
  if (tone === 'danger') return { color: theme.colors.danger };
  if (tone === 'warning') return { color: theme.colors.warning };
  return null;
}

type SessionRow = {
  id: string;
  driver_id: string;
  approval_status: string | null;
  cancelled_at: string | null;
  is_reservation: boolean | null;
  reservation_fee: number | string | null;
  payment_submitted_at: string | null;
  payment_confirmed_at: string | null;
  payment_due_at: string | null;
  valid_until: string | null;
  auto_cancelled_at: string | null;
  status: string;
};

/** Driver pays the reservation fee and attaches proof of payment. */
export default function MakePaymentScreen() {
  const { contentInset: bottomInset, onBannerShownChange } = useBannerSlot(theme.spacing.lg);
  const router = useRouter();
  const id = firstParam(useLocalSearchParams<{ id?: string }>().id);
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const [row, setRow] = React.useState<SessionRow | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [photo, setPhoto] = React.useState<ProcessedImage | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [options, setOptions] = React.useState<PaymentOption[]>([]);
  const [downloadingId, setDownloadingId] = React.useState<string | null>(null);
  const [now, setNow] = React.useState(() => Date.now());

  React.useEffect(() => {
    if (!initialized || user) return;
    router.replace(`/auth?next=${encodeURIComponent(`/sessions/pay/${id}`)}`);
  }, [initialized, user, id, router]);

  React.useEffect(() => {
    if (!id || !user) return;
    let live = true;
    (async () => {
      setLoading(true);
      const [{ data, error: fetchError }, pay] = await Promise.all([
        supabase
          .from('parking_sessions')
          .select(
            'id, driver_id, approval_status, cancelled_at, is_reservation, reservation_fee, payment_submitted_at, payment_confirmed_at, payment_due_at, valid_until, auto_cancelled_at, status'
          )
          .eq('id', id)
          .eq('driver_id', user.id)
          .maybeSingle(),
        supabase.rpc('get_payment_options'),
      ]);
      if (!live) return;
      if (fetchError || !data) {
        setError('Could not open this payment.');
        setRow(null);
      } else {
        setError(null);
        setRow(data as SessionRow);
      }
      setOptions(parsePaymentOptions(pay.data));
      setLoading(false);
    })();
    return () => {
      live = false;
    };
  }, [id, user]);

  React.useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const attach = async () => {
    setError(null);
    try {
      const picked = await pickProcessedImage({ crop: false });
      if (picked) setPhoto(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not attach the photo.');
    }
  };

  const downloadQr = async (option: PaymentOption) => {
    const url = paymentOptionQrUrl(option.qr_path);
    if (!url) return;
    setDownloadingId(option.id);
    setError(null);
    try {
      await downloadPaymentOptionQr(url, paymentOptionQrFilename(option.type, option.account_no));
      showToast('QR code saved', 'success');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not download the QR code.');
    } finally {
      setDownloadingId(null);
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
  const clock = unpaidReleaseClockParts(row.payment_due_at, now);
  const windowExpired = unpaidPaymentWindowExpired(
    row.payment_due_at,
    row.payment_submitted_at,
    now
  );

  return (
    <View style={styles.screen}>
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID="make-payment-ready"
    >
      <View style={styles.amountBlock} testID="make-payment-amount">
        <Text style={styles.amountLabel}>Amount to pay</Text>
        <Text style={styles.amountValue} testID="make-payment-fee">
          {formatPeso(fee)}
        </Text>
      </View>
      {windowExpired ? (
        <Text style={styles.expiredNote} testID="make-payment-expired">
          {UNPAID_WINDOW_EXPIRED_NOTE}
        </Text>
      ) : (
        <>
      <Text style={styles.feeNote}>NOTE: This reservation fee is non-refundable.</Text>
      {clock ? (
        <Text
          style={[styles.releaseClock, clockToneStyle(clock.tone)]}
          testID="make-payment-release-clock"
        >
          {clock.prefix}
          <Text style={[styles.releaseClockTime, clockToneStyle(clock.tone)]}>{clock.time}</Text>
          {clock.suffix}
        </Text>
      ) : null}
      {row.valid_until ? (
        <Text style={styles.line} testID="make-payment-valid">
          Valid until {formatLocalDateTime(row.valid_until)}
        </Text>
      ) : null}
      <Text style={styles.instructionsLabel} testID="make-payment-instructions-label">
        Instructions
      </Text>
      <Text style={styles.instructions} testID="make-payment-instructions">
        Pay using one of the payment options below and upload a screenshot of your transaction receipt
        by tapping on "Attach proof of payment"
      </Text>
      {photo ? (
        <View style={styles.photoBlock}>
          <Image source={{ uri: photo.uri }} style={styles.thumb} testID="make-payment-thumb" />
          <View style={styles.photoActions}>
            <TouchableOpacity
              onPress={attach}
              style={styles.iconButton}
              accessibilityRole="button"
              accessibilityLabel="Change"
              testID="make-payment-edit"
            >
              <Ionicons name="pencil" size={22} color={theme.colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setPhoto(null)}
              style={styles.iconButton}
              accessibilityRole="button"
              accessibilityLabel="Remove"
              testID="make-payment-remove"
            >
              <Ionicons name="trash-outline" size={22} color={theme.colors.danger} />
            </TouchableOpacity>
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
        style={styles.submit}
      />
      {options.length > 0 ? (
        <>
          <View style={styles.divider} testID="make-payment-divider" />
          <View style={styles.options} testID="make-payment-options">
            <Text style={styles.label}>Payment Options</Text>
            {options.map((option) => (
              <View
                key={option.id}
                style={styles.optionCard}
                testID={`make-payment-option-${option.id}`}
              >
                <View style={styles.optionCopy}>
                  <Text style={styles.optionTitle}>{paymentOptionTypeLabel(option.type)}</Text>
                  <Text style={styles.note}>Account Name</Text>
                  <Text style={styles.optionValue}>{option.account_name}</Text>
                  <Text style={styles.note}>Account No</Text>
                  <Text style={styles.optionValue}>{option.account_no}</Text>
                </View>
                <View style={styles.qrCol}>
                  <PaymentOptionQr
                    path={option.qr_path}
                    testID={`make-payment-option-qr-${option.id}`}
                  />
                  <TouchableOpacity
                    onPress={() => void downloadQr(option)}
                    style={styles.iconButton}
                    accessibilityRole="button"
                    accessibilityLabel="Download QR code"
                    disabled={downloadingId === option.id}
                    testID={`make-payment-option-download-${option.id}`}
                  >
                    {downloadingId === option.id ? (
                      <ActivityIndicator color={theme.colors.primary} />
                    ) : (
                      <Ionicons name="download-outline" size={33} color={theme.colors.primary} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        </>
      ) : null}
        </>
      )}
    </ScrollView>
    <AdBanner onShownChange={onBannerShownChange} testID="make-payment-ad" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
  },
  centered: { alignItems: 'center', justifyContent: 'center' },
  amountBlock: {
    alignItems: 'center',
    paddingVertical: theme.spacing.md,
  },
  amountLabel: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    textAlign: 'center',
  },
  amountValue: {
    ...theme.typography.h1,
    fontSize: 64,
    lineHeight: 80,
    color: theme.colors.primary,
    textAlign: 'center',
    marginTop: theme.spacing.xs,
  },
  line: { ...theme.typography.body, color: theme.colors.text.primary, marginTop: theme.spacing.xs },
  note: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.xs,
  },
  feeNote: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.xs,
    textAlign: 'center',
  },
  releaseClock: {
    ...theme.typography.body,
    color: theme.colors.text.primary,
    marginTop: theme.spacing.sm,
    textAlign: 'center',
  },
  releaseClockTime: {
    ...theme.typography.body,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: theme.colors.text.primary,
  },
  expiredNote: {
    ...theme.typography.body,
    color: theme.colors.text.primary,
    marginTop: theme.spacing.md,
    textAlign: 'center',
  },
  label: {
    ...theme.typography.bodySmall,
    fontWeight: '600',
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.xs,
  },
  attach: {
    alignSelf: 'center',
    width: '80%',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    paddingVertical: 19,
    paddingHorizontal: 19,
    alignItems: 'center',
  },
  attachText: {
    ...theme.typography.body,
    fontSize: 13,
    lineHeight: 19,
    color: theme.colors.primary,
    fontWeight: '600',
  },
  instructionsLabel: {
    ...theme.typography.h3,
    color: theme.colors.text.primary,
    marginTop: theme.spacing.lg,
    marginBottom: theme.spacing.xs,
  },
  instructions: {
    ...theme.typography.body,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing.sm,
  },
  photoBlock: { alignItems: 'center' },
  thumb: {
    width: 160,
    height: 160,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
  },
  photoActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: theme.spacing.lg,
    marginTop: theme.spacing.sm,
  },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submit: { marginTop: theme.spacing.lg },
  divider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginVertical: theme.spacing.lg,
  },
  options: { marginBottom: theme.spacing.lg },
  optionCard: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginTop: theme.spacing.sm,
    backgroundColor: theme.colors.surface,
  },
  optionCopy: { flex: 1 },
  optionTitle: { ...theme.typography.body, fontWeight: '700', color: theme.colors.text.primary },
  optionValue: {
    ...theme.typography.body,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: theme.colors.text.primary,
  },
  qrCol: { alignItems: 'center' },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginVertical: theme.spacing.sm,
  },
});
