import React from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { Button } from '../../../src/components/Button';
import { PaymentProofLink } from '../../../src/components/PaymentReceiptThumb';
import {
  AmountDueBlock,
  DetailSection,
  InfoLine,
  ParkingCalcDetails,
  ParkingStayLine,
  ReservedBySection,
  StatusBlock,
} from '../../../src/components/SessionDetailLayout';
import { SlideToConfirm } from '../../../src/components/SlideToConfirm';
import { useBottomInset } from '../../../src/hooks/useBottomInset';
import { firstParam } from '../../../src/lib/params';
import {
  canDriverCancelReservation,
  canDriverPayReservation,
  driverSessionKind,
  reservationErrorMessage,
  plannedPriceDetail,
  reservationRateLine,
  sessionScreenTitle,
  type DriverSessionKind,
} from '../../../src/lib/reservations';
import {
  appliedRateAmount,
  appliedRateCard,
  appliedRateLabel,
  reservationFeeListedInCharges,
  runningAmountLabel,
  driverStayInstruction,
  sessionAmountDue,
  sessionDetailInfoTitle,
  sessionOtherFeesLabel,
  sessionParkingFeeLabel,
  showOtherFees,
  sessionStayRunning,
  sessionStatusTone,
  sessionUserLabel,
  showReservationValidUntil,
} from '../../../src/lib/sessionDetail';
import { VEHICLE_TYPE_LABELS, type VehicleType } from '../../../src/lib/searchFilters';
import { supabase } from '../../../src/lib/supabase';
import { theme } from '../../../src/lib/theme';
import { paymentsDisplay } from '../../../src/lib/walkIn';
import { showToast } from '../../../src/stores/toastStore';
import { useAuthStore } from '../../../src/stores/authStore';
import { formatLocalDateTime, formatPeso } from '../../../src/utils/formatters';

