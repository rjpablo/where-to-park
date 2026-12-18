import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { ListingLeaveDialog } from '../../src/components/ListingLeaveDialog';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import { useConfirmLeave } from '../../src/hooks/useConfirmLeave';
import { AREA_SELECT, areaErrorMessage, type Area } from '../../src/lib/areas';
import {
  activeAreaRates,
  areaEditorDirty,
  areaRateSavePlan,
  beginAreaRateEdit,
  ratesOnArea,
  takeAreaRateEdit,
  type AreaAssignedRate,
  type AreaEditorSnapshot,
  type StoredAreaRate,
} from '../../src/lib/areaRateAssign';
import { listingRateDaysLabel, listingRateIssues } from '../../src/lib/listingRates';
import { firstParam } from '../../src/lib/params';
import { normalizeDays } from '../../src/lib/rateForm';
import { defaultRateParams, describeDefaultRate, rateErrorMessage } from '../../src/lib/rates';
import { VEHICLE_TYPES, VEHICLE_TYPE_LABELS, type VehicleType } from '../../src/lib/searchFilters';
import { supabase } from '../../src/lib/supabase';
import { showToast } from '../../src/stores/toastStore';
import { theme } from '../../src/lib/theme';

// Area settings, plus the rates assigned to this area. Owners/managers only (server-enforced).
export default function AreaEditScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const sp = useLocalSearchParams<{
    locationId?: string | string[];
    areaId?: string | string[];
  }>();
  const locationId = firstParam(sp.locationId);
  const areaId = firstParam(sp.areaId);
  const [area, setArea] = React.useState<Area | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [name, setName] = React.useState('');
  const [monitored, setMonitored] = React.useState(true);
  const [capacity, setCapacity] = React.useState('');
  const [types, setTypes] = React.useState<VehicleType[]>([]);
  const [freeParking, setFreeParking] = React.useState(false);
  const [baseline, setBaseline] = React.useState<AreaEditorSnapshot | null>(null);
  const [assigned, setAssigned] = React.useState<AreaAssignedRate[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const dirtyRef = React.useRef(false);
  const current: AreaEditorSnapshot = {
    name,
    monitored,
    capacity,
    vehicleTypes: types,
    rates: assigned,
  };
  dirtyRef.current = baseline ? areaEditorDirty(baseline, current) : false;
  const leave = useConfirmLeave(() => dirtyRef.current);

  React.useEffect(() => {
    if (!areaId) return;
    let cancelled = false;
    Promise.all([
      supabase.from('areas').select(AREA_SELECT).eq('id', areaId).single(),
      supabase
        .from('rates')
        .select('*')
        .eq('area_id', areaId)
        .is('archived_at', null)
        .is('deleted_at', null),
      locationId
        ? supabase.from('locations').select('is_free').eq('id', locationId).single()
        : Promise.resolve({ data: null, error: null }),
    ]).then(([areaRes, rateRes, locRes]) => {
      if (cancelled) return;
      if (areaRes.error || !areaRes.data) {
        setLoadError(areaRes.error?.message || 'Area not found');
        return;
      }
      if (rateRes.error) {
        setLoadError(rateRes.error.message);
        return;
      }
      const loaded = areaRes.data as unknown as Area;
      const formTypes = formVehicleTypes((loaded.vehicle_types || []) as VehicleType[]);
      const rates = ratesOnArea((rateRes.data || []) as StoredAreaRate[], loaded.id);
      setArea(loaded);
      setName(loaded.name);
      setMonitored(loaded.monitored);
      setCapacity(String(loaded.capacity ?? 0));
      setTypes(formTypes);
      setFreeParking(Boolean(locRes.data?.is_free));
      setAssigned(rates);
      setBaseline({
        name: loaded.name,
        monitored: loaded.monitored,
        capacity: String(loaded.capacity ?? 0),
        vehicleTypes: formTypes,
        rates,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [areaId, locationId]);

  useFocusEffect(
    React.useCallback(() => {
      if (!areaId) return;
      const next = takeAreaRateEdit(areaId);
      if (next) setAssigned(next);
    }, [areaId])
  );

  const toggleType = (type: VehicleType) =>
    setTypes((cur) => (cur.includes(type) ? cur.filter((item) => item !== type) : [...cur, type]));

  const openRates = () => {
    if (!area || !baseline) return;
    beginAreaRateEdit(area.id, baseline.rates, assigned);
    router.push({
      pathname: '/operator/area-rates',
      params: { locationId: locationId || area.location_id || '', areaId: area.id },
    });
  };

  const save = async () => {
    if (!area || !baseline) return;
    setError(null);
    const coverage = freeParking
      ? null
      : listingRateIssues(activeAreaRates(assigned), [
          { key: area.id, name: name.trim() || area.name, vehicleTypes: [] },
        ])
          .map((issue) => issue.message)
          .join('\n');
    if (coverage) return setError(coverage);
    const cap = monitored ? Number(capacity) : null;
    if (monitored && (!/^\d+$/.test(capacity.trim()) || !Number.isFinite(cap))) {
      return setError(areaErrorMessage('capacity_invalid'));
    }
    if (!name.trim()) return setError(areaErrorMessage('name_required'));
    const locId = locationId || area.location_id;
    if (!locId) return setError('Pick a listing from My listings');
    setSaving(true);
    try {
      const plan = areaRateSavePlan(baseline.rates, assigned);
      let currentRates = assigned;
      for (const draft of plan.create) {
        const { data, error: rateError } = await supabase.rpc('upsert_rate', {
          p_location_id: locId,
          p_name: draft.name.trim(),
          p_is_default: false,
          p_area_id: area.id,
          p_days_of_week: draft.days.length ? normalizeDays(draft.days) : null,
          p_effective_from: draft.effectiveFrom,
          p_effective_to: draft.effectiveTo,
          p_active: true,
          ...defaultRateParams(draft),
        });
        if (rateError || data?.error) {
          setAssigned(currentRates);
          setError(rateError?.message || rateErrorMessage(data?.error));
          return;
        }
        const rateId = String(data?.rate_id ?? '');
        currentRates = currentRates.map((rate) =>
          rate.key === draft.key ? { ...rate, rateId } : rate
        );
        setAssigned(currentRates);
      }
      if (!area.is_main && name.trim() !== area.name) {
        const { data, error: renameError } = await supabase.rpc('upsert_area', {
          p_location_id: locId,
          p_name: name.trim(),
          p_area_id: area.id,
        });
        if (renameError || data?.error) {
          return setError(renameError?.message || areaErrorMessage(data?.error));
        }
      }
      const { data, error: settingsError } = await supabase.rpc('set_area_settings', {
        p_area_id: area.id,
        p_capacity: cap,
        p_vehicle_types: types.length ? types : null,
        p_monitored: monitored,
      });
      if (settingsError || data?.error) {
        return setError(settingsError?.message || areaErrorMessage(data?.error, data));
      }
      showToast(`Saved ${name.trim()}`, 'success');
      leave.allow();
      router.dismissTo({ pathname: '/operator/areas', params: { locationId: locId } });
    } finally {
      setSaving(false);
    }
  };

  if (!area || !baseline) {
    return (
      <View style={[styles.container, styles.centered]} testID="area-edit-loading">
        {loadError ? <Text style={styles.error}>{loadError}</Text> : <ActivityIndicator />}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, bottomInset]}
        keyboardShouldPersistTaps="handled"
        testID="area-edit-ready"
      >
        <Text style={styles.label}>Area name</Text>
        <TextInput
          style={[styles.input, area.is_main && styles.inputLocked]}
          value={name}
          onChangeText={setName}
          editable={!area.is_main}
          testID="area-edit-name"
        />
        {area.is_main ? (
          <Text style={styles.meta} testID="area-edit-main-note">
            Main is this listing&apos;s default area. It can&apos;t be renamed or deleted.
          </Text>
        ) : null}

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchLabel}>Monitor available spots</Text>
            <Text style={styles.meta}>
              {monitored
                ? 'Sessions count against the total spots; drivers see the number free.'
                : 'Sessions are still recorded, but no spot count is shown. ' +
                  'Staff switch the area between Available and Full.'}
            </Text>
          </View>
          <Switch
            value={monitored}
            onValueChange={setMonitored}
            accessibilityLabel="Monitor available spots"
            testID="area-edit-monitored"
          />
        </View>

        {monitored ? (
          <>
            <Text style={styles.label}>Total spots</Text>
            <TextInput
              style={styles.input}
              value={capacity}
              onChangeText={setCapacity}
              keyboardType="number-pad"
              testID="area-edit-capacity"
            />
          </>
        ) : null}

        <Text style={styles.label}>Vehicle types</Text>
        <Text style={styles.meta}>
          {types.length ? 'Only these types can park here.' : 'All vehicle types (none picked).'}
        </Text>
        <View style={styles.chips}>
          {VEHICLE_TYPES.map((type) => {
            const on = types.includes(type);
            return (
              <TouchableOpacity
                key={type}
                onPress={() => toggleType(type)}
                style={[styles.chip, on && styles.chipOn]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                testID={`area-edit-vehicle-${type}`}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>
                  {VEHICLE_TYPE_LABELS[type]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.rateHeader}>
          <Text style={styles.rateHeading}>Rates</Text>
          <Button
            title="Edit"
            size="small"
            variant="outline"
            onPress={openRates}
            testID="area-rates-edit"
          />
        </View>
        {assigned.length ? (
          assigned.map((rate) => (
            <View key={rate.key} style={styles.rate} testID={`area-rate-${rate.key}`}>
              <Text style={styles.rateName}>
                {rate.name}
                {rate.active ? '' : ' · Inactive'}
              </Text>
              <Text style={styles.meta}>
                {describeDefaultRate(rate)} · {listingRateDaysLabel(rate.days)}
              </Text>
            </View>
          ))
        ) : (
          <Text style={styles.meta} testID="area-rates-empty">
            No rates assigned.
          </Text>
        )}

        {error ? (
          <Text style={styles.error} testID="area-edit-error">
            {error}
          </Text>
        ) : null}
        <Button
          title="Save"
          onPress={save}
          loading={saving}
          testID="area-edit-save"
          style={{ marginTop: theme.spacing.lg }}
        />
      </ScrollView>
      <ListingLeaveDialog visible={leave.visible} onStay={leave.stay} onLeave={leave.leave} />
    </View>
  );
}

function formVehicleTypes(stored: VehicleType[]): VehicleType[] {
  return stored.length >= VEHICLE_TYPES.length ? [] : stored;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: theme.spacing.lg },
  centered: { alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg },
  label: { ...theme.typography.body, fontWeight: '600', marginTop: theme.spacing.md },
  meta: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, marginTop: 2 },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    marginTop: theme.spacing.xs,
  },
  inputLocked: { color: theme.colors.text.secondary, backgroundColor: theme.colors.surfaceDark },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginTop: theme.spacing.lg,
  },
  switchLabel: { ...theme.typography.body, fontWeight: '600' },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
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
  rateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.lg,
  },
  rateHeading: { ...theme.typography.body, fontWeight: '600', flex: 1 },
  rate: { marginTop: theme.spacing.sm },
  rateName: { ...theme.typography.body, fontWeight: '600' },
  error: { ...theme.typography.body, color: theme.colors.danger, marginTop: theme.spacing.md },
});
