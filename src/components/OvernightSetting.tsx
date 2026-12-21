import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { overnightWindowLabel } from '../lib/overnight';
import { theme } from '../lib/theme';
import { formatPeso } from '../utils/formatters';

type Policy = {
  overnight_enabled?: boolean | null;
  overnight_start?: string | null;
  overnight_end?: string | null;
  overnight_amount?: number | string | null;
} | null;

/**
 * The Overnight fee card on Listing details. The switch itself is on List Your Space
 * and Edit listing. A free listing does not render this.
 */
export function OvernightSetting({ policy }: { policy: Policy }) {
  if (policy?.overnight_enabled !== true) return null;
  const amount = Number(policy.overnight_amount);
  const hours = overnightWindowLabel(policy.overnight_start, policy.overnight_end);
  if (!hours || !Number.isFinite(amount)) return null;
  return (
    <View style={styles.card} testID="overnight-fee">
      <Text style={styles.name}>Overnight fee</Text>
      <Text style={styles.amount}>{formatPeso(amount)}</Text>
      <Text style={styles.hours}>{hours}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.sm,
  },
  name: { ...theme.typography.body, color: theme.colors.text.primary },
  amount: {
    ...theme.typography.body,
    fontWeight: '600',
    color: theme.colors.primary,
    marginTop: theme.spacing.xs,
  },
  hours: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.xs,
  },
});
