import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TextInput,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { DateTimeField } from '../../src/components/DateTimeField';
import { FilterDropdown } from '../../src/components/FilterDropdown';
import { PaymentReceiptThumb } from '../../src/components/PaymentReceiptThumb';
import { SlideToConfirm } from '../../src/components/SlideToConfirm';
import { AREA_SELECT, areaAllowsVehicle, sortAreas, type Area } from '../../src/lib/areas';
import { reservationErrorMessage, plannedPriceDetail } from '../../src/lib/reservations';
import { supabase } from '../../src/lib/supabase';
import { firstParam } from '../../src/lib/params';
import { showToast } from '../../src/stores/toastStore';
import { theme } from '../../src/lib/theme';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import {
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  balanceToSettle,
  isNegativeBalance,
  canApplyPayment,
  canEditSession,
  canEditSessionDetails,
  paymentsDisplay,
  refundAmountError,
  sessionReturnRoute,
  walkInErrorMessage,
  type PaymentMethod,
  setRateLabel,
  manilaDateTime,
  manilaToIso,
} from '../../src/lib/walkIn';
import { VEHICLE_TYPE_LABELS, type VehicleType } from '../../src/lib/searchFilters';
import { Ionicons } from '@expo/vector-icons';
import { formatLocalDateTime, formatPeso } from '../../src/utils/formatters';

