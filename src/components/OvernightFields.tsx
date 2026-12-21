import React from 'react';
import {
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { DateTimeField } from './DateTimeField';
import type { ListingIssue } from '../lib/listingForm';
import { formatListingClock } from '../lib/listingHours';
import { overnightIssue } from '../lib/overnight';
import { theme } from '../lib/theme';
import { formatPeso } from '../utils/formatters';

/** Allow overnight on List Your Space and Edit listing. Save collapses the hours and price. */
export function OvernightFields({
  enabled,
  editing,
  start,
  end,
  price,
  onEnabled,
  onStart,
  onEnd,
  onPrice,
  onSave,
  onEdit,
  onInvalid,
  startBox,
  endBox,
  priceBox,
  priceInput,
  startStyle,
  endStyle,
  priceStyle,
  testID,
}: {
  enabled: boolean;
  editing: boolean;
  start: string;
  end: string;
  price: string;
  onEnabled: (value: boolean) => void;
  onStart: (value: string) => void;
  onEnd: (value: string) => void;
  onPrice: (value: string) => void;
  onSave: () => void;
  onEdit: () => void;
  onInvalid: (issue: ListingIssue) => void;
  startBox?: (node: View | null) => void;
  endBox?: (node: View | null) => void;
  priceBox?: (node: View | null) => void;
  priceInput?: (node: TextInput | null) => void;
  startStyle?: StyleProp<ViewStyle>;
  endStyle?: StyleProp<ViewStyle>;
  priceStyle?: StyleProp<TextStyle>;
  testID: string;
}) {
  const save = () => {
    const issue = overnightIssue(true, start, end, price);
    if (issue) {
      onInvalid(issue);
      return;
    }
    onSave();
  };

  return (
    <View style={styles.block}>
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchLabel}>Allow overnight</Text>
          <Text style={styles.switchHint}>
            Hours inside this window are not charged per hour. One overnight fee is added for each
            night the stay covers.
          </Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={onEnabled}
          accessibilityLabel="Allow overnight"
          testID={`${testID}-toggle`}
        />
      </View>
      {enabled && editing ? (
        <View style={styles.nested}>
          <Text style={styles.label}>Start</Text>
          <View ref={startBox} collapsable={false} style={startStyle}>
            <DateTimeField
              mode="time"
              hour12
              value={start}
              onChange={onStart}
              testID={`${testID}-start`}
            />
          </View>
          <Text style={styles.label}>End</Text>
          <View ref={endBox} collapsable={false} style={endStyle}>
            <DateTimeField
              mode="time"
              hour12
              value={end}
              onChange={onEnd}
              testID={`${testID}-end`}
            />
          </View>
          <Text style={styles.label}>Price</Text>
          <View ref={priceBox} collapsable={false}>
            <TextInput
              ref={priceInput}
              style={[styles.input, priceStyle]}
              value={price}
              onChangeText={onPrice}
              placeholder="200"
              keyboardType="decimal-pad"
              testID={`${testID}-price`}
            />
          </View>
          <Button
            title="Save"
            size="small"
            onPress={save}
            style={styles.save}
            testID={`${testID}-save`}
          />
        </View>
      ) : null}
      {enabled && !editing ? (
        <View style={styles.saved} testID={`${testID}-saved`}>
          <View style={{ flex: 1 }}>
            <Text style={styles.valueLine}>
              <Text style={styles.valueLabel}>Start </Text>
              {formatListingClock(start)}
            </Text>
            <Text style={styles.valueLine}>
              <Text style={styles.valueLabel}>End </Text>
              {formatListingClock(end)}
            </Text>
            <Text style={styles.valueLine}>
              <Text style={styles.valueLabel}>Price </Text>
              {formatPeso(Number(price))}
            </Text>
          </View>
          <Pressable
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel="Edit overnight"
            hitSlop={8}
            testID={`${testID}-edit`}
          >
            <Ionicons name="pencil" size={22} color={theme.colors.primary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { marginBottom: theme.spacing.lg },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginTop: theme.spacing.md,
  },
  switchLabel: { ...theme.typography.body, fontWeight: '600', color: theme.colors.text.primary },
  switchHint: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
  nested: { marginLeft: theme.spacing.md },
  label: {
    ...theme.typography.bodySmall,
    fontWeight: '600',
    marginTop: theme.spacing.md,
    color: theme.colors.text.primary,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    marginTop: theme.spacing.xs,
    ...theme.typography.body,
  },
  save: { alignSelf: 'flex-start', marginTop: theme.spacing.md },
  saved: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: theme.spacing.sm,
    marginLeft: theme.spacing.md,
    marginTop: theme.spacing.md,
  },
  valueLine: { ...theme.typography.body, color: theme.colors.text.primary },
  valueLabel: { fontWeight: '600' },
});
