import React from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { FilterDropdown } from './FilterDropdown';
import { DURATION_UNITS, type DurationUnit } from '../lib/reservationPolicy';
import { theme } from '../lib/theme';

export function ReservationSettingsFields({
  allowReservations,
  onAllowReservations,
  freeParking,
  fee,
  onFee,
  unpaidAmount,
  onUnpaidAmount,
  unpaidUnit,
  onUnpaidUnit,
  validityAmount,
  onValidityAmount,
  validityUnit,
  onValidityUnit,
  endRequired,
  onEndRequired,
  skipApproval,
  onSkipApproval,
  note,
  onNote,
  feeTestID,
  switchTestID,
  noteTestID,
}: {
  allowReservations: boolean;
  onAllowReservations: (value: boolean) => void;
  freeParking: boolean;
  fee: string;
  onFee: (value: string) => void;
  unpaidAmount: string;
  onUnpaidAmount: (value: string) => void;
  unpaidUnit: DurationUnit;
  onUnpaidUnit: (value: DurationUnit) => void;
  validityAmount: string;
  onValidityAmount: (value: string) => void;
  validityUnit: DurationUnit;
  onValidityUnit: (value: DurationUnit) => void;
  endRequired: boolean;
  onEndRequired: (value: boolean) => void;
  skipApproval: boolean;
  onSkipApproval: (value: boolean) => void;
  note: string;
  onNote: (value: string) => void;
  feeTestID: string;
  switchTestID: string;
  noteTestID: string;
}) {
  return (
    <View>
      <View style={styles.switchRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.switchLabel}>Allow reservation requests</Text>
          <Text style={styles.switchHint}>
            {freeParking
              ? 'Free parking cannot take reservation requests.'
              : skipApproval
                ? 'Drivers can ask for a stay and pay the fee right away.'
                : 'Drivers can ask for a stay. You approve each request for payment.'}
          </Text>
        </View>
        <Switch
          value={allowReservations && !freeParking}
          onValueChange={(value) => {
            if (!freeParking) onAllowReservations(value);
          }}
          disabled={freeParking}
          accessibilityLabel="Allow reservation requests"
          testID={switchTestID}
        />
      </View>
      {allowReservations && !freeParking ? (
        <View>
          <Text style={styles.label}>Reservation fee</Text>
          <Text style={styles.switchHint}>
            {skipApproval
              ? 'Whole pesos. Paid online after the request is sent.'
              : 'Whole pesos. Paid online after you approve the request.'}
          </Text>
          <TextInput
            style={styles.input}
            value={fee}
            onChangeText={onFee}
            keyboardType="number-pad"
            placeholder="50"
            testID={feeTestID}
          />

          <Text style={styles.label}>Cancel unpaid reservation after</Text>
          <View style={styles.durationRow}>
            <TextInput
              style={[styles.input, styles.durationAmount]}
              value={unpaidAmount}
              onChangeText={onUnpaidAmount}
              keyboardType="number-pad"
              testID={`${feeTestID}-unpaid-amount`}
            />
            <FilterDropdown
              label="Unpaid window unit"
              value={unpaidUnit}
              options={DURATION_UNITS}
              onChange={(value) => {
                if (value) onUnpaidUnit(value);
              }}
              highlightActive={false}
              testID={`${feeTestID}-unpaid-unit`}
            />
          </View>

          <Text style={styles.label}>Reservation validity</Text>
          <View style={styles.durationRow}>
            <TextInput
              style={[styles.input, styles.durationAmount]}
              value={validityAmount}
              onChangeText={onValidityAmount}
              keyboardType="number-pad"
              testID={`${feeTestID}-validity-amount`}
            />
            <FilterDropdown
              label="Validity unit"
              value={validityUnit}
              options={DURATION_UNITS}
              onChange={(value) => {
                if (value) onValidityUnit(value);
              }}
              highlightActive={false}
              testID={`${feeTestID}-validity-unit`}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>Require end date and time</Text>
              <Text style={styles.switchHint}>Drivers must enter an end when they reserve.</Text>
            </View>
            <Switch
              value={endRequired}
              onValueChange={onEndRequired}
              accessibilityLabel="Require end date and time"
              testID={`${feeTestID}-end-required`}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>Skip approval for payment</Text>
              <Text style={styles.switchHint}>
                Drivers can pay as soon as they send a request. The payment window starts then.
              </Text>
            </View>
            <Switch
              value={skipApproval}
              onValueChange={onSkipApproval}
              accessibilityLabel="Skip approval for payment"
              testID={`${feeTestID}-skip-approval`}
            />
          </View>

          <Text style={styles.label}>Note for drivers</Text>
          <Text style={styles.switchHint}>
            Shown after a driver sends a request, and added to the chat. For example, how to pay the
            reservation fee.
          </Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={note}
            onChangeText={onNote}
            placeholder="Pay the reservation fee by GCash to…"
            multiline
            testID={noteTestID}
          />
        </View>
      ) : null}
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
  switchLabel: { ...theme.typography.body, color: theme.colors.text.primary, fontWeight: '600' },
  switchHint: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.xs,
  },
  label: {
    ...theme.typography.bodySmall,
    fontWeight: '600',
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    ...theme.typography.body,
    color: theme.colors.text.primary,
  },
  textArea: { minHeight: 80, textAlignVertical: 'top' },
  durationRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  durationAmount: { width: 88 },
});
