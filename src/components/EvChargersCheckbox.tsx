import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EV_COLOR, EV_ICON } from '../lib/ev';
import { theme } from '../lib/theme';

/** PAD-9 (rj t249u): "Has EV chargers" check box on List Your Space and Edit listing. */
export function EvChargersCheckbox({
  value,
  onChange,
  testID,
}: {
  value: boolean;
  onChange: (next: boolean) => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      accessibilityLabel="Has EV chargers"
      hitSlop={6}
      style={styles.row}
      testID={testID}
    >
      <Ionicons
        name={value ? 'checkbox' : 'square-outline'}
        size={24}
        color={value ? theme.colors.primary : theme.colors.text.secondary}
      />
      <View style={{ flex: 1 }}>
        <View style={styles.labelRow}>
          <Ionicons name={EV_ICON} size={16} color={EV_COLOR} />
          <Text style={styles.label}>Has EV chargers</Text>
        </View>
        <Text style={styles.hint}>Drivers can filter for parking with EV charging.</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { ...theme.typography.body, fontWeight: '600', color: theme.colors.text.primary },
  hint: { ...theme.typography.caption, color: theme.colors.text.secondary },
});
