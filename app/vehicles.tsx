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
import { Button } from '../src/components/Button';
import { supabase } from '../src/lib/supabase';
import { useAuthStore } from '../src/stores/authStore';
import { showToast } from '../src/stores/toastStore';
import { theme } from '../src/lib/theme';
import { useBottomInset } from '../src/hooks/useBottomInset';

const TYPES = ['car', 'suv', 'van', 'motorcycle', 'truck'] as const;

export default function VehiclesScreen() {
  // Edge-to-edge: the content ends just above the navigation bar (one inset).
  const bottomInset = useBottomInset(theme.spacing.lg);
  const { user, initialize } = useAuthStore();
  const [vehicles, setVehicles] = React.useState<any[]>([]);
  const [nickname, setNickname] = React.useState('My car');
  const [plate, setPlate] = React.useState('');
  const [type, setType] = React.useState<(typeof TYPES)[number]>('car');
  const [adding, setAdding] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [pendingDelete, setPendingDelete] = React.useState<{ id: string; name: string } | null>(
    null
  );
  const [deleting, setDeleting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  const load = React.useCallback(async () => {
    const { data, error: fetchError } = await supabase
      .from('vehicles')
      .select('*')
      .is('deleted_at', null)
      .order('is_default', { ascending: false });
    if (fetchError) setError(fetchError.message);
    setVehicles(data || []);
    setLoading(false);
  }, []);

  React.useEffect(() => {
    initialize();
    load();
  }, [initialize, load]);

  const openAdd = () => {
    setNickname('My car');
    setPlate('');
    setType('car');
    setError(null);
    setAdding(true);
  };

  const closeAdd = () => {
    if (saving) return;
    setAdding(false);
  };

  const save = async () => {
    if (!nickname.trim() || saving) return;
    setSaving(true);
    const { data, error: rpcError } = await supabase.rpc('upsert_vehicle', {
      p_nickname: nickname.trim(),
      p_vehicle_type: type,
      p_plate: plate.trim() || null,
      p_is_default: vehicles.length === 0,
    });
    setSaving(false);
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
      return;
    }
    setError(null);
    setAdding(false);
    await load();
  };

  const makeDefault = async (id: string) => {
    await supabase.rpc('set_default_vehicle', { p_vehicle_id: id });
    await load();
  };

  const removeVehicle = async (id: string) => {
    setDeleting(true);
    const { data, error: rpcError } = await supabase.rpc('delete_vehicle', { p_vehicle_id: id });
    setDeleting(false);
    setPendingDelete(null);
    if (rpcError || data?.error) {
      setError(rpcError?.message || 'Could not delete that vehicle');
      return;
    }
    setError(null);
    showToast('Vehicle deleted', 'success');
    await load();
  };

  if (loading) {
    return (
      <View style={styles.container} testID="vehicles-loading">
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID="vehicles-ready"
    >
      <View style={styles.head}>
        {!user ? <Text style={styles.signIn}>Sign in to save vehicles</Text> : null}
        <Button title="+ New vehicle" onPress={openAdd} testID="vehicle-add-open" />
      </View>

      {vehicles.map((v) => (
        <View key={v.id} style={styles.card} testID={`vehicle-row-${v.nickname}`}>
          <Text style={styles.rowTitle}>
            {v.nickname} {v.is_default ? '(default)' : ''}
          </Text>
          <Text style={styles.meta}>
            {v.vehicle_type}
            {v.plate ? ` · ${v.plate}` : ''}
          </Text>
          <View style={styles.actions}>
            {!v.is_default ? (
              <Button title="Make default" size="small" onPress={() => makeDefault(v.id)} />
            ) : null}
            <Button
              title="Delete"
              size="small"
              variant="outline"
              onPress={() => setPendingDelete({ id: v.id, name: v.nickname })}
              testID={`vehicle-delete-${v.nickname}`}
            />
          </View>
        </View>
      ))}

      {error && !adding ? <Text style={styles.error}>{error}</Text> : null}

      <Modal visible={adding} transparent animationType="slide" onRequestClose={closeAdd}>
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.backdropTap}
            onPress={closeAdd}
            accessibilityLabel="Close add vehicle"
          />
          <View style={[styles.sheet, bottomInset]} testID="vehicle-add-sheet">
            <View style={styles.sheetTitleRow}>
              <Text style={styles.sheetHeading}>Add vehicle</Text>
              <TouchableOpacity
                onPress={closeAdd}
                disabled={saving}
                accessibilityRole="button"
                testID="vehicle-add-close"
              >
                <Text style={styles.close}>Close</Text>
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <TextInput
                style={styles.input}
                value={nickname}
                onChangeText={setNickname}
                placeholder="Nickname"
                testID="vehicle-nickname"
              />
              <TextInput
                style={styles.input}
                value={plate}
                onChangeText={setPlate}
                placeholder="Plate"
                testID="vehicle-plate"
              />
              <View style={styles.row}>
                {TYPES.map((t) => (
                  <Button
                    key={t}
                    title={t}
                    size="small"
                    variant={type === t ? 'primary' : 'outline'}
                    onPress={() => setType(t)}
                  />
                ))}
              </View>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Button
                title="Save vehicle"
                onPress={save}
                loading={saving}
                disabled={!nickname.trim()}
                testID="vehicle-save"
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
            <TouchableOpacity
              onPress={() => setPendingDelete(null)}
              disabled={deleting}
              style={styles.cancel}
              testID="vehicle-delete-cancel"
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
  head: {
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.lg,
  },
  signIn: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    alignSelf: 'stretch',
  },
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
  rowTitle: { ...theme.typography.body, fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  error: { color: theme.colors.danger, marginTop: theme.spacing.md },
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
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.sm,
  },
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
