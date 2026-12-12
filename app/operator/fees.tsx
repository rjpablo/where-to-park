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
import { useLocalSearchParams } from 'expo-router';
import { Button } from '../../src/components/Button';
import { supabase } from '../../src/lib/supabase';
import { firstParam } from '../../src/lib/params';
import { showToast } from '../../src/stores/toastStore';
import { formatPeso } from '../../src/utils/formatters';
import { theme } from '../../src/lib/theme';
import { useBottomInset } from '../../src/hooks/useBottomInset';

export default function FeePresetsScreen() {
  // Edge-to-edge: the content ends just above the navigation bar (one inset).
  const bottomInset = useBottomInset(theme.spacing.lg);
  const params = useLocalSearchParams<{
    locationId?: string | string[];
    operatorId?: string | string[];
  }>();
  const locationId = firstParam(params.locationId);
  const [operatorId, setOperatorId] = React.useState(firstParam(params.operatorId) || '');
  const [presets, setPresets] = React.useState<any[]>([]);
  const [sessions, setSessions] = React.useState<any[]>([]);
  const [name, setName] = React.useState('Overnight parking');
  const [amount, setAmount] = React.useState('200');
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [formOpen, setFormOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [locationName, setLocationName] = React.useState('Listing');

  const load = React.useCallback(async () => {
    setError(null);
    if (!locationId) {
      setError('Pick a listing from My listings');
      setLoading(false);
      return;
    }
    try {
      let opId = operatorId;
      if (!opId) {
        const { data: loc } = await supabase
          .from('locations')
          .select('operator_id, name')
          .eq('id', locationId)
          .single();
        opId = loc?.operator_id || '';
        if (loc?.name) setLocationName(loc.name);
        setOperatorId(opId);
      } else {
        const { data: loc } = await supabase
          .from('locations')
          .select('name')
          .eq('id', locationId)
          .single();
        if (loc?.name) setLocationName(loc.name);
      }
      const [{ data: presetRows, error: pErr }, { data: sessionRows, error: sErr }] =
        await Promise.all([
          supabase.from('fee_presets').select('*').eq('operator_id', opId).order('name'),
          supabase
            .from('parking_sessions')
            .select('id, plate, status, folios(id, folio_charges(amount, type, description))')
            .eq('location_id', locationId)
            .in('status', ['active', 'overdue']),
        ]);
      if (pErr) throw pErr;
      if (sErr) throw sErr;
      setPresets(presetRows || []);
      setSessions(sessionRows || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load fee presets');
    } finally {
      setLoading(false);
    }
  }, [locationId, operatorId]);

  React.useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setEditingId(null);
    setName('Overnight parking');
    setAmount('200');
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (preset: { id: string; name: string; amount: number }) => {
    setEditingId(preset.id);
    setName(preset.name);
    setAmount(String(preset.amount));
    setError(null);
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setEditingId(null);
  };

  const save = async () => {
    if (saving || !name.trim()) return;
    setSaving(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('upsert_fee_preset', {
      p_operator_id: operatorId,
      p_name: name.trim(),
      p_amount: Number(amount),
      p_preset_id: editingId,
      p_location_id: locationId,
    });
    setSaving(false);
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
      return;
    }
    showToast(editingId ? 'Preset updated' : 'Preset created', 'success');
    setFormOpen(false);
    setEditingId(null);
    await load();
  };

  const remove = async (id: string) => {
    const { data, error: rpcError } = await supabase.rpc('delete_fee_preset', { p_preset_id: id });
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
      return;
    }
    showToast('Preset deleted', 'success');
    await load();
  };

  const apply = async (sessionId: string, preset: any) => {
    const { data, error: rpcError } = await supabase.rpc('apply_fee_preset', {
      p_session_id: sessionId,
      p_preset_id: preset.id,
    });
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
      return;
    }
    showToast(`Applied ${preset.name} ${formatPeso(data.amount)}`, 'success');
    await load();
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]} testID="fees-loading">
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={bottomInset} testID="fees-ready">
      <View style={styles.head}>
        <Text style={styles.subtitle}>{locationName}</Text>
        <Button title="+ New preset" onPress={openNew} testID="preset-add-open" />
      </View>

      {presets.map((preset) => (
        <View key={preset.id} style={styles.card} testID={`preset-row-${preset.name}`}>
          <Text style={styles.rowTitle}>
            {preset.name} · {formatPeso(preset.amount)}
          </Text>
          <View style={styles.row}>
            <Button
              title="Edit"
              size="small"
              variant="outline"
              onPress={() => openEdit(preset)}
              testID={`preset-edit-${preset.name}`}
            />
            <Button
              title="Delete"
              size="small"
              variant="danger"
              onPress={() => remove(preset.id)}
            />
          </View>
        </View>
      ))}

      <Text style={styles.heading}>Apply to a session ledger</Text>
      {sessions.length === 0 ? <Text style={styles.meta}>No active sessions</Text> : null}
      {sessions.map((session) => {
        const folio = Array.isArray(session.folios) ? session.folios[0] : session.folios;
        const charges = folio?.folio_charges || [];
        const total = charges.reduce((sum: number, c: any) => sum + Number(c.amount || 0), 0);
        return (
          <View key={session.id} style={styles.card} testID={`fee-session-${session.plate}`}>
            <Text style={styles.rowTitle}>{session.plate}</Text>
            <Text style={styles.meta}>Charges {formatPeso(total)}</Text>
            {presets.map((preset) => (
              <Button
                key={preset.id}
                title={`Apply ${preset.name} ${formatPeso(preset.amount)}`}
                size="small"
                onPress={() => apply(session.id, preset)}
                testID={`apply-${preset.name}-${session.plate}`}
                style={{ marginTop: theme.spacing.sm }}
              />
            ))}
          </View>
        );
      })}

      {error && !formOpen ? (
        <Text style={styles.error} testID="fees-error">
          {error}
        </Text>
      ) : null}

      <Modal visible={formOpen} transparent animationType="slide" onRequestClose={closeForm}>
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.backdropTap}
            onPress={closeForm}
            accessibilityLabel="Close preset form"
          />
          <View style={[styles.sheet, bottomInset]} testID="preset-form-sheet">
            <View style={styles.sheetTitleRow}>
              <Text style={styles.sheetHeading}>{editingId ? 'Edit preset' : 'New preset'}</Text>
              <TouchableOpacity
                onPress={closeForm}
                disabled={saving}
                accessibilityRole="button"
                testID="preset-form-close"
              >
                <Text style={styles.close}>Close</Text>
              </TouchableOpacity>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Name</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                testID="preset-name"
              />
              <Text style={styles.label}>Amount (₱)</Text>
              <TextInput
                style={styles.input}
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                testID="preset-amount"
              />
              {error ? (
                <Text style={styles.error} testID="fees-error">
                  {error}
                </Text>
              ) : null}
              <Button
                title={editingId ? 'Save preset' : 'Create preset'}
                onPress={save}
                loading={saving}
                disabled={!name.trim()}
                testID="preset-save"
              />
            </ScrollView>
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
  heading: { ...theme.typography.h3, marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm },
  label: { ...theme.typography.bodySmall, fontWeight: '600', marginTop: theme.spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    marginBottom: theme.spacing.sm,
  },
  card: {
    padding: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.md,
    marginBottom: theme.spacing.sm,
  },
  row: { flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  rowTitle: { ...theme.typography.body, fontWeight: '600' },
  meta: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.xs,
  },
  error: { ...theme.typography.body, color: theme.colors.danger, marginTop: theme.spacing.md },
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
