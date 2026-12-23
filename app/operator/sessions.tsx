import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { theme } from '../../src/lib/theme';
import { firstParam } from '../../src/lib/params';
import { AdBanner } from '../../src/components/AdBanner';
import { useBannerSlot } from '../../src/hooks/useBannerSlot';
import { SessionSummary, sessionCardStyles } from '../../src/components/SessionSummary';
import { fetchListingSessions } from '../../src/lib/activeSessions';
import { filterListingStays, listingHasRecordedReservations } from '../../src/lib/listingSessions';
import { FilterDropdown } from '../../src/components/FilterDropdown';
import { AREA_SELECT, sortAreas, type Area } from '../../src/lib/areas';
import { reservationsDisabledNote } from '../../src/lib/reservations';

export default function ListingSessionsScreen() {
  const { contentInset: bottomInset, onBannerShownChange } = useBannerSlot(0);
  const router = useRouter();
  const locationId = firstParam(
    useLocalSearchParams<{ locationId?: string | string[] }>().locationId
  );
  const [sessions, setSessions] = useState<any[]>([]);
  const [previews, setPreviews] = useState<Record<string, any>>({});
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [listTab, setListTab] = useState<'sessions' | 'reservations'>('sessions');
  const [sessionPlate, setSessionPlate] = useState('');
  const [reservationPlate, setReservationPlate] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [location, setLocation] = useState<any>(null);
  const [areas, setAreas] = useState<Area[]>([]);
  const [areaId, setAreaId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = async () => {
    if (!locationId) return;
    try {
      setSessionsError(null);
      const res = await fetchListingSessions(locationId);
      setSessions(res.sessions);
      setPreviews(res.previews);
    } catch (err: any) {
      setSessionsError(err?.message || 'Failed to load sessions');
    } finally {
      setSessionsLoaded(true);
    }
  };

  const loadLocationData = async () => {
    try {
      setLoading(true);
      setError(null);
      if (!locationId) {
        throw new Error('Pick a listing from My listings');
      }
      const [{ data: locations, error: locError }, { data: areaRows, error: areaError }] =
        await Promise.all([
          supabase
            .from('locations')
            .select('id, name, location_policies(reservations_enabled)')
            .eq('id', locationId)
            .single(),
          supabase.from('areas').select(AREA_SELECT).eq('location_id', locationId),
        ]);
      if (locError) throw locError;
      if (areaError) throw areaError;
      setAreas(sortAreas((areaRows || []) as unknown as Area[]));
      if (locations) setLocation(locations);
    } catch (err: any) {
      setError(err.message || 'Failed to load the listing');
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    loadLocationData();
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId]);

  const firstFocus = React.useRef(true);
  useFocusEffect(
    React.useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      loadLocationData();
      loadSessions();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [locationId])
  );

  if (loading && !location) {
    return (
      <View style={[styles.container, styles.centered]} testID="listing-sessions-loading">
        <Text style={styles.loadingText}>Loading...</Text>
      </View>
    );
  }

  if (error && !location) {
    return (
      <View style={[styles.container, styles.centered]} testID="listing-sessions-error">
        <Text style={styles.errorText}>Error: {error}</Text>
        <TouchableOpacity onPress={loadLocationData} style={styles.retryButton}>
          <Text style={styles.retryButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!location) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>No listing found</Text>
      </View>
    );
  }

  const showingReservations = listTab === 'reservations';
  const plateQuery = showingReservations ? reservationPlate : sessionPlate;
  const sessionRows = filterListingStays(sessions, {
    reservations: false,
    activeOnly,
    areaId,
  });
  const reservationRows = filterListingStays(sessions, {
    reservations: true,
    activeOnly,
    areaId,
  });
  const listRows = showingReservations ? reservationRows : sessionRows;
  const shownRows = filterListingStays(sessions, {
    reservations: showingReservations,
    activeOnly,
    plate: plateQuery,
    areaId,
  });
  const reservationsOffNote = reservationsDisabledNote(location.location_policies);
  const hasRecordedReservations = listingHasRecordedReservations(sessions);
  const showListControls = !showingReservations || hasRecordedReservations;
  const hideReservationEmpty =
    showingReservations && !!reservationsOffNote && !shownRows.length && !plateQuery;

  return (
    <View style={styles.container}>
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID="listing-sessions-ready"
    >
      <View style={styles.header}>
        <Text style={styles.subtitle}>{location.name}</Text>
      </View>

      {areas.length > 1 ? (
        <View style={styles.areaBar}>
          <Text style={styles.areaBarLabel}>Area</Text>
          <FilterDropdown<string>
            label="Area"
            showLabel={false}
            value={areaId ?? ''}
            options={[
              { value: '', label: 'All areas' },
              ...areas.map((x) => ({ value: x.id, label: x.name })),
            ]}
            onChange={(v) => setAreaId(v || null)}
            highlightActive={false}
            style={styles.areaDropdown}
            testID="listing-sessions-area"
          />
        </View>
      ) : null}

      <View style={styles.section} testID="listing-sessions-tab">
        <View style={styles.listTabs} testID="listing-sessions-list-tabs">
          <TouchableOpacity
            style={[styles.listTab, !showingReservations && styles.listTabOn]}
            onPress={() => setListTab('sessions')}
            accessibilityRole="tab"
            accessibilityState={{ selected: !showingReservations }}
            testID="listing-sessions-tab-sessions"
          >
            <Text
              style={[styles.listTabText, !showingReservations && styles.listTabTextOn]}
              testID="listing-sessions-count"
            >
              Sessions ({sessionRows.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.listTab, showingReservations && styles.listTabOn]}
            onPress={() => setListTab('reservations')}
            accessibilityRole="tab"
            accessibilityState={{ selected: showingReservations }}
            testID="listing-sessions-tab-reservations"
          >
            <Text
              style={[styles.listTabText, showingReservations && styles.listTabTextOn]}
              testID="listing-reservations-count"
            >
              Reservations ({reservationRows.length})
            </Text>
          </TouchableOpacity>
        </View>
        {showingReservations && reservationsOffNote ? (
          <Text style={styles.disabledNote} testID="listing-sessions-reservations-off">
            {reservationsOffNote}
          </Text>
        ) : null}
        {showListControls ? (
          <>
            <TouchableOpacity
              style={styles.checkRow}
              onPress={() => setActiveOnly((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: activeOnly }}
              testID="listing-sessions-active-only"
            >
              <Text style={styles.checkMark}>{activeOnly ? '☑' : '☐'}</Text>
              <Text style={styles.checkLabel}>Show active only</Text>
            </TouchableOpacity>
            <TextInput
              style={styles.filterInput}
              value={plateQuery}
              onChangeText={showingReservations ? setReservationPlate : setSessionPlate}
              placeholder="Filter by plate number"
              autoCapitalize="characters"
              autoCorrect={false}
              clearButtonMode="while-editing"
              testID={
                showingReservations ? 'listing-reservations-filter' : 'listing-sessions-filter'
              }
            />
          </>
        ) : null}
        {sessionsError ? <Text style={styles.errorText}>{sessionsError}</Text> : null}
        {!sessionsLoaded ? (
          <Text style={styles.activityText}>
            {showingReservations ? 'Loading reservations…' : 'Loading sessions…'}
          </Text>
        ) : shownRows.length ? (
          shownRows.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[
                sessionCardStyles.sessionCard,
                item.status === 'overdue' && sessionCardStyles.sessionCardOverdue,
              ]}
              onPress={() =>
                router.push({
                  pathname: '/staff/session',
                  params: {
                    id: item.id,
                    locationId: item.location_id,
                    from: 'listing-sessions',
                  },
                })
              }
              accessibilityRole="button"
              accessibilityLabel={`Open ${showingReservations ? 'reservation' : 'session'} ${
                item.plate || ''
              }`}
              testID={`${showingReservations ? 'listing-reservation' : 'listing-session'}-${
                item.plate
              }`}
            >
              <SessionSummary item={item} preview={previews[item.id] || null} />
            </TouchableOpacity>
          ))
        ) : hideReservationEmpty ? null : (
          <Text
            style={styles.activityText}
            testID={showingReservations ? 'listing-reservations-empty' : 'listing-sessions-empty'}
          >
            {listRows.length
              ? showingReservations
                ? 'No reservations match this plate'
                : 'No sessions match this plate'
              : showingReservations
                ? activeOnly
                  ? 'No active reservations'
                  : 'No reservations'
                : activeOnly
                  ? 'No active sessions'
                  : 'No sessions'}
          </Text>
        )}
      </View>
    </ScrollView>
    <AdBanner onShownChange={onBannerShownChange} testID="listing-sessions-ad" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.primary,
  },
  subtitle: {
    ...theme.typography.body,
    color: '#fff',
    opacity: 0.9,
    marginTop: theme.spacing.xs,
  },
  areaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
  },
  areaBarLabel: { ...theme.typography.body, fontWeight: '700' },
  areaDropdown: { flex: 1 },
  disabledNote: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginBottom: theme.spacing.md,
  },
  section: {
    padding: theme.spacing.lg,
  },
  listTabs: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    overflow: 'hidden',
    marginBottom: theme.spacing.md,
  },
  listTab: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    alignItems: 'center',
    backgroundColor: theme.colors.background,
  },
  listTabOn: { backgroundColor: theme.colors.primary },
  listTabText: {
    ...theme.typography.bodySmall,
    fontWeight: '700',
    color: theme.colors.text.primary,
  },
  listTabTextOn: { color: '#fff' },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  checkMark: { ...theme.typography.body, fontSize: 20, lineHeight: 24 },
  checkLabel: { ...theme.typography.body, fontWeight: '600' },
  filterInput: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    marginBottom: theme.spacing.md,
    backgroundColor: theme.colors.background,
    ...theme.typography.body,
  },
  activityText: {
    ...theme.typography.body,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.xl,
  },
  loadingText: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
  },
  errorText: {
    ...theme.typography.body,
    color: theme.colors.danger,
    textAlign: 'center',
    marginBottom: theme.spacing.md,
  },
  retryButton: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
  },
  retryButtonText: {
    ...theme.typography.button,
    color: '#fff',
  },
});
