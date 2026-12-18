import React from 'react';
import { AppState, Image, Linking, Modal, Platform, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Button } from './Button';
import { supabase } from '../lib/supabase';
import { theme } from '../lib/theme';
import { updateRequired } from '../lib/appVersion';
import { PLAY_STORE_LISTING } from '../lib/openInApp';

const FETCH_TIMEOUT_MS = 8000;
/** Don't re-check on every quick app switch. */
const RECHECK_MIN_INTERVAL_MS = 30_000;

/**
 * PAD-35: forced update. On native (Android; iOS shares this path) the app reads the
 * admin's minimum version name (get_min_app_version, migration 0119) at startup and
 * whenever it returns to the foreground. When a minimum is set and this build's version
 * name (app.json version) is older, a full-screen "Update required" covers the app with
 * an Update button that opens the Play Store listing. It cannot be dismissed, and Back
 * does nothing while it shows.
 *
 * No minimum set, an invalid value, or a failed / offline request never blocks. The web
 * always loads the latest deploy, so it skips the check entirely. Development builds
 * run the same check, so it can be tested there; the dev client then shows this screen
 * too if its version is below the minimum.
 */
export function ForceUpdateGate() {
  const [blocked, setBlocked] = React.useState(false);
  const [minVersion, setMinVersion] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (Platform.OS === 'web') return;
    let cancelled = false;
    let inFlight = false;
    let lastCheck = 0;
    const installedVersion = Constants.expoConfig?.version ?? null;

    const check = async () => {
      if (inFlight) return;
      inFlight = true;
      lastCheck = Date.now();
      try {
        const result = await Promise.race([
          supabase.rpc('get_min_app_version'),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('min app version timeout')), FETCH_TIMEOUT_MS)
          ),
        ]);
        if (cancelled) return;
        if (result.error) {
          // Offline or server error: do not lock anyone out.
          setBlocked(false);
          return;
        }
        const min = typeof result.data === 'string' ? result.data : null;
        setMinVersion(min);
        setBlocked(updateRequired({ platform: Platform.OS, installedVersion, minVersion: min }));
      } catch {
        if (!cancelled) setBlocked(false);
      } finally {
        inFlight = false;
      }
    };

    void check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastCheck >= RECHECK_MIN_INTERVAL_MS) void check();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  if (Platform.OS === 'web' || !blocked) return null;

  const openStore = () => {
    Linking.openURL(PLAY_STORE_LISTING).catch(() => {});
  };

  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      // Android Back: swallow it so the screen cannot be dismissed.
      onRequestClose={() => {}}
      testID="force-update-modal"
    >
      <View style={styles.container} accessibilityViewIsModal testID="force-update-screen">
        <Image source={require('../../assets/icon.png')} style={styles.icon} resizeMode="contain" />
        <Text style={styles.title}>Update required</Text>
        <Text style={styles.body}>
          This version of Parkaboo is no longer supported. Please update to the latest version to
          keep using the app.
        </Text>
        <Text style={styles.meta}>
          Installed: {Constants.expoConfig?.version ?? 'unknown'}
          {minVersion ? `  ·  Required: ${minVersion} or newer` : ''}
        </Text>
        <Button
          title="Update"
          onPress={openStore}
          size="large"
          style={styles.button}
          testID="force-update-button"
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.background,
  },
  icon: { width: 96, height: 96, marginBottom: theme.spacing.lg, borderRadius: 20 },
  title: {
    ...theme.typography.h2,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing.sm,
  },
  body: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginBottom: theme.spacing.md,
  },
  meta: {
    ...theme.typography.caption,
    color: theme.colors.text.tertiary,
    marginBottom: theme.spacing.lg,
  },
  button: { minWidth: 200 },
});
