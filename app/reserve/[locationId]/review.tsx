import React from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AdBanner } from '../../../src/components/AdBanner';
import { Button } from '../../../src/components/Button';
import { PlannedPrice } from '../../../src/components/PlannedPrice';
import { useBannerSlot } from '../../../src/hooks/useBannerSlot';
import { firstParam } from '../../../src/lib/params';
import {
  INPUT_VEHICLE,
  reservationDriverNote,
  reservationErrorMessage,
  reservationAfterSubmitNav,
  reservationRateLine,
  reservationReviewFeeNote,
  reservationStartLabel,
} from '../../../src/lib/reservations';
import {
  VEHICLE_TYPE_LABELS,
  isVehicleType,
  type VehicleType,
} from '../../../src/lib/searchFilters';
import { supabase } from '../../../src/lib/supabase';
import { logActivity } from '../../../src/lib/activityLog';
import { theme } from '../../../src/lib/theme';
import { showToast } from '../../../src/stores/toastStore';
import { useAuthStore } from '../../../src/stores/authStore';
import { formatLocalDateTime, formatPeso } from '../../../src/utils/formatters';

/** Review a reservation request, then send it or save the waiting edit. */
export default function ReserveReviewScreen() {
  const { contentInset: bottomInset, onBannerShownChange } = useBannerSlot(theme.spacing.lg);
  const router = useRouter();
  const params = useLocalSearchParams<{
    locationId?: string;
    session?: string;
    choice?: string;
    vehicleType?: string;
    plate?: string;
    saveVehicle?: string;
    nickname?: string;
    startNow?: string;
    startAt?: string;
    endAt?: string;
  }>();
  const locationId = firstParam(params.locationId);
  const sessionId = firstParam(params.session);
  const choice = firstParam(params.choice) || INPUT_VEHICLE;
  const vehicleType = firstParam(params.vehicleType);
  const plate = firstParam(params.plate) || '';
  const saveVehicle = firstParam(params.saveVehicle) === '1';
  const nickname = firstParam(params.nickname) || '';
  const startNow = firstParam(params.startNow) === '1';
  const startAt = firstParam(params.startAt);
  const endAt = firstParam(params.endAt) || null;
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  const [loading, setLoading] = React.useState(true);
  const [locationName, setLocationName] = React.useState('');
  const [reservationFee, setReservationFee] = React.useState<number | null>(null);
  const [skipApproval, setSkipApproval] = React.useState(false);
  const [validityMinutes, setValidityMinutes] = React.useState<number | null>(null);
  const [quote, setQuote] = React.useState<unknown>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [understood, setUnderstood] = React.useState(false);

  const returnPath = `/reserve/${locationId}/review`;

  React.useEffect(() => {
    if (!initialized || user) return;
    router.replace(`/auth?next=${encodeURIComponent(returnPath)}`);
  }, [initialized, user, returnPath, router]);

  React.useEffect(() => {
    if (!locationId || !user || !vehicleType || !isVehicleType(vehicleType) || !startAt) {
      setLoading(false);
      setError('This reservation could not be reviewed.');
      return;
    }
    let live = true;
    (async () => {
      setLoading(true);
      const [locationRes, quoteRes] = await Promise.all([
        supabase
          .from('locations')
          .select(
            'name, location_policies(reservation_fee, reservation_skip_approval, validity_minutes)'
          )
          .eq('id', locationId)
          .maybeSingle(),
        supabase.rpc('reservation_quote', {
          p_location_id: locationId,
          p_vehicle_type: vehicleType,
          p_started_at: startAt,
          p_end_at: endAt,
          p_start_asap: startNow,
        }),
      ]);
      if (!live) return;
      if (locationRes.error || quoteRes.error || quoteRes.data?.error) {
        setError(
          reservationErrorMessage(
            quoteRes.data?.error || quoteRes.error?.message || locationRes.error?.message
          )
        );
        setLoading(false);
        return;
      }
      setLocationName(locationRes.data?.name || 'Parking');
      const policy = Array.isArray(locationRes.data?.location_policies)
        ? locationRes.data?.location_policies[0]
        : locationRes.data?.location_policies;
      const fee =
        quoteRes.data?.reservation_fee != null
          ? Number(quoteRes.data.reservation_fee)
          : policy?.reservation_fee != null
            ? Number(policy.reservation_fee)
            : null;
      setReservationFee(fee);
      setSkipApproval(policy?.reservation_skip_approval === true);
      setValidityMinutes(policy?.validity_minutes != null ? Number(policy.validity_minutes) : null);
      setQuote(
        quoteRes.data.price ??
          (quoteRes.data.amount != null ? { amount: quoteRes.data.amount } : null)
      );
      setError(null);
      setLoading(false);
    })();
    return () => {
      live = false;
    };
  }, [locationId, user, vehicleType, startAt, endAt, startNow]);

  const submit = async () => {
    if (!understood) return;
    if (!locationId || !vehicleType || !isVehicleType(vehicleType) || !startAt || !plate) return;
    setSaving(true);
    setError(null);
    const payload = {
      p_vehicle_type: vehicleType,
      p_plate: plate,
      p_started_at: startAt,
      p_end_at: endAt,
      p_start_asap: startNow,
      p_vehicle_id: choice === INPUT_VEHICLE ? null : choice,
      p_save_nickname: choice === INPUT_VEHICLE && saveVehicle ? nickname.trim() : null,
    };
    const { data, error: rpcError } = sessionId
      ? await supabase.rpc('update_reservation_request', { p_session_id: sessionId, ...payload })
      : await supabase.rpc('request_reservation', { p_location_id: locationId, ...payload });
    setSaving(false);
    if (rpcError || data?.error) {
      setError(reservationErrorMessage(data?.error || rpcError?.message));
      return;
    }
    if (!sessionId && locationId) {
      logActivity('listing_reservation_request', {
        locationId: String(locationId),
        source: 'reserve',
      });
    }
    const openSession = () => {
      if (sessionId) {
        router.dismissTo(`/sessions/${data.session_id}` as never);
        return;
      }
      const next = reservationAfterSubmitNav(String(locationId), String(data.session_id));
      router.dismissTo(next.leaveFormTo as never);
      router.push(next.session as never);
    };
    const note = sessionId ? null : reservationDriverNote(data?.driver_note);
    if (note) {
      Alert.alert('Reservation request sent', note, [{ text: 'OK', onPress: openSession }]);
      return;
    }
    showToast(sessionId ? 'Reservation updated' : 'Reservation request sent', 'success');
    openSession();
  };

  if (!initialized || !user || loading) {
    return (
      <View style={[styles.container, styles.centered]} testID="reserve-review-loading">
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  const rateLine = reservationRateLine(quote);

  return (
    <View style={styles.screen}>
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID="reserve-review-ready"
    >
      <Text style={styles.pageTitle}>Review details</Text>
      <Text style={styles.reviewLine}>
        <Text style={styles.reviewLabel}>Location: </Text>
        {locationName}
      </Text>
      <Text style={styles.reviewLine}>
        <Text style={styles.reviewLabel}>Vehicle: </Text>
        {VEHICLE_TYPE_LABELS[vehicleType as VehicleType] || vehicleType} · {plate}
      </Text>
      <Text style={styles.reviewLine}>
        <Text style={styles.reviewLabel}>Start: </Text>
        {reservationStartLabel(startNow, startAt ? formatLocalDateTime(startAt) : null)}
      </Text>
      <Text style={styles.reviewLine}>
        <Text style={styles.reviewLabel}>End: </Text>
        {endAt ? formatLocalDateTime(endAt) : 'Not set'}
      </Text>
      {endAt ? (
        <PlannedPrice price={quote} alwaysOpen testID="reserve-review-price" />
      ) : rateLine ? (
        <Text style={styles.reviewLine} testID="reserve-review-rate">
          <Text style={styles.reviewLabel}>Rate: </Text>
          {rateLine}
        </Text>
      ) : null}
      {reservationFee != null ? (
        <Text style={styles.reviewLine}>
          <Text style={styles.reviewLabel}>Reservation fee: </Text>
          {formatPeso(reservationFee)}
        </Text>
      ) : null}
      <Text style={styles.reviewNote} testID="reserve-review-fee-note">
        {reservationReviewFeeNote(skipApproval, validityMinutes)}
      </Text>
      <TouchableOpacity
        onPress={() => setUnderstood((v) => !v)}
        style={styles.checkRow}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: understood }}
        testID="reserve-review-understood"
      >
        <Text style={styles.checkMark}>{understood ? '☑' : '☐'}</Text>
        <Text style={styles.checkLabel}>I have read and understood the information above.</Text>
      </TouchableOpacity>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.actions}>
        <Button
          title={sessionId ? 'Save changes' : 'Request reservation'}
          onPress={submit}
          loading={saving}
          disabled={!!error || !understood}
          testID="reserve-submit"
        />
        <Button
          title="Back"
          variant="outline"
          onPress={() => router.back()}
          disabled={saving}
          testID="reserve-review-back"
        />
      </View>
    </ScrollView>
    <AdBanner onShownChange={onBannerShownChange} testID="reserve-review-ad" />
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
  pageTitle: {
    ...theme.typography.h3,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing.md,
  },
  reviewLine: {
    ...theme.typography.body,
    color: theme.colors.text.primary,
    marginTop: theme.spacing.xs,
  },
  reviewLabel: { fontWeight: '700' },
  actions: { gap: theme.spacing.sm },
  reviewNote: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.md,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  checkMark: { fontSize: 18, color: theme.colors.text.primary, lineHeight: 22 },
  checkLabel: {
    ...theme.typography.body,
    color: theme.colors.text.primary,
    flex: 1,
  },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginBottom: theme.spacing.sm,
  },
});
