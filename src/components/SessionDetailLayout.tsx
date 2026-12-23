import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Avatar } from './Avatar';
import { vehicleTypeIcon } from '../lib/savedVehicles';
import { sessionReservedByTitle, type SessionStatusTone } from '../lib/sessionDetail';
import { isNegativeBalance } from '../lib/walkIn';
import { theme } from '../lib/theme';
import { formatPeso } from '../utils/formatters';

const STATUS_COLOR: Record<SessionStatusTone, string> = {
  waiting: '#92400e',
  approved: theme.colors.primary,
  submitted: theme.colors.primaryDark,
  ready: '#166534',
  active: theme.colors.success,
  overdue: theme.colors.danger,
  ended: theme.colors.text.secondary,
  cancelled: theme.colors.danger,
};

export function AmountDueBlock({
  amount,
  running = false,
  note,
  noteTestID = 'session-parking-fee-note',
  testID = 'session-amount-due',
}: {
  amount: unknown;
  running?: boolean;
  note?: string | null;
  noteTestID?: string;
  testID?: string;
}) {
  return (
    <View style={styles.amountDue} testID={testID}>
      <Text style={styles.amountDueLabel}>Amount due</Text>
      <Text
        style={[styles.amountDueValue, isNegativeBalance(amount) && styles.negative]}
        testID="session-balance"
      >
        {formatPeso(amount as number | string | null)}
      </Text>
      {running ? (
        <Text style={styles.runningLabel} testID="session-running">
          (running)
        </Text>
      ) : null}
      {note ? (
        <Text style={styles.amountDueNote} testID={noteTestID}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

export function ParkingStayLine({
  label,
  amountText,
  canToggle = false,
  open = false,
  onToggle,
  testID,
  toggleTestID,
}: {
  label: string;
  amountText?: string;
  canToggle?: boolean;
  open?: boolean;
  onToggle?: () => void;
  testID?: string;
  toggleTestID?: string;
}) {
  const line = (
    <Text style={styles.row} testID={testID}>
      {amountText ? `${label}: ${amountText}` : label}
      {canToggle ? (open ? ' ▾' : ' ▸') : ''}
    </Text>
  );
  if (!canToggle || !onToggle) return line;
  return (
    <TouchableOpacity
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      testID={toggleTestID}
    >
      {line}
    </TouchableOpacity>
  );
}

export function ParkingCalcDetails({
  summary,
  lines,
  untilText,
  testID,
  lineTestID,
  untilTestID,
}: {
  summary?: string | null;
  lines: { label: string; amount: number }[];
  untilText?: string | null;
  testID?: string;
  lineTestID?: string;
  untilTestID?: string;
}) {
  return (
    <View testID={testID}>
      {summary ? <Text style={styles.calcLine}>{summary}</Text> : null}
      {lines.map((line, i) => (
        <Text
          key={`${line.label}-${i}`}
          style={styles.calcLine}
          testID={lineTestID ? `${lineTestID}-${i}` : undefined}
        >
          {line.label} · {formatPeso(line.amount)}
        </Text>
      ))}
      {untilText ? (
        <Text style={styles.calcLine} testID={untilTestID}>
          {untilText}
        </Text>
      ) : null}
    </View>
  );
}

export function DetailSection({
  title,
  children,
  testID,
}: {
  title: string;
  children: React.ReactNode;
  testID?: string;
}) {
  return (
    <View style={styles.section} testID={testID}>
      <Text style={styles.heading}>{title}</Text>
      {children}
    </View>
  );
}

export function InfoLine({
  label,
  value,
  testID,
}: {
  label: string;
  value?: string | null;
  testID?: string;
}) {
  if (!value) return null;
  return (
    <Text style={styles.row} testID={testID}>
      {label}: {value}
    </Text>
  );
}

export function StatusBlock({
  value,
  tone,
  instructions,
  testID,
}: {
  value: string;
  tone: SessionStatusTone;
  instructions?: { text: string; testID?: string }[];
  testID?: string;
}) {
  return (
    <View style={styles.statusBlock} testID={testID}>
      <Text style={styles.amountDueLabel}>Status</Text>
      <Text style={[styles.statusDisplayValue, { color: STATUS_COLOR[tone] }]}>{value}</Text>
      {(instructions || []).map((line) => (
        <Text key={line.text} style={styles.statusInstruction} testID={line.testID}>
          {line.text}
        </Text>
      ))}
    </View>
  );
}

export function ReservedBySection({
  userLabel,
  avatarUrl,
  vehicleType,
  vehicleLabel,
  plate,
  plateTestID = 'session-plate',
  testID = 'session-reserved-by',
}: {
  userLabel: string;
  avatarUrl?: string | null;
  vehicleType?: string | null;
  vehicleLabel: string;
  plate?: string | null;
  plateTestID?: string;
  testID?: string;
}) {
  return (
    <DetailSection title={sessionReservedByTitle()} testID={testID}>
      <View style={styles.userRow} testID="session-reserved-by-user">
        <Avatar url={avatarUrl} size={28} name={userLabel} testID="session-user-avatar" />
        <Text style={styles.userName}>{userLabel}</Text>
      </View>
      <View style={styles.vehicleRow} testID="session-vehicle-type">
        <Text style={styles.row}>Vehicle type: </Text>
        <MaterialCommunityIcons
          name={vehicleTypeIcon(String(vehicleType ?? ''))}
          size={20}
          color={theme.colors.text.primary}
        />
        <Text style={styles.row}>{vehicleLabel}</Text>
      </View>
      <InfoLine label="Plate" value={plate} testID={plateTestID} />
    </DetailSection>
  );
}

const styles = StyleSheet.create({
  amountDue: {
    alignItems: 'center',
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing.md,
  },
  amountDueLabel: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    textAlign: 'center',
  },
  amountDueValue: {
    ...theme.typography.h1,
    fontSize: 64,
    lineHeight: 80,
    color: theme.colors.primary,
    textAlign: 'center',
    marginTop: theme.spacing.xs,
  },
  runningLabel: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 2,
  },
  amountDueNote: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginTop: theme.spacing.sm,
  },
  statusBlock: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.lg,
  },
  statusDisplayValue: {
    ...theme.typography.h3,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: theme.spacing.xs,
  },
  statusInstruction: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginTop: theme.spacing.sm,
  },
  negative: { color: theme.colors.danger },
  section: {
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.md,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface,
  },
  heading: { ...theme.typography.h3, marginBottom: theme.spacing.sm },
  row: { ...theme.typography.body, marginTop: 4 },
  calcLine: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: 4,
  },
  userName: { ...theme.typography.body, flexShrink: 1 },
  vehicleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
});
