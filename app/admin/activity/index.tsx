import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityActorName } from '../../../src/components/ActivityActorName';
import { Button } from '../../../src/components/Button';
import { DateTimeField } from '../../../src/components/DateTimeField';
import { FilterDropdown } from '../../../src/components/FilterDropdown';
import { useBottomInset } from '../../../src/hooks/useBottomInset';
import { ACTIVITY_TYPES, activityDetail, activityLabel } from '../../../src/lib/activity';
import { parseDisabledActivityTypes } from '../../../src/lib/activityLogging';
import {
  loadPinnedActivityTypes,
  savePinnedActivityTypes,
} from '../../../src/lib/activityTypePinStorage';
import {
  DEFAULT_OVERVIEW_PINNED_TYPES,
  overviewPinnedCards,
  togglePinnedActivityType,
} from '../../../src/lib/activityTypePins';
import {
  activityFeedCountLabel,
  recentLogActivityTypes,
  ACTOR_KIND_OPTIONS,
  ACTIVITY_RANGE_PRESETS,
  DEFAULT_ACTIVITY_RANGE,
  formatPct,
  LISTING_SORT_OPTIONS,
  parseActivityFeed,
  parseActivityOverview,
  parseListingSummary,
  PLATFORM_FILTER_OPTIONS,
  sourceLabel,
  type ActivityActorKind,
  type ActivityFeedItem,
  type ActivityOverview,
  type ActivityPlatformFilter,
  type ActivitySort,
  type ListingSummaryRow,
} from '../../../src/lib/adminActivity';
import {
  formatManilaWhen,
  manilaToday,
  presetRange,
  rangeFromDates,
  type RangePreset,
} from '../../../src/lib/collections';
import { supabase } from '../../../src/lib/supabase';
import { theme } from '../../../src/lib/theme';
import { useAuthStore } from '../../../src/stores/authStore';

type TabKey = 'overview' | 'listings' | 'feed';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'listings', label: 'Listings' },
  { key: 'feed', label: 'Recent Log' },
];

const PAGE_SIZE = 50;

