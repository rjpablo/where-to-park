import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  Modal,
  TouchableOpacity,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { supabase } from '../../src/lib/supabase';
import { firstParam } from '../../src/lib/params';
import { showToast } from '../../src/stores/toastStore';
import { theme } from '../../src/lib/theme';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import {
  AREA_SELECT,
  areaErrorMessage,
  sortAreas,
  vehicleTypesLabel,
  type Area,
} from '../../src/lib/areas';
import { VEHICLE_TYPE_LABELS } from '../../src/lib/searchFilters';

// A listing's areas (its own page; rates are on /operator/rates).
export default function AreasScreen() {
  // Edge-to-edge: the content ends just above the navigation bar (one inset).
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const sp = useLocalSearchParams<{ locationId?: string | string[] }>();
  const locationId = firstParam(sp.locationId);
  const [areas, setAreas] = React.useState<Area[]>([]);
  const [areaName, setAreaName] = React.useState('');
  const [adding, setAdding] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [locationName, setLocationName] = React.useState('Listing');
  // Area waiting for the delete confirmation, and the delete in flight.
  const [pendingDelete, setPendingDelete] = React.useState<{ id: string; name: string } | null>(
    null
  );
  const [deleting, setDeleting] = React.useState(false);

  const load = React.useCallback(async () => {
    setError(null);
    if (!locationId) {
      setError('Pick a listing from My listings');
      setLoading(false);
      return;
    }
    try {
      const [{ data: areaRows, error: areaErr }, loc] = await Promise.all([
        supabase.from('areas').select(AREA_SELECT).eq('location_id', locationId),
        supabase.from('locations').select('name').eq('id', locationId).single(),
      ]);
      if (loc.data?.name) setLocationName(loc.data.name);
      if (areaErr) throw areaErr;
      setAreas(sortAreas((areaRows || []) as unknown as Area[]));
    } catch (err: any) {
      setError(err.message || 'Failed to load areas');
    } finally {
      setLoading(false);
    }
  }, [locationId]);

  // Also reloads when coming back from the area editor.
  useFocusEffect(
    React.useCallback(() => {
      load();
    }, [load])
  );

  const openAdd = () => {
    setAreaName('');
    setError(null);
    setAdding(true);
  };

  const closeAdd = () => {
    if (saving) return;
    setAdding(false);
    setAreaName('');
  };

  const addArea = async () => {
    if (!areaName.trim() || saving) return;
    setSaving(true);
    const { data, error: rpcError } = await supabase.rpc('upsert_area', {
      p_location_id: locationId,
      p_name: areaName.trim(),
    });
    setSaving(false);
    if (rpcError || data?.error) {
      setError(rpcError?.message || areaErrorMessage(data?.error));
      return;
    }
    setError(null);
    setAreaName('');
    setAdding(false);
    showToast('Area saved', 'success');
    await load();
    // Straight to its settings (total spots, vehicle types, monitoring).
    if (data?.area_id) {
      router.push({
        pathname: '/operator/area-edit',
        params: { locationId: locationId!, areaId: data.area_id },
      });
    }
  };

  const removeArea = async (id: string) => {
    setDeleting(true);
    const { data, error: rpcError } = await supabase.rpc('delete_area', { p_area_id: id });
    setDeleting(false);
    setPendingDelete(null);
    if (rpcError || data?.error) {
      setError(rpcError?.message || areaErrorMessage(data?.error));
      return;
    }
    await load();
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]} testID="areas-loading">
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={bottomInset} testID="areas-ready">
      <View style={styles.head}>
        <Text style={styles.subtitle}>{locationName}</Text>
        <Button title="+ New area" onPress={openAdd} testID="area-add-open" />
      </View>

      {areas.map((area) => (
        <View key={area.id} style={styles.row} testID={`area-row-${area.name}`}>
          <View style={styles.rowMain}>
            <Text style={styles.rowTitle}>
              {area.name}
              {area.is_main ? <Text style={styles.mainBadge}> · Default</Text> : null}
            </Text>
            <Text style={styles.rowMeta} testID={`area-summary-${area.name}`}>
              {area.monitored ? `${area.capacity} spots` : 'Spots not monitored'} ·{' '}
              {vehicleTypesLabel(area.vehicle_types, VEHICLE_TYPE_LABELS)}
            </Text>
          </View>
          <Button
            title="Edit"
            size="small"
            variant="outline"
            onPress={() =>
              router.push({
                pathname: '/operator/area-edit',
                params: { locationId: locationId!, areaId: area.id },
              })
            }
            testID={`area-edit-${area.name}`}
          />
          {/* rj t139u: Main can't be deleted. */}
          {area.is_main ? null : (
            <Button
              title="Delete"
              size="small"
              variant="outline"
              onPress={() => setPendingDelete({ id: area.id, name: area.name })}
              testID={`area-delete-${area.name}`}
            />
          )}
        </View>
      ))}
      {error && !adding ? (
        <Text style={styles.error} testID="areas-error">
          {error}
        </Text>
      ) : null}

      <Modal visible={adding} transparent animationType="slide" onRequestClose={closeAdd}>
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.backdropTap}
            onPress={closeAdd}
            accessibilityLabel="Close add area"
          />
          <View style={[styles.sheet, bottomInset]} testID="area-add-sheet">
            <View style={styles.sheetTitleRow}>
              <Text style={styles.sheetHeading}>Add area</Text>
              <TouchableOpacity
                onPress={closeAdd}
                disabled={saving}
                accessibilityRole="button"
                testID="area-add-close"
              >
                <Text style={styles.close}>Close</Text>
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <TextInput
                style={styles.input}
                value={areaName}
                onChangeText={setAreaName}
                placeholder="New area name"
                testID="area-name"
              />
              {error ? (
                <Text style={styles.error} testID="areas-error">
                  {error}
                </Text>
              ) : null}
              <Button
                title="Add area"
                onPress={addArea}
                loading={saving}
                disabled={!areaName.trim()}
                testID="area-add"
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!pendingDelete}
        transparent
        animationType="fade"
        onRequestClose={() => !deleting && setPendingDelete(null)}
      >
        <View style={styles.backdrop}>
          <View style={styles.dialog} testID="area-delete-dialog">
            <Text style={styles.dialogTitle}>Delete '{pendingDelete?.name}'?</Text>
            <Text style={styles.dialogBody}>
              This removes the area and its rates from {locationName}. Past sessions keep their
              history. You can reuse the name for a new area.
            </Text>
            <Button
              title="Delete"
              variant="danger"
              onPress={() => pendingDelete && removeArea(pendingDelete.id)}
              disabled={deleting}
              testID="area-delete-confirm"
            />
            <TouchableOpacity
              onPress={() => setPendingDelete(null)}
              disabled={deleting}
              style={styles.cancel}
              testID="area-delete-cancel"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
  },
  centered: { justifyContent: 'center', alignItems: 'center' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.lg,
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    flex: 1,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    marginBottom: theme.spacing.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  rowMain: { flex: 1 },
  rowTitle: { ...theme.typography.body, fontWeight: '600' },
  rowMeta: { ...theme.typography.bodySmall, color: theme.colors.text.secondary, marginTop: 2 },
  mainBadge: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    fontWeight: '400',
  },
  error: { ...theme.typography.body, color: theme.colors.danger, marginTop: theme.spacing.md },
  // Same dialog look as the listing delete (operator/hub).
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  dialog: {
    backgroundColor: theme.colors.background,
    borderRadius: 16,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  dialogTitle: { ...theme.typography.h3 },
  dialogBody: { ...theme.typography.body, color: theme.colors.text.secondary },
  cancel: {
    alignSelf: 'center',
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
  },
  cancelText: { ...theme.typography.body, fontWeight: '600', color: theme.colors.text.secondary },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: {
    maxHeight: '85%',
    padding: theme.spacing.md,
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.borderRadius.lg,
    borderTopRightRadius: theme.borderRadius.lg,
  },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  sheetHeading: { ...theme.typography.h3, flex: 1 },
  close: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
});