// One session (opened from Active Sessions or the Availability Sessions tab): see the amount
// due and balance; Edit details and Apply payment open their own screens (rj t131u) and this
// page reloads when you come back; apply fees; end it once the balance is settled
// (server-enforced).
export default function SessionScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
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
  const [rejecting, setRejecting] = React.useState(false);
  const [rejectAttempt, setRejectAttempt] = React.useState(0);
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [priceOpen, setPriceOpen] = React.useState(true);
  const [payMethod, setPayMethod] = React.useState<PaymentMethod>('cash');
  const [payNote, setPayNote] = React.useState('');
  const [payError, setPayError] = React.useState<string | null>(null);
  const [paying, setPaying] = React.useState(false);
  const [endError, setEndError] = React.useState<{ text: string; balance: number } | null>(null);
  const [waiveNote, setWaiveNote] = React.useState('');
  const [ending, setEnding] = React.useState(false);
  const [confirmingPay, setConfirmingPay] = React.useState(false);
  const [converting, setConverting] = React.useState(false);
  const [extending, setExtending] = React.useState(false);
  const [extendDate, setExtendDate] = React.useState('');
  const [extendTime, setExtendTime] = React.useState('');
  const [extendError, setExtendError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!id) return;
    const { data, error: e } = await supabase.rpc('session_details', { p_session_id: id });
    if (e || data?.error) {
      setError(e?.message || walkInErrorMessage(data?.error));
      return;
    }
    setError(null);
    setD(data);
    if (data.session?.valid_until) {
      const until = manilaDateTime(data.session.valid_until);
      setExtendDate(until.date);
      setExtendTime(until.time);
    }
    const { data: areaRows } = await supabase
      .from('areas')
      .select(AREA_SELECT)
      .eq('location_id', data.session.location_id);
    setAreas(sortAreas((areaRows || []) as unknown as Area[]));
  }, [id]);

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
    setError(null);
    try {
      const { data, error: e } = await supabase.rpc('approve_reservation', { p_session_id: id });
      if (e || data?.error) {
        setError(reservationErrorMessage(data?.error || e?.message));
        await load();
        return;
      }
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
    setError(null);
    try {
      const { data, error: e } = await supabase.rpc('convert_reservation', { p_session_id: id });
      if (e || data?.error) {
        setError(reservationErrorMessage(data?.error || e?.message));
        await load();
        return;
      }
      showToast('Converted to a session', 'success');
      await load();
    } finally {
      setConverting(false);
    }
  };

  const extendValidity = async () => {
    setExtendError(null);
    const iso = manilaToIso(extendDate, extendTime, 'Valid until');
    if (typeof iso !== 'string') {
      setExtendError(iso.error);
      return;
    }
    setExtending(true);
    try {
      const { data, error: e } = await supabase.rpc('extend_reservation_validity', {
        p_session_id: id,
        p_valid_until: iso,
      });
      if (e || data?.error) {
        setExtendError(reservationErrorMessage(data?.error || e?.message));
        return;
      }
      showToast('Valid until extended', 'success');
      await load();
    } finally {
      setExtending(false);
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
  const reservation = !!s.reservation;
  const pendingApproval = reservation && s.approval_status === 'pending' && !s.cancelled_at;
  const autoCancelled = !!s.auto_cancelled_at;
  const openReservation = reservation && !s.cancelled_at;
  const canConfirmPay =
    reservation &&
    !!s.payment_submitted_at &&
    !s.payment_confirmed_at &&
    (!s.cancelled_at || autoCancelled);
  const canConvert = reservation && !!s.payment_confirmed_at && (!s.cancelled_at || autoCancelled);
  const canExtend = openReservation && !!s.payment_confirmed_at && !!s.valid_until;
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
  return (
    <ScrollView style={styles.container} contentContainerStyle={bottomInset} testID="session-ready">
      <View style={styles.header}>
        <View style={styles.headerRow}>
          <Text style={[styles.plate, { flex: 1 }]} testID="session-plate">
            {s.plate}
          </Text>
          {canEditSessionDetails(s) ? (
            <TouchableOpacity
              onPress={openEdit}
              accessibilityRole="button"
              accessibilityLabel="Edit details"
              hitSlop={8}
              style={styles.headerEdit}
              testID="session-edit"
            >
              <Ionicons name="pencil" size={22} color="#fff" />
            </TouchableOpacity>
          ) : null}
        </View>
        <Text style={styles.headerMeta}>
          {VEHICLE_TYPE_LABELS[s.vehicle_type as VehicleType] || s.vehicle_type} · {s.location_name}
          {s.area_name ? ` (${s.area_name})` : ''} ·{' '}
          {s.approval_status === 'rejected'
            ? `Reservation rejected ${formatLocalDateTime(s.cancelled_at)}`
            : s.cancelled_at
              ? `Reservation cancelled ${formatLocalDateTime(s.cancelled_at)}`
              : reservation && s.approval_status === 'pending'
                ? `For approval · starts ${s.start_asap ? 'Now' : formatLocalDateTime(s.started_at)}`
                : reservation && s.payment_confirmed_at
                  ? `Ready to check in${s.valid_until ? ` · valid until ${formatLocalDateTime(s.valid_until)}` : ''}`
                  : reservation && s.payment_submitted_at
                    ? 'Payment submitted'
                    : reservation && s.approval_status === 'approved'
                      ? `Approved for payment${s.payment_due_at ? ` · pay by ${formatLocalDateTime(s.payment_due_at)}` : ''}`
                      : reservation
                        ? `Reservation · starts ${s.start_asap ? 'Now' : formatLocalDateTime(s.started_at)}`
                        : s.status === 'overdue'
                          ? 'Overdue'
                          : ended
                            ? `Ended ${formatLocalDateTime(s.ended_at)}`
                            : 'Active'}
        </Text>
      </View>

      <View style={styles.section} testID="session-balance-box">
        <Text style={styles.row}>
          {reservation ? 'Planned stay' : 'Parking'}: {formatPeso(d.parking)}
        </Text>
        {setRateLabel(s) ? (
          <Text style={styles.meta} testID="session-set-rate">
            Set rate: {setRateLabel(s)}
          </Text>
        ) : null}
        {(() => {
          const calc = plannedPriceDetail(d.price);
          const canCalc = !!calc && (calc.lines.length > 0 || !!calc.summary);
          if (!canCalc || !calc) return null;
          return (
            <>
              <TouchableOpacity
                onPress={() => setPriceOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityState={{ expanded: priceOpen }}
                testID="session-price-toggle"
              >
                <Text style={styles.toggle}>
                  {priceOpen ? '▾ Hide calculation' : '▸ How this is calculated'}
                </Text>
              </TouchableOpacity>
              {priceOpen ? (
                <View testID="session-price-calc">
                  {calc.summary ? <Text style={styles.meta}>{calc.summary}</Text> : null}
                  {calc.lines.map((line, i) => (
                    <Text
                      key={`${line.label}-${i}`}
                      style={styles.meta}
                      testID={`session-part-${i}`}
                    >
                      {line.label} · {formatPeso(line.amount)}
                    </Text>
                  ))}
                </View>
              ) : null}
            </>
          );
        })()}
        {s.rate_changed_from?.name ? (
          <Text style={styles.rateChanged} testID="session-rate-changed">
            Rate changed from {s.rate_changed_from.name} (deactivated). Its hours are now priced by
            the active rates in effect.
          </Text>
        ) : null}
        <Text style={styles.meta} testID="session-price-detail">
          {reservation && !s.end_at
            ? `From ${formatLocalDateTime(s.started_at)} · minimum charge until an End is set`
            : d.price?.until_now
              ? `Up to now (${formatLocalDateTime(d.price.until)})`
              : `To ${formatLocalDateTime(d.price?.until)}`}
        </Text>
        {d.charges.length ? (
          <View testID="session-fees">
            <Text style={styles.row} testID="session-extra">
              Extra fees: {formatPeso(d.extra_fees)}
            </Text>
            {d.charges.map((c: any) => {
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
            })}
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
                {showPayments ? '▾ Hide' : `▸ ${d.payments.length} payments`}
              </Text>
            </Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.row} testID="session-paid">
            {Number(d.refunded) > 0 ? 'Paid (net)' : 'Paid'}: {formatPeso(d.paid)}
          </Text>
        )}
        {paymentsDisplay(d.payments) === 'single' ||
        (paymentsDisplay(d.payments) === 'collapsible' && showPayments) ? (
          <View testID="session-payment-list">
            {d.payments.map((p: any, i: number) => (
              <Text
                key={p.id}
                style={[styles.paymentRow, p.direction === 'refund' && styles.refundRow]}
                testID={`payment-row-${i}`}
              >
                {p.direction === 'refund' ? 'Refund −' : ''}
                {formatPeso(p.amount)} ·{' '}
                {PAYMENT_METHOD_LABELS[p.method as PaymentMethod] || p.method} ·{' '}
                {formatLocalDateTime(p.received_at)} · {p.recorded_by}
                {p.note ? ` · ${p.note}` : ''}
              </Text>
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
        <Text
          style={[styles.balance, isNegativeBalance(d.balance) && styles.negative]}
          testID="session-balance"
        >
          Balance: {formatPeso(d.balance)}
        </Text>
      </View>

      {open && reservation && !pendingApproval ? (
        <View style={{ marginHorizontal: theme.spacing.md }}>{moneyButtons}</View>
      ) : null}
      {ended && Number(d.refundable) > 0 ? (
        <View style={styles.section} testID="session-payments">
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

      {s.reservation_fee != null ? (
        <View style={styles.section} testID="reservation-fee-box">
          <Text style={styles.row}>Reservation fee: {formatPeso(s.reservation_fee)}</Text>
          {s.payment_due_at && !s.payment_submitted_at ? (
            <Text style={styles.meta}>Pay by {formatLocalDateTime(s.payment_due_at)}</Text>
          ) : null}
          {s.valid_until ? (
            <Text style={styles.meta} testID="reservation-valid-until">
              Valid until {formatLocalDateTime(s.valid_until)}
            </Text>
          ) : null}
          {autoCancelled ? (
            <Text style={styles.meta} testID="reservation-auto-cancelled">
              This reservation was cancelled automatically. Convert it after the fee is confirmed.
            </Text>
          ) : null}
          <PaymentReceiptThumb path={s.receipt_path} testID="reservation-receipt" />
        </View>
      ) : null}

      {openReservation ? (
        <View style={styles.section} testID="reservation-area">
          <Text style={styles.heading}>Area</Text>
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

      {pendingApproval ? (
        <View style={styles.section} testID="reservation-approval">
          <Text style={styles.heading}>For approval</Text>
          {s.same_plate_overlap ? (
            <Text style={styles.error} testID="same-plate-overlap">
              This reservation overlaps another reservation for the same plate (
              {s.same_plate_overlap.plate}), so it can't be approved.
            </Text>
          ) : (
            <Button
              title="Approve for payment"
              onPress={approve}
              loading={approving}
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
        <View style={styles.section} testID="reservation-confirm-pay">
          <Button
            title="Confirm payment"
            onPress={confirmPayment}
            loading={confirmingPay}
            testID="reservation-confirm-payment"
          />
        </View>
      ) : null}

      {canConvert ? (
        <View style={styles.section} testID="reservation-convert-box">
          <Button
            title="Convert to session"
            onPress={convertReservation}
            loading={converting}
            testID="reservation-convert"
          />
        </View>
      ) : null}

      {canExtend ? (
        <View style={styles.section} testID="reservation-extend-box">
          <Text style={styles.heading}>Extend Valid until</Text>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <DateTimeField
              mode="date"
              value={extendDate}
              onChange={setExtendDate}
              style={{ flex: 1 }}
              testID="reservation-extend-date"
            />
            <DateTimeField
              mode="time"
              value={extendTime}
              onChange={setExtendTime}
              style={{ flex: 1 }}
              testID="reservation-extend-time"
            />
          </View>
          {extendError ? (
            <Text style={styles.error} testID="reservation-extend-error">
              {extendError}
            </Text>
          ) : null}
          <Button
            title="Extend Valid until"
            variant="outline"
            onPress={extendValidity}
            loading={extending}
            testID="reservation-extend"
            style={{ marginTop: theme.spacing.sm }}
          />
        </View>
      ) : null}

      {openReservation && !pendingApproval ? (
        <View style={styles.section} testID="reservation-cancel-box">
          <Button
            title="Cancel reservation"
            variant="danger"
            onPress={() => setCancelOpen(true)}
            testID="reservation-cancel"
          />
        </View>
      ) : null}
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

      {!ended && !reservation ? (
        <View style={styles.section} testID="session-end-box">
          <Text style={styles.heading}>End session</Text>
          <Text style={styles.meta}>
            The amount is worked out at the end time, or now if there is no end. Any balance must be
            settled first.
          </Text>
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
          {moneyButtons}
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
          style={styles.chat}
        />
      ) : null}
    </ScrollView>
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
  paymentRow: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: 2,
    paddingLeft: theme.spacing.sm,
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
