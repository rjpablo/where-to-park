import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { theme } from '../lib/theme';

/** PAD-9 (rj t249u, t251u): "EV Charging" switch on List Your Space and Edit listing. */
export function EvChargersSwitch({
  value,
  onChange,
  testID,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  testID?: string;
}) {
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.switchLabel}>EV Charging</Text>
        <Text style={styles.switchHint}>Drivers can filter for parking with EV charging.</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel="EV Charging"
        testID={testID}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.md,
  },
  switchLabel: { ...theme.typography.body, fontWeight: '600', color: theme.colors.text.primary },
  switchHint: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
});
