import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { VEHICLE_TYPES, VEHICLE_TYPE_LABELS, type VehicleType } from '../lib/searchFilters';
import { theme } from '../lib/theme';

export function VehicleTypeChips({
  value,
  onChange,
  testID,
  hint = 'Choose at least one. The default area allows these types.',
}: {
  value: VehicleType[];
  onChange: (next: VehicleType[]) => void;
  testID: string;
  hint?: string;
}) {
  const toggle = (type: VehicleType) => {
    onChange(value.includes(type) ? value.filter((item) => item !== type) : [...value, type]);
  };

  return (
    <View>
      <Text style={styles.hint} testID={`${testID}-hint`}>
        {hint}
      </Text>
      <View style={styles.chips}>
        {VEHICLE_TYPES.map((type) => {
          const on = value.includes(type);
          return (
            <Pressable
              key={type}
              onPress={() => toggle(type)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              testID={`${testID}-${type}`}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>
                {VEHICLE_TYPE_LABELS[type]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  chip: {
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.full,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  chipOn: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { ...theme.typography.bodySmall, color: theme.colors.text.primary },
  chipTextOn: { color: '#fff', fontWeight: '600' },
});
