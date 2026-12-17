import React from 'react';
import { Alert, View, Text, StyleSheet, ScrollView, Modal, Pressable } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Button } from '../src/components/Button';
import { VehicleDetailsSheet } from '../src/components/VehicleDetailsSheet';
import { supabase } from '../src/lib/supabase';
import { logActivity } from '../src/lib/activityLog';
import { useAuthStore } from '../src/stores/authStore';
import { showToast } from '../src/stores/toastStore';
import { theme } from '../src/lib/theme';
import { useBottomInset } from '../src/hooks/useBottomInset';
import {
  addGuestVehicle,
  createGuestVehicleId,
  editGuestVehicle,
  loadGuestVehicles,
  markGuestVehicleCurrent,
  removeGuestVehicle,
  storeGuestVehicles,
} from '../src/lib/guestVehicle';
import { isVehicleType, type VehicleType } from '../src/lib/searchFilters';
import {
  currentVehicleDelete,
  nextVehicleName,
  orderSavedVehicles,
  vehicleToMakeCurrent,
  vehicleTypeIcon,
} from '../src/lib/savedVehicles';

const KEEP_CURRENT =
  'Add another vehicle and mark it current before deleting this one.';

type PendingDelete = { kind: 'delete' | 'choose'; id: string; name: string };
type VehicleSheet = { mode: 'add' } | { mode: 'edit'; id: string };
type VehicleInput = { name: string; vehicleType: VehicleType; plate: string };

