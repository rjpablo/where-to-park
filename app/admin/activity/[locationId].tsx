import React from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { DateTimeField } from '../../../src/components/DateTimeField';
import { FilterDropdown } from '../../../src/components/FilterDropdown';
import { useBottomInset } from '../../../src/hooks/useBottomInset';
import {
  formatPct,
  navAppLabel,
  parseListingDetail,
  PLATFORM_FILTER_OPTIONS,
  sourceLabel,
  type ActivityPlatformFilter,
  type ListingActivityDetail,
} from '../../../src/lib/adminActivity';
import {
  manilaToday,
  presetRange,
  rangeFromDates,
  type RangePreset,
} from '../../../src/lib/collections';
import { firstParam } from '../../../src/lib/params';
import { supabase } from '../../../src/lib/supabase';
import { theme } from '../../../src/lib/theme';
import { useAuthStore } from '../../../src/stores/authStore';

const PRESETS: { value: RangePreset | 'custom'; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7', label: 'Last 7 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom' },
];

function parsePreset(raw: string | undefined): RangePreset | 'custom' {
  if (raw === 'today' || raw === 'yesterday' || raw === 'last7' || raw === 'month' || raw === 'custom') {
    return raw;
  }
  return 'last7';
}

function parsePlatform(raw: string | undefined): ActivityPlatformFilter | null {
  return raw === 'android' || raw === 'web' ? raw : null;
}

