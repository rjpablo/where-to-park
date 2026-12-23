import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useBottomInset } from '../../../src/hooks/useBottomInset';
import { reportOperators, type MembershipRow } from '../../../src/lib/collections';
import { firstParam } from '../../../src/lib/params';
import { vehicleTypeIcon } from '../../../src/lib/savedVehicles';
import {
  groupReservationFeesByDate,
  parseReservationFeesReport,
  RESERVATION_FEE_TABS,
  reservationFeePayoutPeso,
  reservationFeePeso,
  reservationFeeTabLabel,
  type ReservationFeeTab,
  type ReservationFeesReport,
} from '../../../src/lib/reservationFees';
import { supabase } from '../../../src/lib/supabase';
import { theme } from '../../../src/lib/theme';
import { useAuthStore } from '../../../src/stores/authStore';

export default function ReservationFeesScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const userId = useAuthStore((s) => s.user?.id);
  const requestedId = firstParam(
    useLocalSearchParams<{ operatorId?: string | string[] }>().operatorId
  );
  const [operatorId, setOperatorId] = React.useState<string | null>(requestedId ?? null);
  const [allowed, setAllowed] = React.useState<boolean | null>(null);
  const [tab, setTab] = React.useState<ReservationFeeTab>('pending_validation');
  const [report, setReport] = React.useState<ReservationFeesReport | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!userId) {
      setAllowed(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error: memError } = await supabase
        .from('operator_members')
        .select('operator_id, role, created_at')
        .eq('profile_id', userId);
      if (cancelled) return;
      if (memError) {
        setAllowed(false);
        setError(memError.message);
        setLoading(false);
        return;
      }
      const memberships = (data || []) as {
        operator_id: string;
        role: string;
        created_at: string;
      }[];
      const rows: MembershipRow[] = memberships.map((row) => ({
        operatorId: row.operator_id,
        role: row.role,
        createdAt: row.created_at,
        name: null,
      }));
      const list = reportOperators(rows);
      if (requestedId && !list.some((op) => op.id === requestedId)) {
        setAllowed(false);
        setLoading(false);
        return;
      }
      const id = requestedId ?? list[0]?.id ?? null;
      if (!id) {
        setAllowed(false);
        setLoading(false);
        return;
      }
      setOperatorId(id);
      setAllowed(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, requestedId]);

  React.useEffect(() => {
    if (!allowed || !operatorId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      const { data, error: rpcError } = await supabase.rpc('operator_reservation_fees_report', {
        p_operator_id: operatorId,
      });
      if (cancelled) return;
      if (rpcError) {
        setError(rpcError.message);
        setReport(null);
        setLoading(false);
        return;
      }
      const parsed = parseReservationFeesReport(data);
      if ('error' in parsed) {
        setError(parsed.error);
        setReport(null);
      } else {
        setReport(parsed);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [allowed, operatorId]);

  if (allowed === false) {
    return (
      <View
        style={[styles.container, styles.centered, bottomInset]}
        testID="reservation-fees-denied"
      >
        <Text style={styles.body}>Owners and managers only.</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    );
  }

  const current = report?.[tab];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID="reservation-fees-ready"
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabs}
        testID="reservation-fees-tabs"
      >
        {RESERVATION_FEE_TABS.map((key) => {
          const on = key === tab;
          const count = report?.[key].count ?? 0;
          return (
            <Pressable
              key={key}
              onPress={() => setTab(key)}
              style={[styles.tab, on && styles.tabOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              testID={`reservation-fees-tab-${key}`}
            >
              <Text style={[styles.tabText, on && styles.tabTextOn]}>
                {reservationFeeTabLabel(key)} ({count})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {error ? (
        <Text style={styles.error} testID="reservation-fees-error">
          {error}
        </Text>
      ) : null}
      {loading && !report ? <Text style={styles.empty}>Loading...</Text> : null}
      {current ? (
        <View>
          <View style={styles.summary} testID="reservation-fees-summary">
            <Text style={styles.meta}>Total potential payout</Text>
            <Text style={styles.payoutTotal} testID="reservation-fees-operator">
              {reservationFeePayoutPeso(current.operatorAmount)}
            </Text>
          </View>
          {current.items.length === 0 ? (
            <Text style={styles.empty} testID="reservation-fees-empty">
              No reservation fees in this status.
            </Text>
          ) : (
            groupReservationFeesByDate(current.items).map((group) => (
              <View key={group.date || 'unknown'} testID={`reservation-fees-day-${group.date}`}>
                <Text style={styles.dateHeader}>{group.label}</Text>
                {group.items.map((item) => (
                  <Pressable
                    key={item.paymentId}
                    style={styles.line}
                    onPress={() =>
                      router.push(
                        (`/operator/reports/reservation-fee/${item.paymentId}` +
                          `?operatorId=${operatorId}`) as never
                      )
                    }
                    testID={`reservation-fees-item-${item.paymentId}`}
                  >
                    <View style={styles.cardLeft}>
                      {item.listing ? <Text style={styles.rowLabel}>{item.listing}</Text> : null}
                      {item.plate ? (
                        <View style={styles.plateRow}>
                          <MaterialCommunityIcons
                            name={vehicleTypeIcon(item.vehicleType)}
                            size={16}
                            color={theme.colors.text.primary}
                          />
                          <Text style={styles.plate}>{item.plate}</Text>
                        </View>
                      ) : null}
                      <View style={styles.feeRow}>
                        <Text style={styles.feeLabel}>Reservation fee:</Text>
                        <Text style={styles.feeValue}>{reservationFeePeso(item.amount)}</Text>
                      </View>
                    </View>
                    <Text style={styles.payout}>{reservationFeePayoutPeso(item.operatorAmount)}</Text>
                  </Pressable>
                ))}
              </View>
            ))
          )}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  centered: { alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg },
  body: { ...theme.typography.body, color: theme.colors.text.primary },
  error: { ...theme.typography.bodySmall, color: theme.colors.danger, margin: theme.spacing.md },
  meta: { ...theme.typography.bodySmall, color: theme.colors.text.secondary },
  empty: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginHorizontal: theme.spacing.md,
  },
  tabs: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  tab: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  tabOn: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  tabText: { ...theme.typography.bodySmall, color: theme.colors.text.primary, fontWeight: '600' },
  tabTextOn: { color: theme.colors.text.inverse },
  summary: {
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.md,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
  },
  payoutTotal: {
    ...theme.typography.h1,
    color: theme.colors.success,
    marginTop: theme.spacing.xs,
  },
  dateHeader: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    fontWeight: '600',
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    marginTop: theme.spacing.xs,
  },
  line: {
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.md,
  },
  cardLeft: { flex: 1 },
  feeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  rowLabel: {
    ...theme.typography.body,
    color: theme.colors.text.primary,
    lineHeight: 18,
    includeFontPadding: false,
  },
  plateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  plate: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.primary,
    lineHeight: 16,
    includeFontPadding: false,
  },
  feeLabel: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.primary,
    lineHeight: 16,
    includeFontPadding: false,
  },
  feeValue: {
    ...theme.typography.body,
    color: theme.colors.text.primary,
    lineHeight: 18,
    includeFontPadding: false,
  },
  payout: { ...theme.typography.h2, color: theme.colors.success, fontWeight: '400' },
});