export default function VehiclesScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const { user, initialize, initialized } = useAuthStore();
  const [vehicles, setVehicles] = React.useState<any[]>([]);
  const [sheet, setSheet] = React.useState<VehicleSheet | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [pendingDelete, setPendingDelete] = React.useState<PendingDelete | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    if (!initialized) return;
    if (!user) {
      setVehicles(orderSavedVehicles(await loadGuestVehicles()));
      setLoading(false);
      return;
    }
    const { data, error: fetchError } = await supabase
      .from('vehicles')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: true });
    if (fetchError) setError(fetchError.message);
    let rows = orderSavedVehicles(data || []);
    const repair = vehicleToMakeCurrent(rows);
    if (repair) {
      await supabase.rpc('set_default_vehicle', { p_vehicle_id: repair });
      rows = orderSavedVehicles(rows.map((row) => ({ ...row, is_default: row.id === repair })));
    }
    setVehicles(rows);
    setLoading(false);
  }, [initialized, user]);

  React.useEffect(() => {
    void initialize();
  }, [initialize]);

  React.useEffect(() => {
    if (!initialized) return;
    void load();
  }, [initialized, load]);

  const openAdd = () => {
    setError(null);
    setSheet({ mode: 'add' });
  };

  const openEdit = (id: string) => {
    setError(null);
    setSheet({ mode: 'edit', id });
  };

  const closeSheet = () => {
    if (saving) return;
    setSheet(null);
  };

  const saveGuest = async (input: VehicleInput) => {
    if (!input.name || saving) return;
    setSaving(true);
    const current = await loadGuestVehicles();
    const next =
      sheet?.mode === 'edit'
        ? editGuestVehicle(current, sheet.id, input)
        : addGuestVehicle(current, input, createGuestVehicleId());
    if (!next || !(await storeGuestVehicles(next))) {
      setSaving(false);
      setError('Could not save that vehicle');
      return;
    }
    if (sheet?.mode !== 'edit') {
      logActivity('vehicle_add', {
        source: 'vehicles',
        metadata: { vehicle_type: input.vehicleType },
      });
    }
    setSaving(false);
    setError(null);
    setSheet(null);
    await load();
  };

  const save = async (input: { name: string; vehicleType: VehicleType; plate: string }) => {
    if (!input.name || saving) return;
    setSaving(true);
    const { data, error: rpcError } = await supabase.rpc('upsert_vehicle', {
      p_nickname: input.name,
      p_vehicle_type: input.vehicleType,
      p_plate: input.plate || null,
      p_is_default: vehicles.length === 0,
    });
    setSaving(false);
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
      return;
    }
    logActivity('vehicle_add', {
      source: 'vehicles',
      metadata: { vehicle_type: input.vehicleType },
    });
    setError(null);
    setSheet(null);
    await load();
  };

  const makeCurrent = async (id: string) => {
    const chosen = vehicles.find((row) => row.id === id);
    if (!user) {
      const next = markGuestVehicleCurrent(await loadGuestVehicles(), id);
      if (!(await storeGuestVehicles(next))) {
        setError('Could not mark that vehicle current');
        return;
      }
      logActivity('vehicle_select', {
        source: 'vehicles',
        metadata: chosen?.vehicle_type ? { vehicle_type: chosen.vehicle_type } : {},
      });
      setError(null);
      await load();
      return;
    }
    const { data, error: rpcError } = await supabase.rpc('set_default_vehicle', {
      p_vehicle_id: id,
    });
    if (rpcError || data?.error) {
      setError(rpcError?.message || 'Could not mark that vehicle current');
      return;
    }
    logActivity('vehicle_select', {
      source: 'vehicles',
      metadata: chosen?.vehicle_type ? { vehicle_type: chosen.vehicle_type } : {},
    });
    setError(null);
    await load();
  };

  const askDelete = (vehicle: { id: string; nickname: string; is_default?: boolean | null }) => {
    const others = vehicles.filter((row) => row.id !== vehicle.id);
    const choice = currentVehicleDelete(!!vehicle.is_default, others.length);
    if (choice === 'keep') {
      Alert.alert('Current vehicle', KEEP_CURRENT);
      return;
    }
    setPendingDelete({
      kind: choice === 'choose' ? 'choose' : 'delete',
      id: vehicle.id,
      name: vehicle.nickname,
    });
  };

  const removeVehicle = async (id: string) => {
    if (!user) {
      setDeleting(true);
      const next = removeGuestVehicle(await loadGuestVehicles(), id);
      if (next === 'keep') {
        setDeleting(false);
        setPendingDelete(null);
        Alert.alert('Current vehicle', KEEP_CURRENT);
        return;
      }
      if (!(await storeGuestVehicles(next))) {
        setDeleting(false);
        setPendingDelete(null);
        setError('Could not delete that vehicle');
        return;
      }
      setDeleting(false);
      setPendingDelete(null);
      setError(null);
      showToast('Vehicle deleted', 'success');
      await load();
      return;
    }
    setDeleting(true);
    const { data, error: rpcError } = await supabase.rpc('delete_vehicle', { p_vehicle_id: id });
    setDeleting(false);
    if (data?.error === 'choose_current') {
      const name = vehicles.find((row) => row.id === id)?.nickname ?? 'this vehicle';
      setPendingDelete({ kind: 'choose', id, name });
      return;
    }
    if (data?.error === 'keep_current') {
      setPendingDelete(null);
      Alert.alert('Current vehicle', KEEP_CURRENT);
      return;
    }
    setPendingDelete(null);
    if (rpcError || data?.error) {
      setError(rpcError?.message || 'Could not delete that vehicle');
      return;
    }
    setError(null);
    showToast('Vehicle deleted', 'success');
    await load();
  };

  const chooseCurrentAndDelete = async (nextId: string) => {
    if (!pendingDelete) return;
    if (!user) {
      setDeleting(true);
      const marked = markGuestVehicleCurrent(await loadGuestVehicles(), nextId);
      if (!(await storeGuestVehicles(marked))) {
        setDeleting(false);
        setError('Could not mark that vehicle current');
        return;
      }
      setDeleting(false);
      await removeVehicle(pendingDelete.id);
      return;
    }
    setDeleting(true);
    const marked = await supabase.rpc('set_default_vehicle', { p_vehicle_id: nextId });
    if (marked.error || marked.data?.error) {
      setDeleting(false);
      setError(marked.error?.message || 'Could not mark that vehicle current');
      return;
    }
    await removeVehicle(pendingDelete.id);
  };

  if (loading) {
    return (
      <View style={styles.container} testID="vehicles-loading">
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={bottomInset} testID="vehicles-ready">
      {vehicles.map((v) => (
        <View key={v.id} style={styles.card} testID={`vehicle-row-${v.nickname}`}>
          <View style={styles.titleRow}>
            <MaterialCommunityIcons
              name={vehicleTypeIcon(String(v.vehicle_type ?? ''))}
              size={22}
              color={theme.colors.text.primary}
            />
            <Text style={styles.rowTitle}>{v.nickname}</Text>
            {!user ? (
              <Pressable
                onPress={() => openEdit(v.id)}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${v.nickname}`}
                hitSlop={8}
                testID={`vehicle-edit-${v.nickname}`}
              >
                <Ionicons name="pencil" size={20} color={theme.colors.primary} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => askDelete(v)}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${v.nickname}`}
              hitSlop={8}
              testID={`vehicle-delete-${v.nickname}`}
            >
              <Ionicons name="trash-outline" size={22} color={theme.colors.danger} />
            </Pressable>
          </View>
          <Text style={styles.meta}>
            {v.vehicle_type}
            {v.plate ? ` · ${v.plate}` : ''}
          </Text>
          {v.is_default ? (
            <Text style={styles.current} testID={`vehicle-current-${v.nickname}`}>
              (current vehicle)
            </Text>
          ) : null}
          {!v.is_default ? (
            <Button
              title="Mark as current"
              size="small"
              variant="outline"
              onPress={() => makeCurrent(v.id)}
              testID={`vehicle-make-current-${v.nickname}`}
            />
          ) : null}
        </View>
      ))}

      <Button
        title="New vehicle"
        icon="add"
        onPress={openAdd}
        style={styles.addButton}
        testID="vehicle-add-open"
      />

      {error && !sheet ? <Text style={styles.error}>{error}</Text> : null}

      <VehicleDetailsSheet
        visible={sheet != null}
        title={sheet?.mode === 'edit' ? 'Edit vehicle' : 'Add vehicle'}
        initialName={
          sheet?.mode === 'edit'
            ? String(vehicles.find((row) => row.id === sheet.id)?.nickname ?? '')
            : nextVehicleName(vehicles.map((row) => String(row.nickname ?? '')))
        }
        initialPlate={
          sheet?.mode === 'edit'
            ? String(vehicles.find((row) => row.id === sheet.id)?.plate ?? '')
            : ''
        }
        initialVehicleType={
          sheet?.mode === 'edit' &&
          isVehicleType(vehicles.find((row) => row.id === sheet.id)?.vehicle_type)
            ? vehicles.find((row) => row.id === sheet.id)?.vehicle_type
            : 'car'
        }
        saving={saving}
        error={sheet ? error : null}
        onClose={closeSheet}
        onSave={(input) => {
          if (!isVehicleType(input.vehicleType)) return;
          if (!user) {
            void saveGuest(input);
            return;
          }
          void save(input);
        }}
        testID={sheet?.mode === 'edit' ? 'vehicle-edit-sheet' : 'vehicle-add-sheet'}
      />

      <Modal
        visible={pendingDelete?.kind === 'delete'}
        transparent
        animationType="fade"
        onRequestClose={() => !deleting && setPendingDelete(null)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog} testID="vehicle-delete-dialog">
            <Text style={styles.dialogTitle}>Delete '{pendingDelete?.name}'?</Text>
            <Text style={styles.dialogBody}>
              This removes it from your saved vehicles. A reservation that already used it keeps
              its plate and vehicle type.
            </Text>
            <Button
              title="Delete"
              variant="danger"
              onPress={() => pendingDelete && removeVehicle(pendingDelete.id)}
              disabled={deleting}
              testID="vehicle-delete-confirm"
            />
            <Pressable
              onPress={() => setPendingDelete(null)}
              disabled={deleting}
              style={styles.cancel}
              testID="vehicle-delete-cancel"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={pendingDelete?.kind === 'choose'}
        transparent
        animationType="fade"
        onRequestClose={() => !deleting && setPendingDelete(null)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog} testID="vehicle-choose-current">
            <Text style={styles.dialogTitle}>Choose a current vehicle</Text>
            <Text style={styles.dialogBody}>
              Delete '{pendingDelete?.name}' after you choose which vehicle becomes current.
            </Text>
            {vehicles
              .filter((row) => row.id !== pendingDelete?.id)
              .map((row) => (
                <Button
                  key={row.id}
                  title={row.nickname}
                  variant="outline"
                  onPress={() => chooseCurrentAndDelete(row.id)}
                  disabled={deleting}
                  testID={`vehicle-choose-${row.nickname}`}
                />
              ))}
            <Pressable
              onPress={() => setPendingDelete(null)}
              disabled={deleting}
              style={styles.cancel}
              testID="vehicle-choose-cancel"
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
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
  addButton: { alignSelf: 'center', marginTop: theme.spacing.sm },
  meta: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.sm,
  },
  card: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.sm,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  rowTitle: { ...theme.typography.body, fontWeight: '600', flex: 1 },
  current: { fontWeight: '600', color: theme.colors.primary },
  error: { color: theme.colors.danger, marginTop: theme.spacing.md },
  dialogBackdrop: {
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
});
