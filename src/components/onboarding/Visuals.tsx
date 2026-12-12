import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../lib/theme';
import type { OnboardingVisual } from '../../lib/onboarding';

/**
 * Mock illustrations drawn with the app's own colours (not screenshots). They are decoration:
 * hidden from screen readers, which get the screen's title and body instead.
 */

function Pin({ n, left, top }: { n: string; left: `${number}%`; top: `${number}%` }) {
  return (
    <View style={[styles.pin, { left, top }]}>
      <Text style={styles.pinText}>{n}</Text>
    </View>
  );
}

function MapMock() {
  return (
    <View style={styles.map}>
      <View style={[styles.road, { top: '35%', left: 0, right: 0, height: 10 }]} />
      <View style={[styles.road, { left: '55%', top: 0, bottom: 0, width: 10 }]} />
      <View style={[styles.road, { top: '70%', left: 0, width: '55%', height: 8 }]} />
      <Pin n="4" left="18%" top="12%" />
      <Pin n="12" left="68%" top="20%" />
      <Pin n="3" left="30%" top="52%" />
      <Pin n="7" left="72%" top="62%" />
      <View style={styles.you}>
        <View style={styles.youDot} />
      </View>
    </View>
  );
}

function Badge({ text, color, icon }: { text: string; color: string; icon?: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: color }]}>
      {icon ? <Ionicons name={icon as any} size={12} color="#fff" /> : null}
      <Text style={styles.badgeText}>{text}</Text>
    </View>
  );
}

function ResultCardMock() {
  return (
    <View style={styles.card}>
      <View style={styles.photo}>
        <Ionicons name="car-outline" size={40} color={theme.colors.text.tertiary} />
      </View>
      <Text style={styles.cardTitle}>Riverside Parking</Text>
      <Text style={styles.cardSub}>0.4 km · 5 min</Text>
      <View style={styles.row}>
        <Badge text="3 spots" color={theme.colors.available} />
        <Badge text="EV" color={theme.colors.primary} icon="flash" />
      </View>
      <Text style={styles.price}>₱50 / hour</Text>
    </View>
  );
}

function ListingDetailsMock() {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Riverside Parking</Text>
      <View style={styles.row}>
        <Ionicons name="star" size={14} color={theme.colors.warning} />
        <Text style={styles.cardSub}> 4.6 · ₱50 / hour</Text>
      </View>
      <View style={[styles.mockButton, { backgroundColor: theme.colors.primary }]}>
        <Text style={styles.mockButtonText}>Reserve a spot</Text>
      </View>
      <View style={[styles.mockButton, styles.mockButtonOutline]}>
        <Ionicons name="navigate" size={14} color={theme.colors.primary} />
        <Text style={[styles.mockButtonText, { color: theme.colors.primary }]}> Navigate</Text>
      </View>
    </View>
  );
}

function ListFormMock() {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>List Your Space</Text>
      <View style={styles.field}>
        <Text style={styles.fieldText}>Name of your parking</Text>
      </View>
      <View style={[styles.map, { width: '100%', height: 56, marginTop: 8 }]}>
        <Pin n="" left="45%" top="20%" />
      </View>
      <View style={styles.row}>
        <View style={[styles.field, { flex: 1 }]}>
          <Ionicons name="camera-outline" size={14} color={theme.colors.text.secondary} />
        </View>
        <View style={[styles.field, { flex: 2 }]}>
          <Text style={styles.fieldText}>Rules</Text>
        </View>
      </View>
    </View>
  );
}

function RatesMock() {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Rates</Text>
      <View style={styles.rateRow}>
        <Text style={styles.cardSub}>Hourly</Text>
        <Text style={styles.price}>₱50</Text>
      </View>
      <View style={styles.rateRow}>
        <Text style={styles.cardSub}>Monthly</Text>
        <Text style={styles.price}>₱3,000</Text>
      </View>
      <View style={styles.rateRow}>
        <Text style={styles.cardSub}>Open spots</Text>
        <Badge text="12 of 20" color={theme.colors.available} />
      </View>
    </View>
  );
}

function SessionMock() {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Session · ABC 1234</Text>
      <View style={styles.rateRow}>
        <Text style={styles.cardSub}>Balance</Text>
        <Text style={styles.price}>₱150</Text>
      </View>
      <View style={[styles.mockButton, { backgroundColor: theme.colors.available }]}>
        <Text style={styles.mockButtonText}>Check In</Text>
      </View>
    </View>
  );
}

export function OnboardingVisualView({ visual }: { visual: OnboardingVisual }) {
  const body =
    visual === 'map' ? (
      <MapMock />
    ) : visual === 'result_card' ? (
      <ResultCardMock />
    ) : visual === 'listing_details' ? (
      <ListingDetailsMock />
    ) : visual === 'list_form' ? (
      <ListFormMock />
    ) : visual === 'rates' ? (
      <RatesMock />
    ) : (
      <SessionMock />
    );
  return (
    <View
      style={styles.frame}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { alignItems: 'center', justifyContent: 'center', height: 210, width: '100%' },
  map: {
    width: 260,
    height: 190,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: '#e8f1e4',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  road: { position: 'absolute', backgroundColor: '#ffffff' },
  pin: {
    position: 'absolute',
    minWidth: 28,
    height: 28,
    paddingHorizontal: 6,
    borderRadius: 14,
    backgroundColor: theme.colors.available,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  you: {
    position: 'absolute',
    left: '45%',
    top: '42%',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(37,99,235,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  youDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: theme.colors.primary,
    borderWidth: 2,
    borderColor: '#fff',
  },
  card: {
    width: 260,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadows.md,
  },
  photo: {
    height: 56,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surfaceDark,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.text.primary },
  cardSub: { fontSize: 13, color: theme.colors.text.secondary, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  rateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  price: { fontSize: 15, fontWeight: '700', color: theme.colors.text.primary, marginTop: 4 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: theme.borderRadius.full,
  },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  mockButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 34,
    borderRadius: theme.borderRadius.md,
    marginTop: 10,
  },
  mockButtonOutline: { borderWidth: 1, borderColor: theme.colors.primary, backgroundColor: '#fff' },
  mockButtonText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  field: {
    height: 32,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    paddingHorizontal: 8,
    marginTop: 8,
  },
  fieldText: { fontSize: 12, color: theme.colors.text.tertiary },
});
