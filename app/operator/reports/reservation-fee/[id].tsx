import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PaymentReceiptThumb } from '../../../../src/components/PaymentReceiptThumb';
import { useBottomInset } from '../../../../src/hooks/useBottomInset';
import { formatManilaWhen } from '../../../../src/lib/collections';
import { firstParam } from '../../../../src/lib/params';
import {
  parseReservationFeePayment,
  reservationFeePaymentType,
  reservationFeePeso,
  reservationFeeSessionHref,
  reservationFeeTabLabel,
  reservationFeeVehicleLabel,
  type ReservationFeeItem,
} from '../../../../src/lib/reservationFees';
import { supabase } from '../../../../src/lib/supabase';
import { theme } from '../../../../src/lib/theme';

export default function ReservationFeePaymentScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const id = firstParam(useLocalSearchParams<{ id?: string | string[] }>().id);
  const [payment, setPayment] = React.useState<ReservationFeeItem | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!id) {
      setError('Payment not found.');
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      const { data, error: rpcError } = await supabase.rpc('operator_reservation_fee_payment', {
        p_payment_id: id,
      });
      if (cancelled) return;
      if (rpcError) {
        setError(rpcError.message);
        setPayment(null);
        setLoading(false);
        return;
      }
      const parsed = parseReservationFeePayment(data);
      if ('error' in parsed) {
        setError(parsed.error);
        setPayment(null);
      } else {
        setPayment(parsed);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]} testID="reservation-fee-payment-loading">
        <Text>Loading...</Text>
      </View>
    );
  }

  if (!payment) {
    return (
      <View
        style={[styles.container, styles.centered, bottomInset]}
        testID="reservation-fee-payment-missing"
      >
        <Text style={styles.error}>{error || 'Payment not found.'}</Text>
      </View>
    );
  }

  const startText = payment.startAsap
    ? 'ASAP'
    : payment.startedAt
      ? formatManilaWhen(payment.startedAt)
      : '';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID="reservation-fee-payment-ready"
    >
      <Pressable
        style={styles.card}
        onPress={() => router.push(reservationFeeSessionHref(payment.sessionId) as never)}
        testID="reservation-fee-payment-reservation"
      >
        <Text style={styles.heading}>Reservation</Text>
        {payment.listing ? <Text style={styles.row}>Listing: {payment.listing}</Text> : null}
        {payment.plate ? <Text style={styles.row}>Plate: {payment.plate}</Text> : null}
        {reservationFeeVehicleLabel(payment.vehicleType) ? (
          <Text style={styles.row}>Vehicle: {reservationFeeVehicleLabel(payment.vehicleType)}</Text>
        ) : null}
        {startText ? <Text style={styles.row}>Start: {startText}</Text> : null}
        <Text style={styles.link}>Open reservation details</Text>
      </Pressable>
      <View style={styles.card}>
        <Text style={styles.heading}>Payment</Text>
        <Text style={styles.row} testID="reservation-fee-payment-type">
          Payment type: {reservationFeePaymentType(payment.method)}
        </Text>
        <Text style={styles.row} testID="reservation-fee-payment-status">
          Status: {reservationFeeTabLabel(payment.payoutStatus)}
        </Text>
        <Text style={styles.amountLabel}>Total amount paid</Text>
        <Text style={styles.amount} testID="reservation-fee-payment-amount">
          {reservationFeePeso(payment.amount)}
        </Text>
        {payment.collectedAt ? (
          <Text style={styles.meta}>{formatManilaWhen(payment.collectedAt)}</Text>
        ) : null}
        <PaymentReceiptThumb path={payment.receiptPath} testID="reservation-fee-payment-proof" />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  centered: { alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg },
  error: { ...theme.typography.bodySmall, color: theme.colors.danger },
  card: {
    marginHorizontal: theme.spacing.md,
    marginTop: theme.spacing.md,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  heading: { ...theme.typography.h3, color: theme.colors.text.primary, marginBottom: theme.spacing.sm },
  row: { ...theme.typography.body, color: theme.colors.text.primary, marginTop: 4 },
  link: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    fontWeight: '600',
    marginTop: theme.spacing.sm,
  },
  amountLabel: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.md,
  },
  amount: { ...theme.typography.h2, color: theme.colors.primary, marginTop: theme.spacing.xs },
  meta: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, marginTop: 4 },
});
