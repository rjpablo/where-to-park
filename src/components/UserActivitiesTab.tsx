import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from './Button';
import { DateTimeField } from './DateTimeField';
import { FilterDropdown } from './FilterDropdown';
import { ACTIVITY_TYPES, activityDetail, activityLabel } from '../lib/activity';
import { parseDisabledActivityTypes } from '../lib/activityLogging';
import {
  ACTIVITY_RANGE_PRESETS,
  DEFAULT_ACTIVITY_RANGE,
  activityFeedCountLabel,
  recentLogActivityTypes,
  parseActivityFeed,
  PLATFORM_FILTER_OPTIONS,
  sourceLabel,
  type ActivityFeedItem,
  type ActivityPlatformFilter,
  type ActivityRangePreset,
} from '../lib/adminActivity';
import {
  formatManilaWhen,
  manilaToday,
  presetRange,
  rangeFromDates,
  type RangePreset,
} from '../lib/collections';
import { supabase } from '../lib/supabase';
import { theme } from '../lib/theme';

const PAGE_SIZE = 50;

/** Admin profile Activities tab: that actor's logged activities, newest first. */
export function UserActivitiesTab({ userId, deviceId }: { userId?: string; deviceId?: string }) {
  const [preset, setPreset] = React.useState<ActivityRangePreset>(DEFAULT_ACTIVITY_RANGE);
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');
  const [platform, setPlatform] = React.useState<ActivityPlatformFilter | null>(null);
  const [feedTypes, setFeedTypes] = React.useState<string[]>(() => [...ACTIVITY_TYPES]);
  const [disabledLogging, setDisabledLogging] = React.useState<string[]>([]);
  const [items, setItems] = React.useState<ActivityFeedItem[]>([]);
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [moreLoading, setMoreLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const logTypes = React.useMemo(
    () => recentLogActivityTypes(feedTypes, disabledLogging, ACTIVITY_TYPES),
    [feedTypes, disabledLogging]
  );

  const range = React.useMemo(
    () =>
      preset === 'custom'
        ? rangeFromDates(startDate, endDate)
        : presetRange(preset as RangePreset, new Date()),
    [preset, startDate, endDate]
  );

  const choosePreset = (next: ActivityRangePreset | null) => {
    const val = next ?? DEFAULT_ACTIVITY_RANGE;
    setPreset(val);
    if (val === 'custom') {
      const today = manilaToday(new Date());
      setStartDate((v) => v || today);
      setEndDate((v) => v || today);
    }
  };

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data, error: rpcError } = await supabase.rpc('admin_activity_logging');
      if (cancelled || rpcError || data?.error) return;
      setDisabledLogging(parseDisabledActivityTypes(data, ACTIVITY_TYPES));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const typeFilterKey = JSON.stringify(logTypes.filter);

  const fetchPage = React.useCallback(
    async (offset: number) => {
      if ('error' in range) return { error: range.error, page: null };
      const { data, error: rpcError } = deviceId
        ? await supabase.rpc('admin_guest_activity_feed', {
            p_device_id: deviceId,
            p_start: range.from,
            p_end: range.to,
            p_activity_types: logTypes.filter,
            p_platform: platform,
            p_limit: PAGE_SIZE,
            p_offset: offset,
          })
        : await supabase.rpc('admin_user_activity_feed', {
            p_user_id: userId,
            p_start: range.from,
            p_end: range.to,
            p_activity_types: logTypes.filter,
            p_platform: platform,
            p_limit: PAGE_SIZE,
            p_offset: offset,
          });
      if (rpcError || data?.error) {
        const message =
          data?.error === 'Permission denied'
            ? 'Admins only.'
            : data?.error === 'not_found'
              ? deviceId
                ? 'That guest was not found.'
                : 'That user was not found.'
              : rpcError?.message || String(data?.error);
        return { error: message, page: null };
      }
      return { error: null, page: parseActivityFeed(data) };
    },
    // typeFilterKey stands in for the logTypes.filter array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [userId, deviceId, range, typeFilterKey, platform]
  );

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      const res = await fetchPage(0);
      if (cancelled) return;
      if (res.error) {
        setError(res.error);
        setItems([]);
        setHasMore(false);
      } else {
        setItems(res.page?.items ?? []);
        setHasMore(res.page?.hasMore ?? false);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchPage]);

  const loadMore = async () => {
    if (moreLoading || !hasMore) return;
    setMoreLoading(true);
    const res = await fetchPage(items.length);
    if (!res.error && res.page) {
      setItems((prev) => [...prev, ...res.page!.items]);
      setHasMore(res.page.hasMore);
    }
    setMoreLoading(false);
  };

  return (
    <View style={styles.wrap} testID="user-panel-activities">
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
            testID="user-activity-range"
          />
          <FilterDropdown
            label="Platform"
            showLabel={false}
            value={platform}
            options={PLATFORM_FILTER_OPTIONS}
            onChange={setPlatform}
            highlightActive={false}
            style={styles.dropdown}
            testID="user-activity-platform"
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
              testID="user-activity-start"
            />
            <Text style={styles.label}>End (Manila date)</Text>
            <DateTimeField
              mode="date"
              value={endDate}
              onChange={setEndDate}
              placeholder="YYYY-MM-DD"
              style={styles.dateField}
              testID="user-activity-end"
            />
          </View>
        ) : null}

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
          testID="user-activity-type"
        />
      </View>

      {loading ? <Text style={styles.muted}>Loading…</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!loading && !error ? (
        <>
          <Text style={styles.countNote} testID="user-activity-count">
            {activityFeedCountLabel(items.length)}
          </Text>
          {items.length === 0 ? (
            <Text style={styles.muted} testID="user-activity-empty">
              No matching events.
            </Text>
          ) : (
            <>
              <View style={styles.card}>
                {items.map((item, idx) => (
                  <View
                    key={item.id}
                    style={[styles.feedRow, idx > 0 && styles.rowBorder]}
                    testID={`user-activity-row-${item.id}`}
                  >
                    <View style={styles.feedHeader}>
                      <Text style={styles.rowTitle}>{activityLabel(item.activityType)}</Text>
                      <Text style={styles.rowSub}>{formatManilaWhen(item.createdAt)}</Text>
                    </View>
                    <Text style={styles.rowSub}>
                      {item.platform}
                      {item.source ? ` · ${sourceLabel(item.source)}` : ''}
                    </Text>
                    {item.locationName ? (
                      <Text style={styles.feedListing}>{item.locationName}</Text>
                    ) : null}
                    {activityDetail(item.metadata) ? (
                      <Text style={styles.rowSub}>{activityDetail(item.metadata)}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
              {hasMore ? (
                <Button
                  title={moreLoading ? 'Loading…' : 'Load more'}
                  variant="outline"
                  onPress={() => void loadMore()}
                  disabled={moreLoading}
                  style={styles.loadMore}
                  testID="user-activity-more"
                />
              ) : null}
            </>
          )}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: theme.spacing.sm },
  filtersBox: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  dropdown: { backgroundColor: theme.colors.background },
  customDates: { gap: theme.spacing.xs },
  dateField: {},
  label: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, marginTop: 4 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: theme.colors.border },
  rowTitle: { ...theme.typography.body, color: theme.colors.text.primary, fontWeight: '600' },
  rowSub: { ...theme.typography.caption, color: theme.colors.text.secondary },
  feedRow: { padding: theme.spacing.md, gap: 2 },
  feedHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.sm },
  feedListing: {
    ...theme.typography.bodySmall,
    color: theme.colors.primary,
    marginTop: 2,
  },
  countNote: {
    ...theme.typography.caption,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.xs,
  },
  loadMore: { marginTop: theme.spacing.sm },
  muted: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, paddingVertical: 8 },
  error: { ...theme.typography.bodySmall, color: theme.colors.danger, paddingVertical: 8 },
});
