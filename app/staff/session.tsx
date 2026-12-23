import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { FilterDropdown } from '../../src/components/FilterDropdown';
import { PaymentProofLink } from '../../src/components/PaymentReceiptThumb';
import {
  AmountDueBlock,
  DetailSection,
  InfoLine,
  ParkingCalcDetails,
  ParkingStayLine,
  ReservedBySection,
  StatusBlock,
} from '../../src/components/SessionDetailLayout';
import { AdBanner } from '../../src/components/AdBanner';
import { SlideToConfirm } from '../../src/components/SlideToConfirm';
import { AREA_SELECT, areaAllowsVehicle, sortAreas, type Area } from '../../src/lib/areas';
import {
  canStaffCancelReservation,
  reservationErrorMessage,
  plannedPriceDetail,
  reservationRateLine,
  sessionScreenTitle,
} from '../../src/lib/reservations';
import { supabase } from '../../src/lib/supabase';
import { firstParam } from '../../src/lib/params';
import { showToast } from '../../src/stores/toastStore';
import { theme } from '../../src/lib/theme';
import { useBannerSlot } from '../../src/hooks/useBannerSlot';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  balanceToSettle,
  canApplyPayment,
  canEditSession,
  canEditSessionDetails,
  paymentsDisplay,
  paymentsToggleLabel,
  refundAmountError,
  sessionReturnRoute,
  walkInErrorMessage,
  type PaymentMethod,
} from '../../src/lib/walkIn';
import { VEHICLE_TYPE_LABELS, type VehicleType } from '../../src/lib/searchFilters';
import {
  appliedRateAmount,
  appliedRateCard,
  appliedRateLabel,
  reservationFeeListedInCharges,
  reservationParkingFeeNote,
  runningAmountLabel,
  sessionAmountDue,
  sessionAppliedRateLabel,
  sessionDetailInfoTitle,
  sessionOtherFeesLabel,
  sessionParkingFeeLabel,
  showOtherFees,
  sessionStayRunning,
  sessionStatusTone,
  sessionUserLabel,
  showReservationValidUntil,
  staffPaymentReviewNote,
  staffSessionStatusLabel,
  staffStayInstructions,
} from '../../src/lib/sessionDetail';
import { formatLocalDateTime, formatPeso } from '../../src/utils/formatters';

