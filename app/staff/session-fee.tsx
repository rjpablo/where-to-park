import React from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { supabase } from '../../src/lib/supabase';
import { firstParam } from '../../src/lib/params';
import { showToast } from '../../src/stores/toastStore';
import { theme } from '../../src/lib/theme';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import { formatPeso } from '../../src/utils/formatters';
import { canEditSession, presetsForLocation, walkInErrorMessage } from '../../src/lib/walkIn';

// Add fee (rj t132u, t253u PAD-10, t257u PAD-13): tap a saved fee to add it, or + for a custom fee in a sheet.
// Saving returns to the Session page, which reloads, and shows an 'Added' toast.
export default function SessionFeeScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const sp = useLocalSearchParams<{
    id?: string | string[];
    locationId?: string | string[];
    from?: string | string[];
  }>();
  const id = firstParam(sp.id);
  const from = firstParam(sp.from);
  const [s, setS] = React.useState<any>(null);
  const [presets, setPresets] = React.useState<any[]>([]);
  const [customOpen, setCustomOpen] = React.useState(false);
  const [customName, setCustomName] = React.useState('');
  const [customAmount, setCustomAmount] = React.useState('');
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [addingId, setAddingId] = React.useState<string | null>(null);
  // Guards a double tap: setState is too late for a second press in the same tick.
  const savingRef = React.useRef(false);

  React.useEffect(() => {
    if (!id) return;
    (async () => {
      const { data, error: e } = await supabase.rpc('session_details', { p_session_id: id });
      if (e || data?.error) {
        setLoadError(e?.message || walkInErrorMessage(data?.error));
        return;
      }
      const { data: fp } = await supabase
        .from('fee_presets')
        .select('*')
        .eq('active', true)
        .order('name');
      setPresets(presetsForLocation(fp, data.session.location_id));
      setS(data.session);
    })();
  }, [id]);

  const beginSave = () => {
    if (savingRef.current) return false;
    savingRef.current = true;
    setSaving(true);
    return true;
  };

  const endSave = () => {
    savingRef.current = false;
    setSaving(false);
    setAddingId(null);
  };

  const goBack = () => {
    router.dismissTo({
      pathname: '/staff/session',
      params: {
        id: id!,
        locationId: s.location_id,
        ...(from ? { from } : {}),
      },
    });
  };

  const openCustom = () => {
    if (savingRef.current) return;
    setError(null);
    setCustomName('');
    setCustomAmount('');
    setCustomOpen(true);
  };

  const closeCustom = () => {
    if (savingRef.current) return;
    setCustomOpen(false);
    setError(null);
  };

  const addCustom = async () => {
    const name = customName.trim();
    const amount = Number(customAmount);
    if (!name) return setError('Enter a name for this fee.');
    if (!customAmount.trim() || !Number.isFinite(amount) || amount <= 0) {
      return setError('Enter an amount more than ₱0');
    }
    if (!beginSave()) return;
    setError(null);
    try {
      const { data, error: e } = await supabase.rpc('add_session_fee', {
        p_session_id: id,
        p_description: name,
        p_amount: amount,
      });
      if (e || data?.error) {
        setError(e?.message || walkInErrorMessage(data?.error));
        return;
      }
      setCustomOpen(false);
      showToast(`Added ${name} ${formatPeso(data.amount)}`, 'success');
      goBack();
    } finally {
      endSave();
    }
  };

  const addPreset = async (preset: { id: string; name: string; amount: number }) => {
    if (!beginSave()) return;
    setAddingId(preset.id);
    setError(null);
    try {
      const { data, error: e } = await supabase.rpc('apply_fee_preset', {
        p_session_id: id,
        p_preset_id: preset.id,
      });
      if (e || data?.error) {
        setError(e?.message || walkInErrorMessage(data?.error));
        return;
      }
      showToast(`Added ${preset.name} ${formatPeso(data.amount)}`, 'success');
      goBack();
    } finally {
      endSave();
    }
  };

  if (!s) {
    return (
      <View style={[styles.container, styles.centered]} testID="session-fee-loading">
        {loadError ? (
          <Text style={styles.error} testID="session-fee-error">
            {loadError}
          </Text>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }

  const canAdd = canEditSession(s) && !(s.reservation && s.approval_status === 'pending');

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, bottomInset]}
      testID="session-fee-ready"
    >
      <Text style={styles.title}>
        {s.plate} · {s.location_name}
      </Text>
      {!canEditSession(s) ? (
        <Text style={styles.meta} testID="session-fee-closed">
          This session has ended, so fees can no longer be added.
        </Text>
      ) : s.reservation && s.approval_status === 'pending' ? (
        <Text style={styles.meta} testID="session-fee-closed">
          Approve the reservation before adding a fee.
        </Text>
      ) : (
        <>
          <View style={styles.labelRow}>
            <Text style={styles.label}>Saved fee</Text>
            <TouchableOpacity
              style={styles.addButton}
              onPress={openCustom}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Add custom fee"
              testID="fee-custom-open"
            >
              <Text style={styles.addButtonText}>+</Text>
            </TouchableOpacity>
          </View>
          {presets.length === 0 ? (
            <Text style={styles.meta} testID="session-fee-none">
              No saved fees yet. Tap + to add a fee.
            </Text>
          ) : (
            presets.map((p) => {
              const on = addingId === p.id;
              return (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => addPreset(p)}
                  disabled={saving}
                  style={[styles.option, on && styles.optionOn, saving && !on && styles.optionOff]}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${p.name} ${formatPeso(p.amount)}`}
                  accessibilityState={{ disabled: saving, busy: on }}
                  testID={`fee-option-${p.name}`}
                >
                  <Text style={[styles.optionText, on && styles.optionTextOn]}>{p.name}</Text>
                  <Text style={[styles.optionText, on && styles.optionTextOn]}>
                    {formatPeso(p.amount)}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
          {error && !customOpen ? (
            <Text style={styles.error} testID="fee-error">
              {error}
            </Text>
          ) : null}
        </>
      )}

      {canAdd ? (
        <Modal visible={customOpen} transparent animationType="slide" onRequestClose={closeCustom}>
          <View style={styles.backdrop}>
            <TouchableOpacity
              style={styles.backdropTap}
              onPress={closeCustom}
              accessibilityLabel="Close custom fee"
            />
            <View style={styles.sheet} testID="fee-custom-sheet">
              <View style={styles.sheetTitleRow}>
                <Text style={styles.sheetHeading}>Add custom fee</Text>
                <TouchableOpacity
                  onPress={closeCustom}
                  disabled={saving}
                  accessibilityRole="button"
                  testID="fee-custom-close"
                >
                  <Text style={styles.close}>Close</Text>
                </TouchableOpacity>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled">
                <Text style={styles.sheetLabel}>Name</Text>
                <TextInput
                  style={styles.input}
                  value={customName}
                  onChangeText={setCustomName}
                  placeholder="Name, e.g. Overnight"
                  testID="fee-custom-name"
                />
                <Text style={styles.sheetLabel}>Amount</Text>
                <TextInput
                  style={styles.input}
                  value={customAmount}
                  onChangeText={setCustomAmount}
                  placeholder="Amount"
                  keyboardType="decimal-pad"
                  testID="fee-custom-amount"
                />
                {error ? (
                  <Text style={styles.error} testID="fee-error">
                    {error}
                  </Text>
                ) : null}
                <Button
                  title="Add custom fee"
                  onPress={addCustom}
                  loading={saving}
                  testID="fee-custom-submit"
                  style={{ marginTop: theme.spacing.md }}
                />
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: theme.spacing.lg },
  centered: { alignItems: 'center', justifyContent: 'center', padding: theme.spacing.lg },
  title: { ...theme.typography.h3 },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
    marginBottom: 4,
  },
  label: { ...theme.typography.body, fontWeight: '600', flex: 1 },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...theme.shadows.md,
  },
  addButtonText: { color: '#fff', fontSize: 28, lineHeight: 30, fontWeight: '700' },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    marginTop: theme.spacing.sm,
    backgroundColor: theme.colors.background,
    ...theme.typography.body,
  },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: theme.spacing.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    marginTop: theme.spacing.sm,
  },
  optionOn: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  optionOff: { opacity: 0.5 },
  optionText: { ...theme.typography.body },
  optionTextOn: { color: '#fff', fontWeight: '600' },
  meta: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    marginTop: theme.spacing.md,
  },
  error: { ...theme.typography.body, color: theme.colors.danger, marginTop: theme.spacing.sm },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: {
    maxHeight: '85%',
    padding: theme.spacing.md,
    paddingBottom: theme.spacing.xl,
    backgroundColor: theme.colors.background,
    borderTopLeftRadius: theme.borderRadius.lg,
    borderTopRightRadius: theme.borderRadius.lg,
  },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  sheetHeading: { ...theme.typography.h3, flex: 1 },
  sheetLabel: {
    ...theme.typography.body,
    fontWeight: '600',
    marginTop: theme.spacing.md,
  },
  close: { ...theme.typography.body, color: theme.colors.primary, fontWeight: '600' },
});