export default function AdminListingActivityDetailScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const user = useAuthStore((s) => s.user);
  const params = useLocalSearchParams<{
    locationId?: string | string[];
    preset?: string | string[];
    start?: string | string[];
    end?: string | string[];
    platform?: string | string[];
    excludeInternal?: string | string[];
  }>();

  const locationId = firstParam(params.locationId);
  const [preset, setPreset] = React.useState<RangePreset | 'custom'>(() =>
    parsePreset(firstParam(params.preset))
  );
  const [startDate, setStartDate] = React.useState(() => firstParam(params.start) ?? '');
  const [endDate, setEndDate] = React.useState(() => firstParam(params.end) ?? '');
  const [platform, setPlatform] = React.useState<ActivityPlatformFilter | null>(() =>
    parsePlatform(firstParam(params.platform))
  );
  const [excludeInternal, setExcludeInternal] = React.useState(
    () => firstParam(params.excludeInternal) !== '0'
  );

  const [detail, setDetail] = React.useState<ListingActivityDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const range = React.useMemo(
    () =>
      preset === 'custom' ? rangeFromDates(startDate, endDate) : presetRange(preset, new Date()),
    [preset, startDate, endDate]
  );

  const choosePreset = (next: RangePreset | 'custom' | null) => {
    const val = next ?? 'last7';
    setPreset(val);
    if (val === 'custom') {
      const today = manilaToday(new Date());
      setStartDate((v) => v || today);
      setEndDate((v) => v || today);
    }
  };

  React.useEffect(() => {
    if (!user?.is_admin || !locationId) return;
    if ('error' in range) {
      setError(range.error);
      setDetail(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void (async () => {
      const { data, error: rpcError } = await supabase.rpc('admin_listing_activity_detail', {
        p_location_id: locationId,
        p_start: range.from,
        p_end: range.to,
        p_platform: platform,
        p_exclude_internal: excludeInternal,
      });
      if (cancelled) return;
      if (rpcError || data?.error) {
        setError(rpcError?.message || String(data?.error));
        setDetail(null);
      } else {
        setDetail(parseListingDetail(data));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.is_admin, locationId, range, platform, excludeInternal]);

  if (user && !user.is_admin) {
    return (
      <View style={styles.denied} testID="activity-detail-denied">
        <Text style={styles.deniedText}>Admins only.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, bottomInset]}
      testID="admin-activity-detail-ready"
    >
      <View style={styles.filtersBox}>
        <View style={styles.filterRow}>
          <FilterDropdown
            label="Date range"
            showLabel={false}
            value={preset}
            options={PRESETS}
            onChange={choosePreset}
            highlightActive={false}
            style={styles.dropdown}
            testID="detail-range"
          />
          <FilterDropdown
            label="Platform"
            showLabel={false}
            value={platform}
            options={PLATFORM_FILTER_OPTIONS}
            onChange={setPlatform}
            highlightActive={false}
            style={styles.dropdown}
            testID="detail-platform"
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
            />
            <Text style={styles.label}>End (Manila date)</Text>
            <DateTimeField
              mode="date"
              value={endDate}
              onChange={setEndDate}
              placeholder="YYYY-MM-DD"
            />
          </View>
        ) : null}
        <View style={styles.toggleRow}>
          <Text style={styles.toggleLabel}>Exclude admins & listing staff</Text>
          <Switch value={excludeInternal} onValueChange={setExcludeInternal} />
        </View>
      </View>

      {loading ? <Text style={styles.muted}>Loading…</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {!loading && detail ? (
        <>
          <Text style={styles.title}>{detail.locationName}</Text>

          <Text style={styles.sectionTitle}>Engagement</Text>
          <View style={styles.card}>
            <MetricRow label="Views" value={`${detail.counts.views} (${detail.counts.uniqueViewers} unique)`} />
            <MetricRow
              label="Navigations"
              value={`${detail.counts.navigates} (${formatPct(detail.counts.navRatePct)})`}
              border
            />
            <MetricRow
              label="Navigate from details / list"
              value={`${detail.counts.navigatesFromDetails} / ${detail.counts.navigatesFromList}`}
              border
            />
            <MetricRow
              label="Shortcuts added / removed"
              value={`${detail.counts.shortcutsAdded} / ${detail.counts.shortcutsRemoved}`}
              border
            />
            <MetricRow label="Tab views (Reviews / Photos)" value={String(detail.counts.tabViews)} border />
            <MetricRow label="Photos opened" value={String(detail.counts.photoOpens)} border />
            <MetricRow
              label="Reserve starts / requests"
              value={`${detail.counts.reserveStarts} / ${detail.counts.reservations}`}
              border
            />
            <MetricRow label="Reviews submitted" value={String(detail.counts.reviews)} border />
            <MetricRow label="Reports submitted" value={String(detail.counts.reports)} border />
            <MetricRow
              label="Chat opens / messages"
              value={`${detail.counts.chatOpens} / ${detail.counts.chatMessages}`}
              border
            />
          </View>

          <Text style={styles.sectionTitle}>View traffic sources</Text>
          {detail.sources.length === 0 ? (
            <Text style={styles.muted}>No views in this period.</Text>
          ) : (
            <View style={styles.card}>
              {detail.sources.map((s, idx) => (
                <MetricRow
                  key={s.source}
                  label={sourceLabel(s.source)}
                  value={String(s.count)}
                  border={idx > 0}
                />
              ))}
            </View>
          )}

          <Text style={styles.sectionTitle}>Navigation apps</Text>
          {detail.navApps.length === 0 ? (
            <Text style={styles.muted}>No navigations in this period.</Text>
          ) : (
            <View style={styles.card}>
              {detail.navApps.map((n, idx) => (
                <MetricRow
                  key={n.navApp}
                  label={navAppLabel(n.navApp)}
                  value={String(n.count)}
                  border={idx > 0}
                />
              ))}
            </View>
          )}

          <Text style={styles.sectionTitle}>Daily views & navigations (Manila)</Text>
          {detail.daily.length === 0 ? (
            <Text style={styles.muted}>No daily activity yet.</Text>
          ) : (
            <View style={styles.card}>
              {detail.daily.map((d, idx) => (
                <MetricRow
                  key={d.day}
                  label={d.day}
                  value={`${d.views} views · ${d.navigates} nav`}
                  border={idx > 0}
                />
              ))}
            </View>
          )}
        </>
      ) : null}
    </ScrollView>
  );
}

function MetricRow({ label, value, border }: { label: string; value: string; border?: boolean }) {
  return (
    <View style={[styles.row, border && styles.rowBorder]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: theme.spacing.md, gap: theme.spacing.sm },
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
  dropdown: { backgroundColor: theme.colors.background },
  customDates: { gap: theme.spacing.xs },
  label: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, marginTop: 4 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  toggleLabel: { ...theme.typography.bodySmall, color: theme.colors.text.primary, flex: 1 },
  title: { ...theme.typography.h2, color: theme.colors.text.primary, marginTop: theme.spacing.xs },
  sectionTitle: {
    ...theme.typography.h3,
    color: theme.colors.text.primary,
    marginTop: theme.spacing.sm,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: theme.colors.border },
  rowLabel: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, flex: 1 },
  rowValue: { ...theme.typography.bodySmall, color: theme.colors.text.primary, fontWeight: '700' },
  muted: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, paddingVertical: 8 },
  error: { ...theme.typography.bodySmall, color: theme.colors.danger, paddingVertical: 8 },
});
