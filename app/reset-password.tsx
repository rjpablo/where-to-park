import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../src/components/Button';
import { useAuthStore } from '../src/stores/authStore';
import { showToast } from '../src/stores/toastStore';
import { authDestination } from '../src/lib/authReturn';
import { passwordToggle } from '../src/lib/emailAuth';
import {
  passwordResetErrorMessage,
  RESET_MIN_PASSWORD_LENGTH,
  validateNewPassword,
} from '../src/lib/passwordReset';
import { theme } from '../src/lib/theme';
import { useBottomInset } from '../src/hooks/useBottomInset';

/**
 * Forgot password (PAD-8): the reset email links here, https://…/reset-password on the web
 * or wheretopark://reset-password in the app. The link becomes a recovery session (the
 * account is signed in), then the user picks a new password.
 */
export default function ResetPasswordScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const params = useLocalSearchParams();
  const linkingUrl = Linking.useLinkingURL();
  const beginPasswordRecovery = useAuthStore((s) => s.beginPasswordRecovery);
  const setNewPassword = useAuthStore((s) => s.setNewPassword);
  const [stage, setStage] = React.useState<'checking' | 'form' | 'error'>('checking');
  const [email, setEmail] = React.useState<string | null>(null);
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [show, setShow] = React.useState(false);
  const toggle = passwordToggle(show);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const started = React.useRef(false);

  React.useEffect(() => {
    if (started.current) return;
    started.current = true;
    const fromParams = `wheretopark://reset-password?${new URLSearchParams(
      Object.entries(params).map(([k, v]) => [k, String(Array.isArray(v) ? v[0] : v)])
    ).toString()}`;
    let url = fromParams;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      url = window.location.href;
    } else if (
      !['code', 'token_hash', 'access_token', 'error', 'error_code'].some((k) => k in params) &&
      linkingUrl?.includes('reset-password')
    ) {
      url = linkingUrl; // an expired link's #error=… fragment never reaches the route params
    }
    (async () => {
      try {
        const res = await beginPasswordRecovery(url);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          // Drop the one-time code from the address bar / history.
          window.history.replaceState(null, '', '/reset-password');
        }
        if (res) setEmail(res.email);
        setStage('form');
      } catch (e: any) {
        setError(e?.message || 'This reset link could not be used. Request a new one.');
        setStage('error');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setError(null);
    const invalid = validateNewPassword(password, confirm);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    try {
      await setNewPassword(password);
      setPassword('');
      setConfirm('');
      showToast('Password updated. You are signed in.', 'success');
      router.replace(authDestination(null) as never);
    } catch (e: any) {
      setError(passwordResetErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (stage === 'checking') {
    return (
      <View style={[styles.center, bottomInset]} testID="reset-checking">
        <ActivityIndicator color={theme.colors.primary} />
        <Text style={styles.hint}>Checking your reset link…</Text>
      </View>
    );
  }

  if (stage === 'error') {
    return (
      <View style={[styles.center, bottomInset]} testID="reset-link-error">
        <Ionicons name="alert-circle-outline" size={40} color={theme.colors.danger} />
        <Text style={styles.error} testID="reset-error">
          {error}
        </Text>
        <Button
          title="Request a new link"
          onPress={() => router.replace('/auth?forgot=1' as never)}
          testID="reset-request-new"
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, bottomInset]} testID="reset-form">
      <Text style={styles.title}>Choose a new password</Text>
      {email ? (
        <Text style={styles.subtitle} testID="reset-email">
          For {email}
        </Text>
      ) : null}
      <Text style={styles.label}>New password</Text>
      <View style={styles.passwordRow}>
        <TextInput
          style={[styles.input, styles.passwordInput]}
          value={password}
          onChangeText={setPassword}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder={`At least ${RESET_MIN_PASSWORD_LENGTH} characters`}
          testID="reset-password"
        />
        <Pressable
          onPress={() => setShow((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={toggle.label}
          hitSlop={8}
          style={styles.eye}
          testID="reset-password-toggle"
        >
          <Ionicons name={toggle.icon} size={22} color={theme.colors.text.secondary} />
        </Pressable>
      </View>
      <Text style={styles.label}>Confirm new password</Text>
      <TextInput
        style={styles.input}
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry={!show}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={save}
        testID="reset-password-confirm"
      />
      <Button title="Save password" onPress={save} loading={busy} testID="reset-save" />
      {error ? (
        <Text style={styles.error} testID="reset-error">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
    backgroundColor: theme.colors.background,
  },
  container: {
    flex: 1,
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.background,
    justifyContent: 'center',
  },
  title: {
    ...theme.typography.h2,
    color: theme.colors.text.primary,
    textAlign: 'center',
    marginBottom: theme.spacing.xs,
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginBottom: theme.spacing.lg,
  },
  label: { ...theme.typography.bodySmall, fontWeight: '600', marginBottom: theme.spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    fontSize: 16,
  },
  passwordRow: { position: 'relative', justifyContent: 'center' },
  passwordInput: { paddingRight: 48 },
  eye: {
    position: 'absolute',
    right: 4,
    top: 0,
    bottom: theme.spacing.md,
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { ...theme.typography.body, color: theme.colors.text.secondary },
  error: {
    ...theme.typography.body,
    color: theme.colors.danger,
    marginTop: theme.spacing.md,
    textAlign: 'center',
  },
});