const STATUS: Record<DriverSessionKind, string> = {
  waiting: 'For approval',
  approved: 'Approved for payment',
  payment_submitted: 'Payment submitted',
  ready: 'Ready to check in',
  active: 'Active',
  previous: 'Previous',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

/** Driver reservation and session details, including payment and cancel before convert. */
export default function DriverSessionScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const navigation = useNavigation();
  const id = firstParam(useLocalSearchParams<{ id?: string }>().id);
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const [d, setD] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cancelling, setCancelling] = React.useState(false);
  const [cancelAttempt, setCancelAttempt] = React.useState(0);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [showPayments, setShowPayments] = React.useState(false);
  const [priceOpen, setPriceOpen] = React.useState(false);
  const [feesOpen, setFeesOpen] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(
    async (refresh = false) => {
      if (!id || !user) {
        setRefreshing(false);
        return;
      }
      if (refresh) setRefreshing(true);
      else setLoading(true);
      try {
        const { data, error: fetchError } = await supabase.rpc('session_details', {
          p_session_id: id,
        });
        if (fetchError || data?.error || data?.session?.driver_id !== user.id) {
          setError('Could not open this session.');
          if (!refresh) setD(null);
        } else {
          setError(null);
          let next = data;
          if (
            data.session?.rate_id &&
            !appliedRateAmount(data.session.set_rate) &&
            !appliedRateAmount(data.price)
          ) {
            const { data: rate } = await supabase
              .from('rates')
              .select(
                'name, rate_type, hourly_amount, daily_amount, monthly_amount, first_hours, first_amount, succeeding_hourly_amount'
              )
              .eq('id', data.session.rate_id)
              .maybeSingle();
            if (rate) {
              next = {
                ...data,
                session: {
                  ...data.session,
                  set_rate: rate,
                  set_rate_name: data.session.set_rate_name || rate.name,
                },
              };
            }
          }
          setD(next);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, user]
  );

  const onRefresh = React.useCallback(() => {
    void load(true);
  }, [load]);

  React.useEffect(() => {
    if (!initialized || user) return;
    router.replace(`/auth?next=${encodeURIComponent(`/sessions/${id}`)}`);
  }, [initialized, user, id, router]);

  useFocusEffect(
    React.useCallback(() => {
      load();
    }, [load])
  );

  const cancel = async () => {
    setCancelling(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('cancel_reservation_session', {
      p_session_id: id,
    });
    setCancelling(false);
    if (rpcError || data?.error) {
      setError(reservationErrorMessage(data?.error || rpcError?.message));
      setCancelAttempt((n) => n + 1);
      return;
    }
    setCancelOpen(false);
    showToast('Reservation cancelled', 'success');
    await load();
  };

  const reservation = !!d?.session?.reservation;
  React.useEffect(() => {
    navigation.setOptions({ title: sessionScreenTitle(reservation) });
  }, [navigation, reservation]);

  if (!initialized || !user || loading) {
    return (
      <View style={[styles.container, styles.centered]} testID="driver-session-loading">
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  if (!d?.session) {
    return (
      <View style={[styles.container, styles.centered]} testID="driver-session-missing">
        <Text style={styles.error}>{error || 'Session not found.'}</Text>
      </View>
    );
  }

  const row = d.session;
  const kind = driverSessionKind(row);
  const fee = row.reservation_fee != null ? Number(row.reservation_fee) : null;
  const canPay = canDriverPayReservation(row);
  const canCancel = canDriverCancelReservation(row);
  const paid = !!row.payment_submitted_at || !!row.payment_confirmed_at;
  const hideStartsNow = reservation && row.start_asap === true;
  const rateLine = reservationRateLine(d.price);
  const amountDue = sessionAmountDue({
    reservation,
    reservationFee: row.reservation_fee,
    paymentSubmittedAt: row.payment_submitted_at,
    paymentConfirmedAt: row.payment_confirmed_at,
    cancelledAt: row.cancelled_at,
    balance: d.balance,
  });
  const payments = d.payments || [];
  const charges = d.charges || [];
  const running = sessionStayRunning({
    reservation,
    status: row.status,
    startedAt: row.started_at,
    endAt: row.end_at,
    endedAt: row.ended_at,
    cancelledAt: row.cancelled_at,
  });
  const stayInstruction = driverStayInstruction({
    kind,
    paymentDueText: row.payment_due_at ? formatLocalDateTime(row.payment_due_at) : null,
    validUntilText: row.valid_until ? formatLocalDateTime(row.valid_until) : null,
  });
  const stayInstructionTestID =
    kind === 'approved'
      ? 'driver-session-pay-copy'
      : kind === 'payment_submitted'
        ? 'driver-session-wait-copy'
        : 'driver-session-valid-copy';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID="driver-session-ready"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={[theme.colors.primary]}
          tintColor={theme.colors.primary}
        />
      }
    >
      <AmountDueBlock amount={amountDue} running={running} testID="driver-session-amount-due" />
      <StatusBlock
        value={STATUS[kind]}
        tone={sessionStatusTone({
          reservation,
          approvalStatus: row.approval_status,
          cancelledAt: row.cancelled_at,
          paymentConfirmedAt: row.payment_confirmed_at,
          paymentSubmittedAt: row.payment_submitted_at,
          status: row.status,
        })}
        instructions={
          stayInstruction ? [{ text: stayInstruction, testID: stayInstructionTestID }] : []
        }
        testID="driver-session-status"
      />

      <DetailSection title="Computation" testID="driver-session-computation">
        {(() => {
          const calc = reservation && !row.end_at ? null : plannedPriceDetail(d.price);
          const canCalc = !!calc && (calc.lines.length > 0 || !!calc.summary);
          const applied = appliedRateLabel(
            appliedRateCard({
              setRate: row.set_rate,
              setRateName: row.set_rate_name,
              price: d.price,
            })
          );
          const canToggle = canCalc || !!applied;
          return (
            <>
              {reservation && !row.end_at ? (
                <>
                  {rateLine ? (
                    <Text style={styles.line} testID="driver-session-rate">
                      Rate: {rateLine}
                    </Text>
                  ) : null}
                  {applied ? (
                    <Text style={styles.meta} testID="driver-session-set-rate">
                      Applied rate: {applied}
                    </Text>
                  ) : null}
                </>
              ) : d.parking != null ? (
                <>
                  <ParkingStayLine
                    label={reservation ? 'Planned stay' : sessionParkingFeeLabel()}
                    amountText={runningAmountLabel(formatPeso(d.parking), running)}
                    canToggle={canToggle}
                    open={priceOpen}
                    onToggle={() => setPriceOpen((v) => !v)}
                    testID="driver-session-parking"
                    toggleTestID="driver-session-price-toggle"
                  />
                  {canToggle && priceOpen ? (
                    <>
                      {applied ? (
                        <Text style={styles.meta} testID="driver-session-set-rate">
                          Applied rate: {applied}
                        </Text>
                      ) : null}
                      {canCalc && calc ? (
                        <ParkingCalcDetails
                          summary={calc.summary}
                          lines={calc.lines}
                          testID="driver-session-price"
                        />
                      ) : null}
                    </>
                  ) : null}
                </>
              ) : null}
            </>
          );
        })()}
        {showOtherFees(charges) ? (
          <View testID="driver-session-fees">
            <ParkingStayLine
              label={sessionOtherFeesLabel()}
              amountText={formatPeso(d.extra_fees)}
              canToggle
              open={feesOpen}
              onToggle={() => setFeesOpen((v) => !v)}
              testID="driver-session-extra"
              toggleTestID="driver-session-extra-toggle"
            />
            {feesOpen
              ? charges.map((c: any) => (
                  <Text key={c.id} style={styles.meta}>
                    {c.description}: {formatPeso(c.amount)}
                  </Text>
                ))
              : null}
          </View>
        ) : null}
        {fee != null && fee > 0 && !reservationFeeListedInCharges(charges) ? (
          <Text style={styles.line} testID="driver-session-fee">
            Reservation fee: {formatPeso(fee)}
          </Text>
        ) : null}
        {paymentsDisplay(payments) === 'collapsible' ? (
          <Text
            style={styles.line}
            onPress={() => setShowPayments((v) => !v)}
            testID="driver-session-paid"
          >
            Paid: {formatPeso(d.paid)} {showPayments ? '▾ Hide' : `▸ ${payments.length} payments`}
          </Text>
        ) : (
          <Text style={styles.line} testID="driver-session-paid">
            Paid: {formatPeso(d.paid)}
          </Text>
        )}
        {paymentsDisplay(payments) === 'single' ||
        (paymentsDisplay(payments) === 'collapsible' && showPayments)
          ? payments.map((p: any, i: number) => (
              <View key={p.id} style={styles.paymentLine} testID={`driver-payment-row-${i}`}>
                <Text style={styles.meta}>
                  {p.direction === 'refund' ? 'Refund −' : ''}
                  {formatPeso(p.amount)} · {formatLocalDateTime(p.received_at)}
                  {p.note ? ` · ${p.note}` : ''}
                </Text>
                <PaymentProofLink path={p.receipt_path} testID={`driver-payment-proof-${i}`} />
              </View>
            ))
          : null}
      </DetailSection>

      <DetailSection title={sessionDetailInfoTitle(reservation)} testID="driver-session-info">
        <InfoLine label="Listing" value={row.location_name || 'Parking'} testID="driver-session-place" />
        {hideStartsNow ? null : (
          <InfoLine
            label="Start"
            value={row.start_asap ? 'ASAP' : formatLocalDateTime(row.started_at)}
          />
        )}
        {row.end_at ? <InfoLine label="End" value={formatLocalDateTime(row.end_at)} /> : null}
        {showReservationValidUntil(row.is_reservation, row.valid_until) ? (
          <InfoLine
            label="Valid until"
            value={formatLocalDateTime(row.valid_until)}
            testID="driver-session-valid-until"
          />
        ) : null}
      </DetailSection>

      <ReservedBySection
        userLabel={sessionUserLabel(row.driver_name || user.display_name, false)}
        avatarUrl={user.avatar_url}
        vehicleType={row.vehicle_type}
        vehicleLabel={VEHICLE_TYPE_LABELS[row.vehicle_type as VehicleType] || row.vehicle_type}
        plate={row.plate}
        plateTestID="driver-session-plate"
        testID="driver-session-reserved-by"
      />

      <View style={styles.actions} testID="driver-session-actions">
        {error ? (
          <Text style={styles.error} testID="driver-session-error">
            {error}
          </Text>
        ) : null}
        {canPay ? (
          <Button
            title={row.payment_submitted_at ? 'Replace proof of payment' : 'Pay'}
            onPress={() => router.push(`/sessions/pay/${row.id}` as never)}
            testID="driver-session-pay"
          />
        ) : null}
        <Button
          title="Open Chat"
          icon="chatbubble-outline"
          variant="outline"
          onPress={() => router.push(`/chat/${row.location_id}` as never)}
          testID="driver-session-chat"
          style={styles.action}
        />
        {kind === 'waiting' ? (
          <Button
            title="Edit reservation"
            variant="outline"
            onPress={() => router.push(`/reserve/${row.location_id}?session=${row.id}` as never)}
            testID="driver-session-edit"
            style={styles.action}
          />
        ) : null}
        {canCancel ? (
          <Button
            title="Cancel reservation"
            variant="danger"
            onPress={() => setCancelOpen(true)}
            style={styles.action}
            testID="driver-session-cancel"
          />
        ) : null}
      </View>

      <Modal
        visible={cancelOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!cancelling) setCancelOpen(false);
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog} testID="driver-session-cancel-dialog">
            <Text style={styles.dialogTitle}>Cancel this reservation?</Text>
            {paid ? (
              <Text style={styles.note} testID="driver-session-cancel-fee">
                The reservation fee is non-refundable. Other payments stay refundable.
              </Text>
            ) : null}
            <SlideToConfirm
              label="Slide to cancel"
              onConfirm={cancel}
              loading={cancelling}
              resetKey={cancelAttempt}
              testID="driver-session-cancel-slide"
            />
            <Button
              title="Keep it"
              variant="outline"
              onPress={() => setCancelOpen(false)}
              disabled={cancelling}
              testID="driver-session-cancel-keep"
            />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  centered: { alignItems: 'center', justifyContent: 'center' },
  line: {
    ...theme.typography.body,
    color: theme.colors.text.primary,
    marginTop: theme.spacing.xs,
  },
  meta: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
  paymentLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: 2,
  },
  note: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.md,
  },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginBottom: theme.spacing.sm,
  },
  actions: {
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  action: { marginTop: theme.spacing.sm },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  dialog: {
    backgroundColor: theme.colors.background,
    borderRadius: 16,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  dialogTitle: { ...theme.typography.h3, color: theme.colors.text.primary },
});
