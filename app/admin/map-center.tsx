import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { MapPinPicker } from '../../src/components/map/MapPinPicker';
import { BAGUIO } from '../../src/components/map/style';
import type { Coordinate } from '../../src/components/map/types';
import { useBottomInset } from '../../src/hooks/useBottomInset';
import { parseDefaultMapCenter } from '../../src/lib/defaultMapCenter';
import { supabase } from '../../src/lib/supabase';
import { theme } from '../../src/lib/theme';
import { showToast } from '../../src/stores/toastStore';
import { useAuthStore } from '../../src/stores/authStore';

/**
 * Admin › System Settings › Default map center. The pin is the place Find Parking
 * opens on when location access is denied. Saving writes admin_set_default_map_center.
 */
export default function AdminMapCenterScreen() {
  const router = useRouter();
  const bottomInset = useBottomInset(theme.spacing.lg);
  const user = useAuthStore((s) => s.user);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [initial, setInitial] = useState<Coordinate | null>(null);
  const pin = useRef<Coordinate | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('get_default_map_center');
    if (rpcError) {
      setError(rpcError.message || 'Could not load the default map center');
      setLoading(false);
      return;
    }
    const center = parseDefaultMapCenter(data);
    const coordinate = center
      ? { latitude: center.lat, longitude: center.lng }
      : null;
    pin.current = coordinate;
    setInitial(coordinate);
    setLoading(false);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      if (user?.is_admin) void load();
    }, [load, user?.is_admin])
  );

  const save = async () => {
    const coordinate = pin.current ?? initial ?? BAGUIO;
    const center = parseDefaultMapCenter({
      lat: coordinate.latitude,
      lng: coordinate.longitude,
    });
    if (!center) {
      setError('Enter a latitude from -90 to 90 and a longitude from -180 to 180');
      return;
    }
    setSaving(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('admin_set_default_map_center', {
      p_lat: center.lat,
      p_lng: center.lng,
    });
    if (rpcError || data?.error) {
      setError(rpcError?.message || String(data?.error));
      setSaving(false);
      return;
    }
    showToast('Saved', 'success');
    setSaving(false);
    router.back();
  };

  if (!user?.is_admin) {
    return (
      <View style={styles.container} testID="settings-map-center-denied">
        <Text style={styles.meta}>Admins only</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={bottomInset}
      scrollEnabled={scrollEnabled}
      testID={loading ? 'settings-map-center-loading' : 'settings-map-center'}
    >
      <Text style={styles.intro}>
        Move the pin to the place Find Parking should open on when location access is denied.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {loading ? (
        <Text style={styles.meta}>Loading…</Text>
      ) : (
        <MapPinPicker
          initialCoordinate={initial ?? undefined}
          savedCoordinate={initial}
          showAddress={false}
          onCoordinateSelect={(coordinate) => {
            pin.current = coordinate;
          }}
          onMapGestureChange={(active) => setScrollEnabled(!active)}
        />
      )}
      <Button
        title="Save"
        onPress={() => void save()}
        loading={saving}
        disabled={loading}
        testID="settings-map-center-save"
      />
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
  meta: {
    ...theme.typography.caption,
    color: theme.colors.text.tertiary,
    marginBottom: theme.spacing.md,
  },
  error: {
    ...theme.typography.bodySmall,
    color: theme.colors.danger,
    marginBottom: theme.spacing.sm,
  },
});