export default function AdminActivityScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const [tab, setTab] = React.useState<TabKey>('overview');
  const [preset, setPreset] = React.useState<RangePreset | 'custom'>(DEFAULT_ACTIVITY_RANGE);
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [platform, setPlatform] = React.useState<ActivityPlatformFilter | null>(null);
  const [excludeInternal, setExcludeInternal] = React.useState(true);

  // Overview state
  const [overview, setOverview] = React.useState<ActivityOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = React.useState(false);
  const [overviewError, setOverviewError] = React.useState<string | null>(null);
  const [pinnedTypes, setPinnedTypes] = React.useState<string[]>(() => [
    ...DEFAULT_OVERVIEW_PINNED_TYPES,
  ]);
  const pinnedSet = React.useMemo(() => new Set(pinnedTypes), [pinnedTypes]);
  const pinnedCards = React.useMemo(
    () => overviewPinnedCards(pinnedTypes, overview?.byType ?? []),
    [overview?.byType, pinnedTypes]
  );

  // Listings state
  const [listingSearch, setListingSearch] = React.useState('');
  const [listingSort, setListingSort] = React.useState<ActivitySort>('views');
  const [listings, setListings] = React.useState<ListingSummaryRow[]>([]);
  const [listingsTotal, setListingsTotal] = React.useState(0);
  const [listingsLoading, setListingsLoading] = React.useState(false);
  const [listingsError, setListingsError] = React.useState<string | null>(null);

  // Recent Log state
  const [feedTypes, setFeedTypes] = React.useState<string[]>(() => [...ACTIVITY_TYPES]);
  const [disabledLogging, setDisabledLogging] = React.useState<string[]>([]);
  const logTypes = React.useMemo(
    () => recentLogActivityTypes(feedTypes, disabledLogging, ACTIVITY_TYPES),
    [feedTypes, disabledLogging]
  );
  const [feedActor, setFeedActor] = React.useState<ActivityActorKind | null>(null);
  const [feedItems, setFeedItems] = React.useState<ActivityFeedItem[]>([]);
  const [feedHasMore, setFeedHasMore] = React.useState(false);
  const [feedLoading, setFeedLoading] = React.useState(false);
  const [feedMoreLoading, setFeedMoreLoading] = React.useState(false);
  const [feedError, setFeedError] = React.useState<string | null>(null);

  const loadLogging = React.useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_activity_logging');
    if (error || data?.error) return;
    setDisabledLogging(parseDisabledActivityTypes(data, ACTIVITY_TYPES));
  }, []);

  React.useEffect(() => {
    void loadPinnedActivityTypes(ACTIVITY_TYPES).then(setPinnedTypes);
  }, []);

  const togglePinnedType = (type: string) => {
    setPinnedTypes((current) => {
      const next = togglePinnedActivityType(current, type, ACTIVITY_TYPES);
      savePinnedActivityTypes(next);
      return next;
    });
  };

  useFocusEffect(
    React.useCallback(() => {
      if (user?.is_admin) void loadLogging();
    }, [loadLogging, user?.is_admin])
  );

  const range = React.useMemo(
    () =>
      preset === 'custom' ? rangeFromDates(startDate, endDate) : presetRange(preset, new Date()),
    [preset, startDate, endDate]
  );

  const choosePreset = (next: RangePreset | 'custom' | null) => {
    const val = next ?? DEFAULT_ACTIVITY_RANGE;
    setPreset(val);
    if (val === 'custom') {
      const today = manilaToday(new Date());
      setStartDate((v) => v || today);
      setEndDate((v) => v || today);
    }
  };

  // Load Overview tab
  React.useEffect(() => {
    if (!user?.is_admin || tab !== 'overview') return;
    if ('error' in range) {
      setOverviewError(range.error);
      setOverview(null);
      setOverviewLoading(false);
      return;
    }
    let cancelled = false;
    setOverviewLoading(true);
    setOverviewError(null);
    void (async () => {
      const { data, error } = await supabase.rpc('admin_activity_overview', {
        p_start: range.from,
        p_end: range.to,
        p_platform: platform,
        p_exclude_internal: excludeInternal,
      });
      if (cancelled) return;
      if (error || data?.error) {
        setOverviewError(error?.message || String(data?.error));
        setOverview(null);
      } else {
        setOverview(parseActivityOverview(data));
      }
      setOverviewLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.is_admin, tab, range, platform, excludeInternal]);

  // Load Listings tab
  React.useEffect(() => {
    if (!user?.is_admin || tab !== 'listings') return;
    if ('error' in range) {
      setListingsError(range.error);
      setListings([]);
      setListingsTotal(0);
      setListingsLoading(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setListingsLoading(true);
      setListingsError(null);
      void (async () => {
        const { data, error } = await supabase.rpc('admin_listing_activity_summary', {
          p_start: range.from,
          p_end: range.to,
          p_platform: platform,
          p_exclude_internal: excludeInternal,
          p_sort: listingSort,
          p_search: listingSearch.trim() || null,
          p_limit: PAGE_SIZE,
          p_offset: 0,
        });
        if (cancelled) return;
        if (error || data?.error) {
          setListingsError(error?.message || String(data?.error));
          setListings([]);
          setListingsTotal(0);
        } else {
          const parsed = parseListingSummary(data);
          setListings(parsed?.items ?? []);
          setListingsTotal(parsed?.totalCount ?? 0);
        }
        setListingsLoading(false);
      })();
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [user?.is_admin, tab, range, platform, excludeInternal, listingSort, listingSearch]);

  // Load Recent Log tab
  React.useEffect(() => {
    if (!user?.is_admin || tab !== 'feed') return;
    if ('error' in range) {
      setFeedError(range.error);
      setFeedItems([]);
      setFeedHasMore(false);
      setFeedLoading(false);
      return;
    }
    let cancelled = false;
    setFeedLoading(true);
    setFeedError(null);
    void (async () => {
      const { data, error } = await supabase.rpc('admin_activity_feed', {
        p_start: range.from,
        p_end: range.to,
        p_activity_types: logTypes.filter,
        p_location_id: null,
        p_actor_kind: feedActor,
        p_platform: platform,
        p_exclude_internal: excludeInternal,
        p_limit: PAGE_SIZE,
        p_offset: 0,
      });
      if (cancelled) return;
      if (error || data?.error) {
        setFeedError(error?.message || String(data?.error));
        setFeedItems([]);
        setFeedHasMore(false);
      } else {
        const parsed = parseActivityFeed(data);
        setFeedItems(parsed?.items ?? []);
        setFeedHasMore(parsed?.hasMore ?? false);
      }
      setFeedLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.is_admin, tab, range, platform, excludeInternal, logTypes.filter, feedActor]);

  const loadMoreFeed = async () => {
    if (!user?.is_admin || feedMoreLoading || !feedHasMore || 'error' in range) return;
    setFeedMoreLoading(true);
    const { data, error } = await supabase.rpc('admin_activity_feed', {
      p_start: range.from,
      p_end: range.to,
      p_activity_types: logTypes.filter,
      p_location_id: null,
      p_actor_kind: feedActor,
      p_platform: platform,
      p_exclude_internal: excludeInternal,
      p_limit: PAGE_SIZE,
      p_offset: feedItems.length,
    });
    if (!error && !data?.error) {
      const parsed = parseActivityFeed(data);
      if (parsed) {
        setFeedItems((prev) => [...prev, ...parsed.items]);
        setFeedHasMore(parsed.hasMore);
      }
    }
    setFeedMoreLoading(false);
  };

  if (user && !user.is_admin) {
    return (
      <View style={styles.denied} testID="activity-admin-denied">
        <Text style={styles.deniedText}>Admins only.</Text>
      </View>
    );
  }

  const openListingDetail = (locationId: string) => {
    const params = new URLSearchParams();
    params.set('preset', preset);
    if (preset === 'custom') {
      params.set('start', startDate);
      params.set('end', endDate);
    }
    if (platform) params.set('platform', platform);
    params.set('excludeInternal', excludeInternal ? '1' : '0');
    router.push(`/admin/activity/${encodeURIComponent(locationId)}?${params.toString()}` as never);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, bottomInset]}
      testID="admin-activity-ready"
    >
      {/* Shared filters */}
      <View style={styles.filtersBox}>
        <View style={styles.filterRow}>
          <FilterDropdown
            label="Date range"
            showLabel={false}
            value={preset}
            options={ACTIVITY_RANGE_PRESETS}
            onChange={choosePreset}
            highlightActive={false}
            style={styles.dropdown}
            testID="activity-range"
          />
          <FilterDropdown
            label="Platform"
            showLabel={false}
            value={platform}
            options={PLATFORM_FILTER_OPTIONS}
            onChange={setPlatform}
            highlightActive={false}
            style={styles.dropdown}
            testID="activity-platform"
          />
        </View>

        {preset === 'custom' ? (
          <View style={styles.customDates}>
            <Text style={styles.label}>Start (Manila date)</Text>
            <DateTimeField
              mode="date"
              value={startDate}
              onChange={setStartDate}
              placeholder="YYYY-MM-DD"
              style={styles.dateField}
              testID="activity-start"
            />
            <Text style={styles.label}>End (Manila date)</Text>
            <DateTimeField
              mode="date"
              value={endDate}
              onChange={setEndDate}
              placeholder="YYYY-MM-DD"
              style={styles.dateField}
              testID="activity-end"
            />
          </View>
        ) : null}

        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>Exclude admins & listing staff</Text>
          <Switch
            value={excludeInternal}
            onValueChange={setExcludeInternal}
            testID="activity-exclude-internal"
          />
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabs} accessibilityRole="tablist" testID="activity-tabs">
        {TABS.map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            onPress={() => setTab(t.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t.key }}
            testID={`activity-tab-${t.key}`}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Overview tab */}
      {tab === 'overview' ? (
        <View testID="activity-panel-overview">
          {overviewLoading ? <Text style={styles.muted}>Loading…</Text> : null}
          {overviewError ? <Text style={styles.error}>{overviewError}</Text> : null}
          {!overviewLoading && overview ? (
            <>
              <View style={styles.grid}>
                <StatCard
                  label="Active users / devices"
                  value={overview.summary.activeActors}
                  sub={`${overview.summary.activeUsers} signed-in · ${overview.summary.activeGuests} guests`}
                />
                {pinnedCards.map((row) => {
                  const label = activityLabel(row.activityType);
                  return (
                    <View key={row.activityType} style={styles.statCard}>
                      <View style={styles.statCardHeader}>
                        <Text style={styles.statValue}>{row.total}</Text>
                        <Pressable
                          onPress={() => togglePinnedType(row.activityType)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={`Unpin ${label}`}
                          testID={`activity-overview-card-unpin-${row.activityType}`}
                        >
                          <Ionicons name="pin" size={18} color={theme.colors.primary} />
                        </Pressable>
                      </View>
                      <Text style={styles.statLabel}>{label}</Text>
                      <Text style={styles.statSub}>{row.uniqueActors} unique</Text>
                    </View>
                  );
                })}
              </View>

              <Text style={styles.sectionTitle}>By activity type</Text>
              {overview.byType.length === 0 ? (
                <Text style={styles.muted}>No activity in this period.</Text>
              ) : (
                <View style={styles.card}>
                  {overview.byType.map((row, idx) => {
                    const pinned = pinnedSet.has(row.activityType);
                    const label = activityLabel(row.activityType);
                    return (
                      <View
                        key={row.activityType}
                        style={[styles.listRow, idx > 0 && styles.rowBorder]}
                      >
                        <View style={styles.rowMain}>
                          <Text style={styles.rowTitle}>{label}</Text>
                          <Text style={styles.rowSub}>{row.activityType}</Text>
                        </View>
                        <View style={styles.rowRight}>
                          <Text style={styles.rowValue}>{row.total}</Text>
                          <Text style={styles.rowSub}>{row.uniqueActors} unique</Text>
                        </View>
                        <Pressable
                          onPress={() => togglePinnedType(row.activityType)}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={pinned ? `Unpin ${label}` : `Pin ${label}`}
                          accessibilityState={{ selected: pinned }}
                          testID={`activity-overview-pin-${row.activityType}`}
                        >
                          <Ionicons
                            name="pin"
                            size={18}
                            color={pinned ? theme.colors.primary : theme.colors.text.tertiary}
                          />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}

              <Text style={styles.sectionTitle}>Daily trend (Manila)</Text>
              {overview.daily.length === 0 ? (
                <Text style={styles.muted}>No daily data yet.</Text>
              ) : (
                <View style={styles.card}>
                  {overview.daily.map((d, idx) => (
                    <View key={d.day} style={[styles.listRow, idx > 0 && styles.rowBorder]}>
                      <Text style={styles.rowTitle}>{d.day}</Text>
                      <Text style={styles.rowSub}>
                        {d.searches} searches · {d.listingViews} views · {d.listingNavigates} nav ·{' '}
                        {d.signUps} sign-ups
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </>
          ) : null}
        </View>
      ) : null}

      {/* Listings tab */}
      {tab === 'listings' ? (
        <View testID="activity-panel-listings">
          <View style={styles.subFilters}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search listing name…"
              placeholderTextColor={theme.colors.text.tertiary}
              value={listingSearch}
              onChangeText={setListingSearch}
              testID="activity-listings-search"
            />
            <FilterDropdown
              label="Sort"
              showLabel={false}
              value={listingSort}
              options={LISTING_SORT_OPTIONS}
              onChange={(v) => setListingSort(v ?? 'views')}
              highlightActive={false}
              style={styles.dropdown}
              testID="activity-listings-sort"
            />
          </View>

          {listingsLoading ? <Text style={styles.muted}>Loading…</Text> : null}
          {listingsError ? <Text style={styles.error}>{listingsError}</Text> : null}
          {!listingsLoading && !listingsError ? (
            <>
              <Text style={styles.countNote}>
                {listingsTotal} {listingsTotal === 1 ? 'listing' : 'listings'} with activity
              </Text>
              {listings.length === 0 ? (
                <Text style={styles.muted}>No listing activity in this period.</Text>
              ) : (
                listings.map((item) => (
                  <TouchableOpacity
                    key={item.locationId}
                    style={styles.listingCard}
                    onPress={() => openListingDetail(item.locationId)}
                    testID={`activity-listing-${item.locationId}`}
                  >
                    <Text style={styles.listingTitle}>{item.locationName}</Text>
                    <Text style={styles.listingMetrics}>
                      Views: {item.views} ({item.uniqueViewers} unique) · Nav: {item.navigates} (
                      {formatPct(item.navRatePct)})
                    </Text>
                    <Text style={styles.rowSub}>
                      Shortcuts: {item.shortcutsAdded} · Reservations: {item.reservations} ·
                      Reviews: {item.reviews} · Chats: {item.chats}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </>
          ) : null}
        </View>
      ) : null}

      {/* Recent Log tab */}
      {tab === 'feed' ? (
        <View testID="activity-panel-feed">
          <View style={[styles.filterRow, styles.feedFilters]}>
            <FilterDropdown
              label="Activity"
              showLabel={false}
              multiple
              values={logTypes.selection}
              options={logTypes.options.map((type) => ({ value: type, label: activityLabel(type) }))}
              onChangeMany={setFeedTypes}
              allLabel="All activities"
              emptyLabel="No activities"
              highlightActive={false}
              style={styles.dropdown}
              testID="activity-feed-type"
            />
            <FilterDropdown
              label="User"
              showLabel={false}
              value={feedActor}
              options={ACTOR_KIND_OPTIONS}
              onChange={setFeedActor}
              highlightActive={false}
              style={styles.dropdown}
              testID="activity-feed-actor"
            />
          </View>

          {feedLoading ? <Text style={styles.muted}>Loading…</Text> : null}
          {feedError ? <Text style={styles.error}>{feedError}</Text> : null}
          {!feedLoading && !feedError ? (
            <>
              <Text style={styles.countNote} testID="activity-feed-count">
                {activityFeedCountLabel(feedItems.length)}
              </Text>
              {feedItems.length === 0 ? (
                <Text style={styles.muted}>No matching events.</Text>
              ) : (
              <>
                <View style={styles.card}>
                  {feedItems.map((item, idx) => (
                    <View key={item.id} style={[styles.feedRow, idx > 0 && styles.rowBorder]}>
                      <View style={styles.feedHeader}>
                        <Text style={styles.rowTitle}>{activityLabel(item.activityType)}</Text>
                        <Text style={styles.rowSub}>{formatManilaWhen(item.createdAt)}</Text>
                      </View>
                      <View style={styles.actorRow}>
                        <ActivityActorName item={item} linkUsers />
                        <Text style={styles.rowSub}>
                          {' · '}
                          {item.platform}
                          {item.source ? ` · ${sourceLabel(item.source)}` : ''}
                        </Text>
                      </View>
                      {item.locationName ? (
                        <Text style={styles.feedListing}>{item.locationName}</Text>
                      ) : null}
                      {activityDetail(item.metadata) ? (
                        <Text style={styles.rowSub}>{activityDetail(item.metadata)}</Text>
                      ) : null}
                    </View>
                  ))}
                </View>
                {feedHasMore ? (
                  <Button
                    title={feedMoreLoading ? 'Loading…' : 'Load more'}
                    variant="outline"
                    onPress={loadMoreFeed}
                    disabled={feedMoreLoading}
                    style={styles.loadMore}
                    testID="activity-feed-more"
                  />
                ) : null}
              </>
            )}
            </>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

function StatCard({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      {sub ? <Text style={styles.statSub}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: theme.spacing.md, gap: theme.spacing.md },
  denied: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: theme.spacing.lg },
  deniedText: { ...theme.typography.body, color: theme.colors.text.secondary },
  filtersBox: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  feedFilters: { marginBottom: theme.spacing.md },
  dropdown: { backgroundColor: theme.colors.background },
  customDates: { gap: theme.spacing.xs },
  label: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, marginTop: 4 },
  dateField: { marginBottom: 4 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  toggleLabel: { ...theme.typography.bodySmall, color: theme.colors.text.primary, flex: 1 },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  tab: {
    flex: 1,
    paddingVertical: theme.spacing.sm,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: theme.colors.primary },
  tabText: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, fontWeight: '600' },
  tabTextActive: { color: theme.colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  statCard: {
    minWidth: '47%',
    flexGrow: 1,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  statCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  statValue: { ...theme.typography.h2, color: theme.colors.text.primary },
  statLabel: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, marginTop: 2 },
  statSub: { ...theme.typography.caption, color: theme.colors.text.tertiary, marginTop: 2 },
  sectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.text.primary,
    marginTop: theme.spacing.md,
    marginBottom: theme.spacing.xs,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: theme.colors.border },
  rowMain: { flex: 1 },
  rowRight: { alignItems: 'flex-end' },
  rowTitle: { ...theme.typography.body, color: theme.colors.text.primary, fontWeight: '600' },
  rowValue: { ...theme.typography.body, color: theme.colors.text.primary, fontWeight: '700' },
  rowSub: { ...theme.typography.caption, color: theme.colors.text.secondary },
  subFilters: { gap: theme.spacing.sm, marginBottom: theme.spacing.sm },
  searchInput: {
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    color: theme.colors.text.primary,
  },
  countNote: {
    ...theme.typography.caption,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.xs,
  },
  listingCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.sm,
    gap: 4,
  },
  listingTitle: { ...theme.typography.body, color: theme.colors.text.primary, fontWeight: '700' },
  listingMetrics: { ...theme.typography.bodySmall, color: theme.colors.text.primary },
  feedRow: { padding: theme.spacing.md, gap: 2 },
  actorRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  feedHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.sm },
  feedListing: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    marginTop: 2,
  },
  loadMore: { marginTop: theme.spacing.sm },
  muted: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, paddingVertical: 8 },
  error: { ...theme.typography.bodySmall, color: theme.colors.danger, paddingVertical: 8 },
});