// One session (opened from Active Sessions or the Availability Sessions tab): see the amount
// due and balance; Edit details and Apply payment open their own screens (rj t131u) and this
// page reloads when you come back; apply fees; end it once the balance is settled
// (server-enforced).
export default function SessionScreen() {
  const { contentInset: bottomInset, onBannerShownChange } = useBannerSlot(theme.spacing.lg);
  const params = useLocalSearchParams<{
    id?: string | string[];
    from?: string | string[];
  }>();
  const id = firstParam(params.id);
  // Opened from the Availability Sessions tab: end / cancel return there instead.
  const from = firstParam(params.from);
  const [d, setD] = React.useState<any>(null);
  const [error, setError] = React.useState<string | null>(null);
  const router = useRouter();
  const navigation = useNavigation();
  const [showPayments, setShowPayments] = React.useState(false);
  const [confirmFee, setConfirmFee] = React.useState<string | null>(null);
  const [feeError, setFeeError] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState(false);
  const [payAmount, setPayAmount] = React.useState('');
  const [cancelReason, setCancelReason] = React.useState('');
  const [cancelAttempt, setCancelAttempt] = React.useState(0);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelError, setCancelError] = React.useState<string | null>(null);
  const [areas, setAreas] = React.useState<Area[]>([]);
  const [areaError, setAreaError] = React.useState<string | null>(null);
  const [approving, setApproving] = React.useState(false);
  const [approveOpen, setApproveOpen] = React.useState(false);
  const [approveError, setApproveError] = React.useState<string | null>(null);
  const [rejectingPay, setRejectingPay] = React.useState(false);
  const [rejectPayOpen, setRejectPayOpen] = React.useState(false);
  const [rejectPayError, setRejectPayError] = React.useState<string | null>(null);
  const [rejecting, setRejecting] = React.useState(false);
  const [rejectAttempt, setRejectAttempt] = React.useState(0);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [priceOpen, setPriceOpen] = React.useState(false);
  const [feesOpen, setFeesOpen] = React.useState(true);
  const [payMethod, setPayMethod] = React.useState<PaymentMethod>('cash');
  const [payNote, setPayNote] = React.useState('');
  const [payError, setPayError] = React.useState<string | null>(null);
  const [paying, setPaying] = React.useState(false);
  const [endError, setEndError] = React.useState<{ text: string; balance: number } | null>(null);
  const [waiveNote, setWaiveNote] = React.useState('');
  const [ending, setEnding] = React.useState(false);
  const [confirmingPay, setConfirmingPay] = React.useState(false);
  const [converting, setConverting] = React.useState(false);
  const [checkInOpen, setCheckInOpen] = React.useState(false);
  const [checkInError, setCheckInError] = React.useState<string | null>(null);
  const [driverAvatar, setDriverAvatar] = React.useState<string | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);

  const load = React.useCallback(async () => {
    if (!id) return;
    const { data, error: e } = await supabase.rpc('session_details', { p_session_id: id });
    if (e || data?.error) {
      setError(e?.message || walkInErrorMessage(data?.error));
      return;
    }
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
    if (data.session?.driver_id) {
      const { data: profile } = await supabase
        .from('public_profiles')
        .select('avatar_url')
        .eq('id', data.session.driver_id)
        .maybeSingle();
      setDriverAvatar(profile?.avatar_url ?? null);
    } else {
      setDriverAvatar(null);
    }
    const { data: areaRows } = await supabase
      .from('areas')
      .select(AREA_SELECT)
      .eq('location_id', data.session.location_id);
    setAreas(sortAreas((areaRows || []) as unknown as Area[]));
  }, [id]);

  const onRefresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useFocusEffect(
    React.useCallback(() => {
      // Back from Edit details / Apply payment / Add fee: drop a stale 'settle first'
      // and any open fee confirmation. Success messages are toasts (shown by those
      // screens or by the actions below) and stay visible over this page.
      setEndError(null);
      setConfirmFee(null);
      setFeeError(null);
      load();
    }, [load])
  );

  // × on an applied extra fee, after confirming (rj t132u, migration 0063). If payments
  // then exceed what is due the balance goes negative (a credit, shown in red).
  const removeFee = async (chargeId: string) => {
    setFeeError(null);
    setRemoving(true);
    try {
      const { data, error: e } = await supabase.rpc('remove_session_fee', {
        p_session_id: id,
        p_charge_id: chargeId,
      });
      if (e || data?.error) {
        setFeeError(e?.message || walkInErrorMessage(data?.error));
        await load();
        return;
      }
      setConfirmFee(null);
      setEndError(null);
      showToast(`Removed ${data.description} ${formatPeso(data.amount)}`, 'success');
      await load();
    } finally {
      setRemoving(false);
    }
  };

  // Refund on an ended session (0052): a cancelled reservation's deposits or an overpaid credit.
  const refund = async () => {
    setPayError(null);
    const bad = refundAmountError(payAmount, Number(d.refundable));
    if (bad) return setPayError(bad);
    setPaying(true);
    try {
      const { data, error: e } = await supabase.rpc('record_session_refund', {
        p_session_id: id,
        p_amount: Number(payAmount),
        p_method: payMethod,
        p_note: payNote.trim() || null,
      });
      if (e || data?.error) {
        setPayError(e?.message || walkInErrorMessage(data?.error, data?.refundable));
        return;
      }
      showToast(`Refund of ${formatPeso(Number(payAmount))} recorded`, 'success');
      setPayAmount('');
      setPayNote('');
      await load();
    } finally {
      setPaying(false);
    }
  };

  const sessionParams = (extra?: Record<string, string>) => ({
    id: id!,
    locationId: d.session.location_id,
    ...(from ? { from } : {}),
    ...extra,
  });
  const openFee = () => router.push({ pathname: '/staff/session-fee', params: sessionParams() });
  const openEdit = () => router.push({ pathname: '/staff/session-edit', params: sessionParams() });
  // 'Apply payment of ₱X' passes X; the plain button prefills the whole balance.
  const openPay = (amount?: number) =>
    router.push({
      pathname: '/staff/session-pay',
      params: sessionParams(amount ? { amount: amount.toFixed(2) } : undefined),
    });

  const cancelReservation = async () => {
    setCancelError(null);
    setEnding(true);
    try {
      const { data, error: e } = await supabase.rpc('cancel_reservation_session', {
        p_session_id: id,
        p_reason: cancelReason.trim() || null,
      });
      if (e || data?.error) {
        setCancelError(e?.message || walkInErrorMessage(data.error));
        setCancelAttempt((n) => n + 1);
        await load();
        return;
      }
      showToast(`Reservation cancelled: ${d.session.plate}`, 'success');
      router.dismissTo(
        sessionReturnRoute(from, {
          locationId: d.session.location_id,
        })
      );
    } finally {
      setEnding(false);
    }
  };

  const approve = async () => {
    setApproving(true);
    setApproveError(null);
    try {
      const { data, error: e } = await supabase.rpc('approve_reservation', { p_session_id: id });
      if (e || data?.error) {
        setApproveError(reservationErrorMessage(data?.error || e?.message));
        await load();
        return;
      }
      setApproveOpen(false);
      showToast('Reservation approved for payment', 'success');
      await load();
    } finally {
      setApproving(false);
    }
  };

  const reject = async () => {
    setRejecting(true);
    setError(null);
    try {
      const { data, error: e } = await supabase.rpc('reject_reservation', { p_session_id: id });
      if (e || data?.error) {
        setError(reservationErrorMessage(data?.error || e?.message));
        setRejectAttempt((n) => n + 1);
        await load();
        return;
      }
      showToast('Reservation rejected', 'success');
      await load();
    } finally {
      setRejecting(false);
    }
  };

  const rejectPayment = async () => {
    setRejectingPay(true);
    setRejectPayError(null);
    try {
      const { data, error: e } = await supabase.rpc('reject_reservation_payment', {
        p_session_id: id,
      });
      if (e || data?.error) {
        setRejectPayError(reservationErrorMessage(data?.error || e?.message));
        await load();
        return;
      }
      setRejectPayOpen(false);
      showToast('Payment proof rejected', 'success');
      await load();
    } finally {
      setRejectingPay(false);
    }
  };

  const confirmPayment = async () => {
    setConfirmingPay(true);
    setError(null);
    try {
      const { data, error: e } = await supabase.rpc('confirm_reservation_payment', {
        p_session_id: id,
      });
      if (e || data?.error) {
        setError(reservationErrorMessage(data?.error || e?.message));
        await load();
        return;
      }
      showToast('Payment confirmed', 'success');
      await load();
    } finally {
      setConfirmingPay(false);
    }
  };

  const convertReservation = async () => {
    setConverting(true);
    setCheckInError(null);
    try {
      const { data, error: e } = await supabase.rpc('convert_reservation', { p_session_id: id });
      if (e || data?.error) {
        setCheckInError(reservationErrorMessage(data?.error || e?.message));
        await load();
        return;
      }
      setCheckInOpen(false);
      showToast('Checked in', 'success');
      await load();
    } finally {
      setConverting(false);
    }
  };

  const changeArea = async (areaId: string) => {
    if (!d || areaId === d.session.area_id) return;
    setAreaError(null);
    const { data, error: e } = await supabase.rpc('set_reservation_area', {
      p_session_id: id,
      p_area_id: areaId,
    });
    if (e || data?.error) {
      setAreaError(reservationErrorMessage(data?.error || e?.message));
      return;
    }
    showToast('Area updated', 'success');
    await load();
  };

  const end = async (withWaiver: boolean) => {
    setEndError(null);
    setEnding(true);
    try {
      const { data, error: e } = await supabase.rpc('end_session', {
        p_session_id: id,
        p_waive_note: withWaiver ? waiveNote.trim() || null : null,
      });
      if (e) return setEndError({ text: e.message, balance: 0 });
      if (data?.error) {
        const bal = balanceToSettle(data.balance);
        setEndError({ text: walkInErrorMessage(data.error, data.balance), balance: bal });
        await load();
        return;
      }
      // Staff are pushed by the server (notifications trigger -> send-push), not from here.
      // Back to the Active Sessions screen already in the stack (or open it), not a
      // second copy on top.
      showToast(`Session ended: ${d.session.plate}`, 'success');
      router.dismissTo(sessionReturnRoute(from, { locationId: d.session.location_id }));
    } finally {
      setEnding(false);
    }
  };

  const reservation = !!d?.session?.reservation;
  React.useEffect(() => {
    navigation.setOptions({ title: sessionScreenTitle(reservation) });
  }, [navigation, reservation]);

  if (!d) {
    return (
      <View style={[styles.container, styles.centered]} testID="session-loading">
        {error ? (
          <Text style={styles.error} testID="session-error">
            {error}
          </Text>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }

  const s = d.session;
  const ended = s.status === 'ended';
  // A reservation stays a reservation until staff convert it.
  const pendingApproval = reservation && s.approval_status === 'pending' && !s.cancelled_at;
  const autoCancelled = !!s.auto_cancelled_at;
  const openReservation = reservation && !s.cancelled_at;
  const canConfirmPay =
    reservation &&
    !!s.payment_submitted_at &&
    !s.payment_confirmed_at &&
    !s.cancelled_at;
  const canConvert =
    reservation && !!s.payment_confirmed_at && (!s.cancelled_at || autoCancelled);
  const open = canEditSession(s);
  // Apply payment (only with a balance) and Add fee: above End session (rj t134u). A
  // reservation that is still For Approval has neither; an approved one does.
  const moneyButtons =
    open && !pendingApproval ? (
      <View style={styles.moneyRow} testID="session-money-actions">
        {canApplyPayment(s, d.balance) ? (
          <Button
            title="Apply payment"
            onPress={() => openPay()}
            testID="session-pay"
            style={styles.action}
          />
        ) : null}
        <Button
          title="Add fee"
          variant="outline"
          onPress={openFee}
          testID="session-add-fee"
          style={styles.action}
        />
      </View>
    ) : null;
  const amountDue = sessionAmountDue({
    reservation,
    reservationFee: s.reservation_fee,
    paymentSubmittedAt: s.payment_submitted_at,
    paymentConfirmedAt: s.payment_confirmed_at,
    cancelledAt: s.cancelled_at,
    balance: d.balance,
  });
  const statusLabel = staffSessionStatusLabel({
    reservation,
    approvalStatus: s.approval_status,
    cancelledAt: s.cancelled_at,
    paymentConfirmedAt: s.payment_confirmed_at,
    paymentSubmittedAt: s.payment_submitted_at,
    status: s.status,
  });
  const hideStartsNow = reservation && s.start_asap === true;
  const running = sessionStayRunning({
    reservation,
    status: s.status,
    startedAt: s.started_at,
    endAt: s.end_at,
    endedAt: s.ended_at,
    cancelledAt: s.cancelled_at,
  });
  return (
    <View style={styles.container}>
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID="session-ready"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={[theme.colors.primary]}
          tintColor={theme.colors.primary}
        />
      }
    >
      <AmountDueBlock
        amount={amountDue}
        running={running}
        note={reservationParkingFeeNote(reservation)}
      />
      <StatusBlock
        value={statusLabel}
        tone={sessionStatusTone({
          reservation,
          approvalStatus: s.approval_status,
          cancelledAt: s.cancelled_at,
          paymentConfirmedAt: s.payment_confirmed_at,
          paymentSubmittedAt: s.payment_submitted_at,
          status: s.status,
        })}
        instructions={staffStayInstructions({
          pendingApproval,
          paymentDueText: s.payment_due_at ? formatLocalDateTime(s.payment_due_at) : null,
          paymentSubmittedAt: s.payment_submitted_at,
          autoCancelled,
          paymentConfirmedAt: s.payment_confirmed_at,
        }).map((text) => ({
          text,
          testID: text.startsWith('Pay by ')
            ? 'session-pay-by'
            : text.startsWith('The driver will have 5 minutes')
              ? 'reservation-payment-review'
              : text.startsWith('Confirm or reject this payment')
                ? 'reservation-payment-clock'
                : 'reservation-auto-cancelled',
        }))}
        testID="session-status"
      />

      <DetailSection title="Computation" testID="session-balance-box">
        {(() => {
          const calc = reservation && !s.end_at ? null : plannedPriceDetail(d.price);
          const canCalc = !!calc && (calc.lines.length > 0 || !!calc.summary);
          const applied = appliedRateLabel(
            appliedRateCard({
              setRate: s.set_rate,
              setRateName: s.set_rate_name,
              price: d.price,
            })
          );
          const rateText = applied || reservationRateLine(d.price);
          const canToggle = canCalc || !!rateText;
          const untilText =
            reservation || !d.price?.until
              ? null
              : d.price?.until_now
                ? `Up to now (${formatLocalDateTime(d.price.until)})`
                : `To ${formatLocalDateTime(d.price.until)}`;
          const nested = (
            <>
              {rateText ? (
                <Text style={styles.meta} testID="session-set-rate">
                  {sessionAppliedRateLabel()}: {rateText}
                </Text>
              ) : null}
              {canCalc && calc ? (
                <ParkingCalcDetails
                  summary={calc.summary}
                  lines={calc.lines}
                  untilText={untilText}
                  testID="session-price-calc"
                  lineTestID="session-part"
                  untilTestID="session-price-detail"
                />
              ) : null}
              {!canCalc && untilText ? (
                <Text style={styles.meta} testID="session-price-detail">
                  {untilText}
                </Text>
              ) : null}
            </>
          );
          return (
            <>
              <ParkingStayLine
                label={sessionParkingFeeLabel()}
                amountText={runningAmountLabel(formatPeso(d.parking ?? 0), running && !reservation)}
                canToggle={canToggle}
                open={priceOpen}
                onToggle={() => setPriceOpen((v) => !v)}
                testID="session-parking"
                toggleTestID="session-price-toggle"
              />
              {canToggle && priceOpen ? nested : null}
            </>
          );
        })()}
        {s.rate_changed_from?.name ? (
          <Text style={styles.rateChanged} testID="session-rate-changed">
            Rate changed from {s.rate_changed_from.name} (deactivated). Its hours are now priced by
            the active rates in effect.
          </Text>
        ) : null}
        {showOtherFees(d.charges) ? (
          <View testID="session-fees">
            <ParkingStayLine
              label={sessionOtherFeesLabel()}
              amountText={formatPeso(d.extra_fees)}
              canToggle
              open={feesOpen}
              onToggle={() => setFeesOpen((v) => !v)}
              testID="session-extra"
              toggleTestID="session-extra-toggle"
            />
            {feesOpen
              ? d.charges.map((c: any) => {
              const removable = open && !pendingApproval && c.type === 'additional_fee';
              return (
                <View key={c.id}>
                  <View style={styles.feeRow} testID={`fee-row-${c.description}`}>
                    <Text style={styles.feeText}>
                      {c.description}: {formatPeso(c.amount)}
                    </Text>
                    {removable ? (
                      <TouchableOpacity
                        onPress={() => {
                          setFeeError(null);
                          setConfirmFee(c.id);
                        }}
                        style={styles.feeX}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${c.description}`}
                        hitSlop={8}
                        testID={`fee-remove-${c.description}`}
                      >
                        <Text style={styles.feeXText}>×</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  {confirmFee === c.id ? (
                    <View style={styles.feeConfirm} testID="fee-remove-confirm">
                      <Text style={styles.meta}>
                        Remove {c.description} {formatPeso(c.amount)} from this session?
                      </Text>
                      <View style={styles.confirmRow}>
                        <Button
                          title="Remove"
                          size="small"
                          variant="danger"
                          loading={removing}
                          onPress={() => removeFee(c.id)}
                          testID="fee-remove-yes"
                        />
                        <Button
                          title="Keep"
                          size="small"
                          variant="outline"
                          onPress={() => setConfirmFee(null)}
                          testID="fee-remove-no"
                        />
                      </View>
                      {feeError ? (
                        <Text style={styles.meta} testID="fee-remove-error">
                          {feeError}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })
              : null}
          </View>
        ) : null}
        {paymentsDisplay(d.payments) === 'collapsible' ? (
          <TouchableOpacity
            onPress={() => setShowPayments((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showPayments }}
            testID="session-paid-toggle"
          >
            <Text style={styles.row} testID="session-paid">
              {Number(d.refunded) > 0 ? 'Paid (net)' : 'Paid'}: {formatPeso(d.paid)}{' '}
              <Text style={styles.toggle}>
                {paymentsToggleLabel(d.payments.length, showPayments)}
              </Text>
            </Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.row} testID="session-paid">
            {Number(d.refunded) > 0 ? 'Paid (net)' : 'Paid'}: {formatPeso(d.paid)}
          </Text>
        )}
        {paymentsDisplay(d.payments) === 'collapsible' && showPayments ? (
          <View testID="session-payment-list">
            {d.payments.map((p: any, i: number) => (
              <View key={p.id} style={styles.paymentLine} testID={`payment-row-${i}`}>
                <Text style={[styles.paymentRow, p.direction === 'refund' && styles.refundRow]}>
                  {p.direction === 'refund' ? 'Refund −' : ''}
                  {formatPeso(p.amount)} ·{' '}
                  {PAYMENT_METHOD_LABELS[p.method as PaymentMethod] || p.method} ·{' '}
                  {formatLocalDateTime(p.received_at)} · {p.recorded_by}
                  {p.note ? ` · ${p.note}` : ''}
                </Text>
                <PaymentProofLink path={p.receipt_path} testID={`payment-proof-${i}`} />
              </View>
            ))}
          </View>
        ) : null}
        {Number(d.refunded) > 0 ? (
          <Text style={styles.meta} testID="session-refunded">
            Refunded: {formatPeso(d.refunded)}
          </Text>
        ) : null}
        {Number(d.waived) > 0 ? (
          <Text style={styles.waived} testID="session-waived">
            Waived: {formatPeso(d.waived)}
          </Text>
        ) : null}
        {s.reservation_fee != null && !reservationFeeListedInCharges(d.charges) ? (
          <Text style={styles.row} testID="reservation-fee-box">
            Reservation fee: {formatPeso(s.reservation_fee)}
          </Text>
        ) : null}
      </DetailSection>

      <DetailSection title={sessionDetailInfoTitle(reservation)} testID="session-info">
        <InfoLine label="Listing" value={s.location_name} />
        {s.area_name && !openReservation ? <InfoLine label="Area" value={s.area_name} /> : null}
        {hideStartsNow ? null : (
          <InfoLine
            label="Start"
            value={s.start_asap ? 'ASAP' : formatLocalDateTime(s.started_at)}
          />
        )}
        {s.end_at ? <InfoLine label="End" value={formatLocalDateTime(s.end_at)} /> : null}
        {showReservationValidUntil(s.is_reservation, s.valid_until) ? (
          <InfoLine
            label="Valid until"
            value={formatLocalDateTime(s.valid_until)}
            testID="reservation-valid-until"
          />
        ) : null}
        {openReservation ? (
          <View testID="reservation-area">
            <FilterDropdown
              label="Area"
              value={s.area_id}
              options={areas
                .filter((a) => a.id === s.area_id || areaAllowsVehicle(a, s.vehicle_type))
                .map((a) => ({ value: a.id, label: a.name }))}
              onChange={(value) => {
                if (value) changeArea(value);
              }}
              highlightActive={false}
              style={styles.areaDropdown}
              testID="reservation-area-picker"
            />
            {areaError ? (
              <Text style={styles.error} testID="reservation-area-error">
                {areaError}
              </Text>
            ) : null}
          </View>
        ) : null}
      </DetailSection>

      <ReservedBySection
        userLabel={sessionUserLabel(s.driver_name, !s.driver_id)}
        avatarUrl={driverAvatar}
        vehicleType={s.vehicle_type}
        vehicleLabel={VEHICLE_TYPE_LABELS[s.vehicle_type as VehicleType] || s.vehicle_type}
        plate={s.plate}
        testID="session-reserved-by"
      />

      <View style={styles.actions} testID="session-actions">
      {ended && Number(d.refundable) > 0 ? (
        <View testID="session-payments">
          <View testID="refund-box">
            <Text style={styles.label}>
              Refund (up to {formatPeso(d.refundable)}
              {s.cancelled_at ? ' paid on this cancelled reservation' : ' overpaid'})
            </Text>
            <TextInput
              style={styles.input}
              value={payAmount}
              onChangeText={setPayAmount}
              keyboardType="decimal-pad"
              placeholder={Number(d.refundable).toFixed(2)}
              testID="refund-amount"
            />
            <View style={styles.chips}>
              {PAYMENT_METHODS.map((m) => (
                <TouchableOpacity
                  key={m}
                  onPress={() => setPayMethod(m)}
                  style={[styles.chip, payMethod === m && styles.chipOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: payMethod === m }}
                  testID={`refund-method-${m}`}
                >
                  <Text style={[styles.chipText, payMethod === m && styles.chipTextOn]}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[styles.input, { marginTop: theme.spacing.sm }]}
              value={payNote}
              onChangeText={setPayNote}
              placeholder="Note (optional), e.g. GCash ref"
              testID="refund-note"
            />
            {payError ? (
              <Text style={styles.error} testID="refund-error">
                {payError}
              </Text>
            ) : null}
            <Button
              title="Record refund"
              variant="outline"
              onPress={refund}
              loading={paying}
              testID="refund-submit"
              style={{ marginTop: theme.spacing.sm }}
            />
          </View>
        </View>
      ) : null}

      {open && reservation && !pendingApproval ? moneyButtons : null}

      {pendingApproval ? (
        <View testID="reservation-approval">
          {s.same_plate_overlap ? (
            <Text style={styles.error} testID="same-plate-overlap">
              This reservation overlaps another reservation for the same plate (
              {s.same_plate_overlap.plate}), so it can't be approved.
            </Text>
          ) : (
            <Button
              title="Approve for payment"
              onPress={() => {
                setApproveError(null);
                setApproveOpen(true);
              }}
              testID="reservation-approve"
            />
          )}
          <View style={{ marginTop: theme.spacing.md }}>
            <Button
              title="Reject"
              variant="danger"
              onPress={() => setRejectOpen(true)}
              testID="reservation-reject"
            />
          </View>
        </View>
      ) : null}

      {canConfirmPay ? (
        <View testID="reservation-confirm-pay" style={styles.actionGap}>
          <Button
            title="Confirm payment"
            onPress={confirmPayment}
            loading={confirmingPay}
            testID="reservation-confirm-payment"
          />
          <Button
            title="Reject payment"
            variant="dangerOutline"
            onPress={() => {
              setRejectPayError(null);
              setRejectPayOpen(true);
            }}
            testID="reservation-reject-payment"
            style={styles.actionGap}
          />
        </View>
      ) : null}

      {canConvert ? (
        <View testID="reservation-convert-box" style={styles.actionGap}>
          <Button
            title="Check in"
            onPress={() => {
              setCheckInError(null);
              setCheckInOpen(true);
            }}
            testID="reservation-convert"
          />
        </View>
      ) : null}

      {!ended && !reservation ? moneyButtons : null}
      {canEditSessionDetails(s) ? (
        <Button
          title="Edit details"
          variant="outline"
          onPress={openEdit}
          testID="session-edit"
          style={styles.actionGap}
        />
      ) : null}

      {!ended && !reservation ? (
        <View testID="session-end-box" style={styles.actionGap}>
          {endError ? (
            <View testID="end-blocked">
              <Text style={styles.error}>{endError.text}</Text>
              {endError.balance > 0 ? (
                <Button
                  title={`Apply payment of ${formatPeso(endError.balance)}`}
                  size="small"
                  onPress={() => openPay(endError.balance)}
                  testID="end-pay-shortcut"
                />
              ) : null}
              {endError.balance > 0 && d.can_waive ? (
                <>
                  <TextInput
                    style={[styles.input, { marginTop: theme.spacing.sm }]}
                    value={waiveNote}
                    onChangeText={setWaiveNote}
                    placeholder="Or waive it: reason"
                    testID="waive-note"
                  />
                  <Button
                    title="Waive balance and end"
                    size="small"
                    variant="outline"
                    onPress={() => end(true)}
                    disabled={!waiveNote.trim()}
                    testID="waive-end"
                    style={{ marginTop: theme.spacing.sm }}
                  />
                </>
              ) : null}
            </View>
          ) : null}
          <Button
            title="End session"
            variant="danger"
            onPress={() => end(false)}
            loading={ending}
            testID="session-end"
            style={{ marginTop: theme.spacing.sm }}
          />
        </View>
      ) : null}

      {error ? (
        <Text style={styles.error} testID="session-error">
          {error}
        </Text>
      ) : null}
      {/* PAD-11: walk-ins have no driver account, so Open Chat is only for sessions
          booked by a driver (driver_id is set on reservations, never on walk-ins). */}
      {s.driver_id ? (
        <Button
          title="Open Chat"
          icon="chatbubble-outline"
          variant="outline"
          onPress={() => router.push(`/chat/${s.location_id}?driverId=${s.driver_id}` as never)}
          testID="session-chat"
          style={styles.actionGap}
        />
      ) : null}
      {canStaffCancelReservation(s) ? (
        <View testID="reservation-cancel-box" style={styles.actionGap}>
          <Button
            title="Cancel reservation"
            variant="dangerOutline"
            onPress={() => setCancelOpen(true)}
            testID="reservation-cancel"
          />
        </View>
      ) : null}
      </View>
      <Modal
        visible={approveOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!approving) setApproveOpen(false);
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog} testID="reservation-approve-dialog">
            <Text style={styles.dialogTitle}>Approve this reservation for payment?</Text>
            <Text style={styles.meta} testID="reservation-approve-note">
              {staffPaymentReviewNote()}
            </Text>
            {approveError ? (
              <Text style={styles.error} testID="reservation-approve-error">
                {approveError}
              </Text>
            ) : null}
            <Button
              title="Approve for payment"
              onPress={approve}
              loading={approving}
              testID="reservation-approve-confirm"
            />
            <Button
              title="Keep it"
              variant="outline"
              onPress={() => setApproveOpen(false)}
              disabled={approving}
              testID="reservation-approve-keep"
            />
          </View>
        </View>
      </Modal>
      <Modal
        visible={rejectPayOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!rejectingPay) setRejectPayOpen(false);
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog} testID="reservation-reject-payment-dialog">
            <Text style={styles.dialogTitle}>Reject this payment proof?</Text>
            <Text style={styles.meta}>
              The driver can submit proof again. If the payment window has ended, it starts again.
            </Text>
            {rejectPayError ? (
              <Text style={styles.error} testID="reservation-reject-payment-error">
                {rejectPayError}
              </Text>
            ) : null}
            <Button
              title="Reject payment"
              variant="danger"
              onPress={rejectPayment}
              loading={rejectingPay}
              testID="reservation-reject-payment-confirm"
            />
            <Button
              title="Keep it"
              variant="outline"
              onPress={() => setRejectPayOpen(false)}
              disabled={rejectingPay}
              testID="reservation-reject-payment-keep"
            />
          </View>
        </View>
      </Modal>
      <Modal
        visible={rejectOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!rejecting) setRejectOpen(false);
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog} testID="reservation-reject-dialog">
            <Text style={styles.dialogTitle}>Reject this reservation?</Text>
            <SlideToConfirm
              label="Slide to reject"
              onConfirm={reject}
              loading={rejecting}
              resetKey={rejectAttempt}
              testID="reservation-reject-slide"
            />
            <Button
              title="Keep it"
              variant="outline"
              onPress={() => setRejectOpen(false)}
              disabled={rejecting}
              testID="reservation-reject-keep"
            />
          </View>
        </View>
      </Modal>
      <Modal
        visible={checkInOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!converting) setCheckInOpen(false);
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog} testID="reservation-checkin-dialog">
            <Text style={styles.dialogTitle}>Check in this reservation?</Text>
            <Text style={styles.meta}>This starts the parking session.</Text>
            {checkInError ? (
              <Text style={styles.error} testID="reservation-checkin-error">
                {checkInError}
              </Text>
            ) : null}
            <Button
              title="Check in"
              onPress={convertReservation}
              loading={converting}
              testID="reservation-checkin-confirm"
            />
            <Button
              title="Keep it"
              variant="outline"
              onPress={() => setCheckInOpen(false)}
              disabled={converting}
              testID="reservation-checkin-keep"
            />
          </View>
        </View>
      </Modal>
      <Modal
        visible={cancelOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!ending) setCancelOpen(false);
        }}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog} testID="reservation-cancel-dialog">
            <Text style={styles.dialogTitle}>Cancel this reservation?</Text>
            <Text style={styles.meta}>
              It hasn't started, so cancelling closes it with no parking fee. Payments already
              applied stay recorded.
            </Text>
            <TextInput
              style={styles.input}
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="Reason (optional)"
              testID="cancel-reason"
            />
            {cancelError ? (
              <Text style={styles.error} testID="cancel-error">
                {cancelError}
              </Text>
            ) : null}
            <SlideToConfirm
              label="Slide to cancel"
              onConfirm={cancelReservation}
              loading={ending}
              resetKey={cancelAttempt}
              testID="reservation-cancel-slide"
            />
            <Button
              title="Keep it"
              variant="outline"
              onPress={() => setCancelOpen(false)}
              disabled={ending}
              testID="reservation-cancel-keep"
            />
          </View>
        </View>
      </Modal>
    </ScrollView>
    <AdBanner onShownChange={onBannerShownChange} testID="staff-session-ad" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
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
  areaDropdown: { maxWidth: '100%', alignSelf: 'flex-start', marginTop: theme.spacing.xs },
  refundRow: { color: theme.colors.danger },
  chat: {
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  actions: {
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  actionGap: { marginTop: theme.spacing.sm },
  action: { flex: 1 },
  moneyRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    marginHorizontal: 0,
    marginTop: theme.spacing.sm,
  },
  feeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
    paddingLeft: theme.spacing.sm,
  },
  feeText: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, flex: 1 },
  feeX: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  feeXText: { fontSize: 16, lineHeight: 18, color: theme.colors.danger, fontWeight: '700' },
  feeConfirm: {
    marginTop: theme.spacing.xs,
    marginLeft: theme.spacing.sm,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.sm,
    backgroundColor: theme.colors.background,
  },
  toggle: { ...theme.typography.bodySmall, color: theme.colors.primary, fontWeight: '600' },
  paymentLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: 2,
    paddingLeft: theme.spacing.sm,
  },
  paymentRow: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    flexShrink: 1,
  },
  confirmRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  centered: { alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg },
  header: { padding: theme.spacing.lg, backgroundColor: theme.colors.primary },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  headerEdit: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plate: { ...theme.typography.h2, color: '#fff' },
  headerMeta: { ...theme.typography.body, color: '#fff', opacity: 0.9 },
  section: {
    margin: theme.spacing.md,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface,
  },
  heading: { ...theme.typography.h3 },
  label: {
    ...theme.typography.body,
    fontWeight: '600',
    marginTop: theme.spacing.md,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    fontSize: 16,
    backgroundColor: theme.colors.background,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
  chip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipOn: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { ...theme.typography.bodySmall },
  chipTextOn: { color: '#fff', fontWeight: '600' },
  row: { ...theme.typography.body, marginTop: 4 },
  meta: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, marginTop: 2 },
  waived: {
    ...theme.typography.body,
    color: theme.colors.warning,
    fontWeight: '700',
    marginTop: 4,
  },
  balance: { ...theme.typography.h3, color: theme.colors.primary, marginTop: theme.spacing.sm },
  negative: { color: theme.colors.danger },
  rateChanged: {
    ...theme.typography.bodySmall,
    color: '#92400e',
    backgroundColor: '#fef3c7',
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.sm,
    marginVertical: theme.spacing.xs,
  },
  error: { ...theme.typography.body, color: theme.colors.danger, margin: theme.spacing.md },
});
