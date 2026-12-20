import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import {
  parseBackendEnvironment,
  showsProductionBackendWarning,
} from '../lib/backendEnvironment';
import { supabase } from '../lib/supabase';
import { theme } from '../lib/theme';

/** Height of the warning directly under the header. */
export const BACKEND_WARNING_HEIGHT = 32;

export const BACKEND_WARNING_MESSAGE = 'This build is connected to production';

function buildProfile(): string | null {
  const profile = Constants.expoConfig?.extra?.buildProfile;
  return typeof profile === 'string' ? profile : null;
}

/** True once a non-production build has confirmed it is not on staging. */
export function useBackendEnvironmentWarning(): boolean {
  const [warn, setWarn] = React.useState(false);

  React.useEffect(() => {
    if (!showsProductionBackendWarning(__DEV__, buildProfile(), 'production')) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase.rpc('get_backend_environment');
      if (cancelled) return;
      const environment = error ? 'production' : parseBackendEnvironment(data);
      setWarn(showsProductionBackendWarning(__DEV__, buildProfile(), environment));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return warn;
}

/** Fixed warning directly under the header. The screen body is padded by the same height. */
export function BackendEnvironmentRibbon({ visible, top }: { visible: boolean; top: number }) {
  if (!visible) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.ribbon, { top, height: BACKEND_WARNING_HEIGHT }]}
      testID="backend-environment-warning"
    >
      <Text style={styles.text}>{BACKEND_WARNING_MESSAGE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  ribbon: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.warning,
    paddingHorizontal: theme.spacing.md,
  },
  text: {
    ...theme.typography.caption,
    fontWeight: '600',
    color: theme.colors.text.primary,
  },
});
