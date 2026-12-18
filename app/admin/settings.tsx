import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button } from '../../src/components/Button';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import { parseSearchCapKm, searchCapKm } from '../../src/lib/distance';
import { parseMinAppVersion, parseMinAppVersionInput } from '../../src/lib/appVersion';
import { supabase } from '../../src/lib/supabase';
import { theme } from '../../src/lib/theme';
import { showToast } from '../../src/stores/toastStore';
import { useAuthStore } from '../../src/stores/authStore';

/**
 * Admin › System Settings. The search radius cap: guests read it through
 * get_search_radius_cap; saving goes through admin_set_search_radius_cap, which refuses
 * anyone who is not an admin. PAD-35: the minimum app version (get_min_app_version /
 * admin_set_min_app_version); empty means no minimum and the update check is skipped.
 */
export default function AdminSettingsScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const user = useAuthStore((s) => s.user);
  const [km, setKm] = useState('50');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [minVersion, setMinVersion] = useState('');
  const [savedMinVersion, setSavedMinVersion] = useState<string | null>(null);
  const [minLoading, setMinLoading] = useState(true);
  const [minSaving, setMinSaving] = useState(false);
  const [minError, setMinError] = useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('get_search_radius_cap');
    if (rpcError || data == null) {
      setError(rpcError?.message || 'Could not load settings');
    } else {
      setKm(String(searchCapKm(Number(data))));
    }
    setLoading(false);
  }, []);

  const loadMinVersion = React.useCallback(async () => {
    setMinLoading(true);
    setMinError(null);
    const { data, error: rpcError } = await supabase.rpc('get_min_app_version');
    if (rpcError) {
      setMinError(rpcError.message || 'Could not load the minimum app version');
    } else {
      const current = parseMinAppVersion(data);
      setSavedMinVersion(current);
      setMinVersion(current ?? '');
    }
    setMinLoading(false);
  }, []);

  const saveMinVersion = async (raw: string) => {
    const parsed = parseMinAppVersionInput(raw);
    if ('error' in parsed) {
      setMinError(parsed.error);
      return;
    }
    setMinSaving(true);
    setMinError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_set_min_app_version', {
      p_version: parsed.version,
    });
    if (rpcError || data?.error) {
      setMinError(rpcError?.message || String(data?.error));
    } else {
      const stored = parseMinAppVersion(data?.min_app_version);
      setSavedMinVersion(stored);
      setMinVersion(stored ?? '');
      showToast(stored ? 'Saved' : 'Minimum app version cleared', 'success');
    }
    setMinSaving(false);
  };

  useFocusEffect(
    React.useCallback(() => {
      if (user?.is_admin) {
        void load();
        void loadMinVersion();
      }
    }, [load, loadMinVersion, user?.is_admin])
  );

  const save = async () => {
    const parsed = parseSearchCapKm(km);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    setSaving(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_set_search_radius_cap', {
      p_km: parsed.km,
    });
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
    } else {
      setKm(String(parsed.km));
      showToast('Saved', 'success');
    }
    setSaving(false);
  };

  if (!user?.is_admin) {
    return (
      <View style={styles.container} testID="settings-admin-denied">
        <Text style={styles.meta}>Admins only</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      testID={loading ? 'settings-admin-loading' : 'settings-admin-ready'}
    >
      <Text style={styles.intro}>
        A parking search never looks farther than this. When the map covers a wider area, the driver
        is told the search was limited to this distance.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Text style={styles.label}>Search radius limit (km)</Text>
      <TextInput
        value={km}
        onChangeText={(value) => {
          setKm(value);
        }}
        keyboardType="number-pad"
        editable={!loading && !saving}
        style={styles.input}
        accessibilityLabel="Search radius limit in kilometres"
        testID="settings-search-cap"
      />
      <Text style={styles.meta}>A whole number from 1 to 500. The default is 50.</Text>
      <Button
        title="Save"
        onPress={() => void save()}
        loading={saving}
        disabled={loading}
        testID="settings-search-cap-save"
      />

      <View style={styles.divider} />
      <Text style={styles.sectionTitle}>Minimum app version</Text>
      <Text style={styles.intro}>
        Android builds whose version name is older than this show an "Update required" screen with a
        link to the Play Store. Leave it empty to skip the check, so nobody is asked to update. The
        website is never affected.
      </Text>
      <Text style={styles.meta} testID="settings-min-version-current">
        {minLoading
          ? 'Loading…'
          : savedMinVersion
            ? `Currently set to ${savedMinVersion}.`
            : 'No minimum is set, so the update check is skipped.'}
      </Text>
      {minError ? <Text style={styles.error}>{minError}</Text> : null}
      <Text style={styles.label}>Minimum version</Text>
      <TextInput
        value={minVersion}
        onChangeText={(value) => {
          setMinVersion(value);
        }}
        placeholder="e.g. 1.1.5"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="numbers-and-punctuation"
        editable={!minLoading && !minSaving}
        style={styles.input}
        accessibilityLabel="Minimum app version"
        testID="settings-min-version"
      />
      <Text style={styles.meta}>
        A version name like 1.1.5. Only builds that already include this check can be forced to
        update; older builds ignore it.
      </Text>
      <View style={styles.row}>
        <Button
          title="Save"
          onPress={() => void saveMinVersion(minVersion)}
          loading={minSaving}
          disabled={minLoading}
          style={styles.rowButton}
          testID="settings-min-version-save"
        />
        <Button
          title="Clear"
          variant="outline"
          onPress={() => void saveMinVersion('')}
          disabled={minLoading || minSaving || (!savedMinVersion && minVersion.trim() === '')}
          style={styles.rowButton}
          testID="settings-min-version-clear"
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: theme.spacing.lg, backgroundColor: theme.colors.background },
  intro: {
    ...theme.typography.bodySmall,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.md,
  },
  label: { ...theme.typography.body, fontWeight: '600', marginBottom: theme.spacing.sm },
  input: {
    ...theme.typography.body,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
  },
  meta: {
    ...theme.typography.caption,
    color: theme.colors.text.tertiary,
    marginBottom: theme.spacing.md,
  },
  divider: {
    height: 1,
    backgroundColor: theme.colors.border,
    marginVertical: theme.spacing.lg,
  },
  sectionTitle: { ...theme.typography.body, fontWeight: '700', marginBottom: theme.spacing.sm },
  row: { flexDirection: 'row', gap: theme.spacing.sm },
  rowButton: { flex: 1 },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginBottom: theme.spacing.sm,
  },
});
