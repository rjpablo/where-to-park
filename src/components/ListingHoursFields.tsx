import React from 'react';
import { StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { theme } from '../lib/theme';
import { DateTimeField } from './DateTimeField';

export function ListingHoursFields({
  allDay,
  opens,
  closes,
  onAllDay,
  onOpens,
  onCloses,
  opensBox,
  closesBox,
  opensStyle,
  closesStyle,
  testID,
}: {
  allDay: boolean;
  opens: string;
  closes: string;
  onAllDay: (value: boolean) => void;
  onOpens: (value: string) => void;
  onCloses: (value: string) => void;
  opensBox?: (node: View | null) => void;
  closesBox?: (node: View | null) => void;
  opensStyle?: StyleProp<ViewStyle>;
  closesStyle?: StyleProp<ViewStyle>;
  testID: string;
}) {
  return (
    <View>
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchLabel}>Open all day</Text>
          <Text style={styles.hint}>
            Off by default. Turn this on to skip the opening and closing times.
          </Text>
        </View>
        <Switch
          value={allDay}
          onValueChange={onAllDay}
          accessibilityLabel="Open all day"
          testID={`${testID}-all-day`}
        />
      </View>
      {allDay ? null : (
        <>
          <Text style={styles.label}>Opens</Text>
          <View ref={opensBox} collapsable={false} style={opensStyle}>
            <DateTimeField
              mode="time"
              value={opens}
              onChange={onOpens}
              testID={`${testID}-opens`}
            />
          </View>
          <Text style={styles.label}>Closes</Text>
          <View ref={closesBox} collapsable={false} style={closesStyle}>
            <DateTimeField
              mode="time"
              value={closes}
              onChange={onCloses}
              testID={`${testID}-closes`}
            />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginTop: theme.spacing.md,
  },
  switchLabel: { ...theme.typography.body, fontWeight: '600', color: theme.colors.text.primary },
  hint: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
  label: {
    ...theme.typography.body,
    fontWeight: '600',
    marginBottom: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
});
