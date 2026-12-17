import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { ListingRateSheet } from '../../src/components/ListingRateSheet';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import {
  addAreaRateChoice,
  assignedAfterEdit,
  buildAreaRateChoices,
  finishAreaRateEdit,
  ratesOnArea,
  readAreaRateEdit,
  toggleAreaRateChoice,
  type AreaAssignedRate,
  type AreaRateChoice,
  type StoredAreaRate,
} from '../../src/lib/areaRateAssign';
import type { ListingAreaDraft } from '../../src/lib/listingAreas';
import {
  listingRateDaysLabel,
  newListingRate,
  type ListingRateDraft,
} from '../../src/lib/listingRates';
import { firstParam } from '../../src/lib/params';
import { describeDefaultRate } from '../../src/lib/rates';
import { VEHICLE_TYPES, type VehicleType } from '../../src/lib/searchFilters';
import { supabase } from '../../src/lib/supabase';
import { theme } from '../../src/lib/theme';

type AreaRow = {
  id: string;
  name: string;
  is_main: boolean;
  vehicle_types: string[] | null;
  monitored: boolean;
  capacity: number | null;
};

// Pick existing listing rates for this area, or add one with the List Your Space form.
export default function AreaRatesScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const sp = useLocalSearchParams<{
    locationId?: string | string[];
    areaId?: string | string[];
  }>();
  const locationId = firstParam(sp.locationId);
  const areaId = firstParam(sp.areaId);
  const [choices, setChoices] = React.useState<AreaRateChoice[] | null>(null);
  const [area, setArea] = React.useState<AreaRow | null>(null);
  const [sheet, setSheet] = React.useState<ListingRateDraft | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const rateKey = React.useRef(1);
  const choicesRef = React.useRef<AreaRateChoice[] | null>(null);
  const readyRef = React.useRef(false);
  choicesRef.current = choices;

  React.useEffect(() => {
    return () => {
      if (!areaId || !readyRef.current || !choicesRef.current) return;
      const saved = readAreaRateEdit(areaId)?.saved ?? [];
      finishAreaRateEdit(areaId, assignedAfterEdit(saved, choicesRef.current));
    };
  }, [areaId]);

  React.useEffect(() => {
    if (!areaId || !locationId) {
      setError('Pick an area from Areas');
      setChoices([]);
      return;
    }
    let cancelled = false;
    const session = readAreaRateEdit(areaId);
    Promise.all([
      supabase
        .from('rates')
        .select('*')
        .eq('location_id', locationId)
        .is('archived_at', null)
        .is('deleted_at', null),
      supabase
        .from('areas')
        .select('id, name, is_main, vehicle_types, monitored, capacity')
        .eq('location_id', locationId),
    ]).then(([ratesRes, areasRes]) => {
      if (cancelled) return;
      if (ratesRes.error || areasRes.error) {
        setError(ratesRes.error?.message || areasRes.error?.message || 'Could not load rates');
        setChoices([]);
        return;
      }
      const areas = (areasRes.data || []) as AreaRow[];
      const current = areas.find((item) => item.id === areaId) ?? null;
      setArea(current);
      const names: Record<string, string> = {};
      for (const item of areas) names[item.id] = item.name;
      const catalog = (ratesRes.data || []) as StoredAreaRate[];
      const saved = session?.saved ?? ratesOnArea(catalog, areaId);
      const selected = session?.selected ?? saved;
      readyRef.current = true;
      setChoices(
        buildAreaRateChoices({
          areaKey: areaId,
          saved,
          selected,
          catalog,
          areaNames: names,
        })
      );
    });
    return () => {
      cancelled = true;
    };
  }, [areaId, locationId]);

  const listingArea: ListingAreaDraft | null = area
    ? {
        key: area.id,
        name: area.name,
        isMain: area.is_main,
        vehicleTypes: (
          area.vehicle_types?.length ? area.vehicle_types : [...VEHICLE_TYPES]
        ) as VehicleType[],
        trackCapacity: area.monitored,
        capacity: String(area.capacity ?? ''),
      }
    : null;

  const done = () => {
    if (!areaId || !choices) return;
    const saved = readAreaRateEdit(areaId)?.saved ?? [];
    finishAreaRateEdit(areaId, assignedAfterEdit(saved, choices));
    if (router.canGoBack()) router.back();
    else {
      router.dismissTo({
        pathname: '/operator/area-edit',
        params: { locationId: locationId || '', areaId },
      });
    }
  };

  if (!choices) {
    return (
      <View style={[styles.container, styles.centered]} testID="area-rates-loading">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={[styles.content, bottomInset]} testID="area-rates-ready">
        <Text style={styles.help}>
          Choose rates for {area?.name || 'this area'}, or add a new one.
        </Text>
        {choices.map((choice) => (
          <Pressable
            key={choice.key}
            onPress={() =>
              setChoices((current) => toggleAreaRateChoice(current || [], choice.key))
            }
            accessibilityRole="checkbox"
            accessibilityState={{ checked: choice.selected }}
            style={styles.choice}
            testID={`area-rate-choice-${choice.key}`}
          >
            <Ionicons
              name={choice.selected ? 'checkbox' : 'square-outline'}
              size={22}
              color={theme.colors.primary}
            />
            <View style={styles.choiceBody}>
              <Text style={styles.choiceTitle}>
                {choice.draft.name}
                {choice.inactive ? ' · Inactive' : ''}
              </Text>
              <Text style={styles.meta}>
                {describeDefaultRate(choice.draft)} · {listingRateDaysLabel(choice.draft.days)}
                {choice.fromArea ? ` · ${choice.fromArea}` : ''}
              </Text>
            </View>
          </Pressable>
        ))}
        <Button
          title="Add rate"
          icon="add"
          variant="outline"
          onPress={() => {
            if (!areaId) return;
            setSheet(newListingRate(`new-${rateKey.current++}`, [areaId]));
          }}
          disabled={!listingArea}
          testID="area-rates-add"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Done" onPress={done} testID="area-rates-done" style={styles.done} />
      </ScrollView>
      <ListingRateSheet
        rate={sheet}
        areas={listingArea ? [listingArea] : []}
        onClose={() => setSheet(null)}
        onSave={(draft) => {
          setChoices((current) => addAreaRateChoice(current || [], draftFromSheet(draft)));
          setSheet(null);
        }}
      />
    </View>
  );
}

function draftFromSheet(draft: ListingRateDraft): AreaAssignedRate {
  return {
    ...draft,
    active: true,
    effectiveFrom: null,
    effectiveTo: null,
  };
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: theme.spacing.lg },
  centered: { alignItems: 'center', justifyContent: 'center' },
  help: { ...theme.typography.body, color: theme.colors.text.secondary },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
  choiceBody: { flex: 1 },
  choiceTitle: { ...theme.typography.body, fontWeight: '600' },
  meta: { ...theme.typography.bodySmall, color: theme.colors.text.secondary },
  error: { ...theme.typography.body, color: theme.colors.danger, marginTop: theme.spacing.md },
  done: { marginTop: theme.spacing.lg },
});
