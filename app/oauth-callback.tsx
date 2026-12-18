import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../src/components/Button';
import { useAuthStore } from '../src/stores/authStore';
import { authDestination } from '../src/lib/authReturn';
import {
  isNativeOAuthPending,
  nativeOAuthSnapshot,
  readOAuthIntent,
  subscribeNativeOAuth,
} from '../src/lib/googleAuth';
import { nativeCallbackAction, oauthErrorMessage, parseOAuthCallback } from '../src/lib/oauthCallback';
import { theme } from '../src/lib/theme';

/**
 * Google redirects back here: https://…/oauth-callback on the web, wheretopark://oauth-callback
 * on Android. Web (and a native cold start) finish the sign-in here. When Android's
 * browser session finishes it, a failure is shown here and a success leaves this screen.
 */
export default function OAuthCallbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const completeOAuth = useAuthStore((s) => s.completeOAuth);
  const [error, setError] = React.useState<string | null>(null);
  const started = React.useRef(false);

  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    const url =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.location.href
        : `wheretopark://oauth-callback?${new URLSearchParams(
            Object.entries(params).map(([k, v]) => [k, String(Array.isArray(v) ? v[0] : v)])
          ).toString()}`;
    const returned = parseOAuthCallback(url);
    if (returned.error) {
      setError(oauthErrorMessage(returned.error, returned.errorDescription));
      return;
    }
    // Android also opens this screen while the sign-in screen's browser session
    // finishes the attempt. Waiting here used to hide that screen's error.
    const nativeBusy =
      Platform.OS !== 'web' && (isNativeOAuthPending() || nativeOAuthSnapshot().state !== 'idle');
    if (nativeBusy) {
      const apply = () => {
        const snap = nativeOAuthSnapshot();
        const action = nativeCallbackAction(snap.state, snap.message);
        if (action === 'wait') return false;
        if (typeof action === 'object') setError(action.error);
        else if (action === 'leave') {
          if (router.canGoBack()) router.back();
          else router.replace('/auth');
        } else if (router.canGoBack()) {
          // The sign-in screen underneath continues (profile step, or the return path).
          router.back();
        } else if (snap.intent === 'link') {
          router.replace('/profile?googleLinked=1' as never);
        } else if (snap.isNew) {
          router.replace('/auth?complete=1' as never);
        } else {
          router.replace(authDestination(null) as never);
        }
        return true;
      };
      if (apply()) return;
      const stop = subscribeNativeOAuth(() => {
        if (apply()) stop();
      });
      return stop;
    }
    (async () => {
      try {
        const intent = await readOAuthIntent();
        const done = await completeOAuth(url);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          // Drop the one-time code from the address bar / history.
          window.history.replaceState(null, '', '/oauth-callback');
        }
        if (intent === 'link') router.replace('/profile?googleLinked=1' as never);
        else if (done?.isNew) router.replace('/auth?complete=1' as never);
        else router.replace(authDestination(null) as never);
      } catch (e: any) {
        setError(e?.message || 'Google sign-in failed');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.container} testID="oauth-callback">
      {error ? (
        <>
          <Text style={styles.error} testID="oauth-error">
            {error}
          </Text>
          <Button
            title="Back to sign in"
            onPress={() => router.replace('/auth')}
            testID="oauth-back"
          />
        </>
      ) : (
        <>
          <ActivityIndicator color={theme.colors.primary} />
          <Text style={styles.text}>Signing in with Google…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    backgroundColor: theme.colors.background,
  },
  text: { color: theme.colors.text.secondary },
  error: { color: theme.colors.danger, textAlign: 'center' },
});
