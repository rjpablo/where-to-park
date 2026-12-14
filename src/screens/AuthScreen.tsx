import React from 'react';
import { View, Text, StyleSheet, TextInput, Image, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../components/Button';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { useAuthStore } from '../stores/authStore';
import { isLocalSupabaseUrl } from '../lib/env';
import { PHONE_SIGN_IN_ENABLED } from '../lib/authConfig';
import {
  emailAuthErrorMessage,
  normalizeEmail,
  passwordToggle,
  validateEmailPassword,
  type EmailAuthMode,
} from '../lib/emailAuth';
import { authDestination, rememberAuthNext, safeNext } from '../lib/authReturn';
import {
  passwordResetErrorMessage,
  resetCooldownMessage,
  resetRequestSentMessage,
  validateResetEmail,
} from '../lib/passwordReset';
import { beginResetCooldown, cancelResetCooldown } from '../lib/passwordResetCooldown';
import { firstParam } from '../lib/params';
import { listSpaceSignInPrompt } from '../lib/sidebar';
import { theme } from '../lib/theme';
import { showToast } from '../stores/toastStore';
import { useBottomInset } from '../hooks/useBottomInset';

export function AuthScreen() {
  // Edge-to-edge: the content ends just above the navigation bar (one inset).
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const {
    requestOtp,
    verifyOtp,
    completeProfile,
    signInWithGoogle,
    signIn,
    signUp,
    signOut,
    requestPasswordReset,
    loading,
  } = useAuthStore();
  const user = useAuthStore((s) => s.user);
  // Accounts page: 'Add account' / signing a saved account in again (email or phone prefilled).
  // complete=1: back from Google as a new account, finish onboarding (name prefilled).
  const params = useLocalSearchParams<{
    phone?: string;
    email?: string;
    add?: string;
    complete?: string;
    next?: string;
    /** forgot=1: open on Forgot password (an expired reset link's "Request a new link"). */
    forgot?: string;
  }>();
  const next = firstParam(params.next);
  // Keep the return path across the Google redirect. A plain sign-in clears a stale one;
  // finishing a new Google account (/auth?complete=1) must not.
  React.useEffect(() => {
    if (safeNext(next)) rememberAuthNext(safeNext(next));
    else if (!params.complete) rememberAuthNext(null);
  }, [next, params.complete]);
  const goAfterAuth = () => {
    router.replace(authDestination(next) as never);
  };
  // 'start': email + password and Google (phone OTP too when PHONE_SIGN_IN_ENABLED).
  // 'forgot' (PAD-8): email a password reset link.
  const [step, setStep] = React.useState<'start' | 'code' | 'profile' | 'forgot'>(
    params.complete ? 'profile' : params.forgot ? 'forgot' : 'start'
  );
  const [email, setEmail] = React.useState(typeof params.email === 'string' ? params.email : '');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const toggle = passwordToggle(showPassword);
  const [mode, setMode] = React.useState<EmailAuthMode>('signin');
  const [emailBusy, setEmailBusy] = React.useState(false);
  const [googleBusy, setGoogleBusy] = React.useState(false);
  const presetPhone = typeof params.phone === 'string' ? params.phone : '';
  const [phone, setPhone] = React.useState(presetPhone || '+639183333333');
  const [code, setCode] = React.useState('');
  const [displayName, setDisplayName] = React.useState(
    params.complete && user?.display_name && user.display_name !== 'New user'
      ? user.display_name
      : ''
  );
  // The profile can arrive after the screen (web redirect): prefill once it does.
  React.useEffect(() => {
    if (params.complete && !displayName && user?.display_name && user.display_name !== 'New user') {
      setDisplayName(user.display_name);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.display_name]);
  const [error, setError] = React.useState<string | null>(null);

  const send = async () => {
    setError(null);
    try {
      await requestOtp(phone.trim());
      setStep('code');
    } catch (err: any) {
      setError(err.message || 'Could not send code');
    }
  };

  const verify = async () => {
    setError(null);
    try {
      const result = await verifyOtp(phone.trim(), code.trim());
      if (result.isNew) {
        setStep('profile');
        return;
      }
      goAfterAuth();
    } catch (err: any) {
      setError(err.message || 'Invalid code');
    }
  };

  // Email + password (rj): sign in, or create an account (then the same onboarding).
  const submitEmail = async () => {
    setError(null);
    const invalid = validateEmailPassword(email, password, mode);
    if (invalid) {
      setError(invalid);
      return;
    }
    setEmailBusy(true);
    try {
      const addr = normalizeEmail(email);
      const res = mode === 'signup' ? await signUp(addr, password) : await signIn(addr, password);
      if ('needsConfirmation' in res && res.needsConfirmation) {
        showToast('Check your email and open the link to confirm, then sign in.', 'success');
        setMode('signin');
        return;
      }
      setPassword('');
      if (res.isNew) {
        setStep('profile');
        return;
      }
      goAfterAuth();
    } catch (err: any) {
      setError(emailAuthErrorMessage(err, mode));
    } finally {
      setEmailBusy(false);
    }
  };

  // Forgot password (PAD-8): the same answer whether or not the email has an account.
  const [resetBusy, setResetBusy] = React.useState(false);
  const sendReset = async () => {
    setError(null);
    const invalid = validateResetEmail(email);
    if (invalid) {
      setError(invalid);
      return;
    }
    const wait = await beginResetCooldown();
    if (wait > 0) {
      setError(resetCooldownMessage(wait));
      return;
    }
    setResetBusy(true);
    try {
      const addr = normalizeEmail(email);
      await requestPasswordReset(addr);
      showToast(resetRequestSentMessage(addr), 'success');
    } catch (err: any) {
      const message = passwordResetErrorMessage(err);
      const serverWait =
        message.includes('before requesting another link') || err?.status === 429;
      if (!serverWait) await cancelResetCooldown();
      setError(message);
    } finally {
      setResetBusy(false);
    }
  };
  const openForgot = (open: boolean) => {
    setError(null);
    setPassword('');
    setStep(open ? 'forgot' : 'start');
  };

  const google = async () => {
    setError(null);
    setGoogleBusy(true);
    try {
      const res = await signInWithGoogle('signin');
      if (res.status !== 'done') return; // web: navigating to Google; or cancelled
      if (res.isNew) {
        setStep('profile');
        const name = useAuthStore.getState().user?.display_name;
        if (name && name !== 'New user') setDisplayName(name);
        return;
      }
      goAfterAuth();
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed');
    } finally {
      setGoogleBusy(false);
    }
  };

  const finishProfile = async () => {
    setError(null);
    try {
      // rj: no Driver/Operator choice here. Everyone starts as a driver ('List your parking
      // space' in the sidebar switches to operator); an account that is already an operator
      // (finishing onboarding again) keeps its type.
      await completeProfile(
        displayName.trim(),
        useAuthStore.getState().user?.account_type === 'operator' ? 'operator' : 'driver'
      );
      goAfterAuth();
    } catch (err: any) {
      setError(err.message || 'Could not save profile');
    }
  };

  return (
    <View style={[styles.container, bottomInset]} testID="auth-ready">
      {/* 🟧 Parkaboo wordmark (rj's chosen wordmark, Dec 15): replaces the icon + app name.
          assets/wordmark-light.png is a drop-in file: replace it to change the logo. */}
      <Image
        source={require('../../assets/wordmark-light.png')}
        style={styles.logo}
        resizeMode="contain"
        accessibilityRole="image"
        accessibilityLabel="Parkaboo"
        testID="auth-logo"
      />
      <Text style={styles.subtitle}>
        {params.complete
          ? 'Almost done: confirm your name'
          : params.add
            ? 'Add an account: sign in with its email or Google'
            : step === 'forgot'
              ? 'Reset your password'
              : listSpaceSignInPrompt(next) || 'Sign in with your email or Google'}
      </Text>
      {params.add ? (
        <Text style={styles.subtitle} testID="auth-add-note">
          Your other accounts stay signed in on this device.
        </Text>
      ) : null}

      {step === 'start' && (
        <View>
          {/* Phone OTP is off for now (rj); the flag brings it back. */}
          {PHONE_SIGN_IN_ENABLED ? (
            <View>
              <Text style={styles.label}>Phone</Text>
              <TextInput
                style={styles.input}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                autoComplete="tel"
                testID="auth-phone"
              />
              <Button title="Send code" onPress={send} loading={loading} testID="auth-send-otp" />
              <Text style={styles.or}>or</Text>
            </View>
          ) : null}
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            placeholder="you@example.com"
            testID="auth-email"
          />
          <Text style={styles.label}>Password</Text>
          {/* Eye button shows/hides the password (rj t171u). */}
          <View style={styles.passwordRow}>
            <TextInput
              style={[styles.input, styles.passwordInput]}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              textContentType={mode === 'signup' ? 'newPassword' : 'password'}
              placeholder={mode === 'signup' ? 'At least 8 characters' : 'Password'}
              onSubmitEditing={submitEmail}
              testID="auth-password"
            />
            <Pressable
              onPress={() => setShowPassword((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={toggle.label}
              hitSlop={8}
              style={styles.eye}
              testID="auth-password-toggle"
            >
              <Ionicons name={toggle.icon} size={22} color={theme.colors.text.secondary} />
            </Pressable>
          </View>
          <Button
            title={mode === 'signup' ? 'Create account' : 'Sign in'}
            onPress={submitEmail}
            loading={emailBusy}
            testID="auth-email-submit"
          />
          <Text
            style={styles.switchLink}
            onPress={() => {
              setError(null);
              setMode(mode === 'signup' ? 'signin' : 'signup');
            }}
            testID="auth-email-mode"
          >
            {mode === 'signup' ? 'Have an account? Sign in' : 'New here? Create an account'}
          </Text>
          {mode === 'signin' ? (
            <Text
              style={styles.switchLink}
              onPress={() => openForgot(true)}
              accessibilityRole="link"
              testID="auth-forgot"
            >
              Forgot password?
            </Text>
          ) : null}
          <Text style={styles.or}>or</Text>
          <GoogleAuthButton onPress={google} loading={googleBusy} />
        </View>
      )}

      {step === 'forgot' && (
        <View testID="auth-forgot-form">
          <Text style={styles.hint}>
            Enter the email you sign in with. We'll send a link to choose a new password.
          </Text>
          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            placeholder="you@example.com"
            onSubmitEditing={sendReset}
            testID="auth-forgot-email"
          />
          <Button
            title="Send reset link"
            onPress={sendReset}
            loading={resetBusy}
            testID="auth-forgot-submit"
          />
          <Text
            style={styles.switchLink}
            onPress={() => openForgot(false)}
            testID="auth-forgot-back"
          >
            Back to sign in
          </Text>
        </View>
      )}

      {step === 'code' && (
        <View>
          <Text style={styles.label}>6-digit code</Text>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            placeholder="123456"
            testID="auth-otp"
          />
          {__DEV__ && isLocalSupabaseUrl() ? (
            <Text style={styles.hint} testID="auth-otp-hint">
              Local test OTP is 123456
            </Text>
          ) : null}
          <Button title="Verify" onPress={verify} loading={loading} testID="auth-verify" />
        </View>
      )}

      {step === 'profile' && (
        <View testID="auth-profile-form">
          <Text style={styles.label}>Display name</Text>
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
            testID="auth-display-name"
          />
          <Button
            title="Save profile"
            onPress={finishProfile}
            loading={loading}
            testID="auth-save-profile"
          />
        </View>
      )}

      {error ? (
        <Text style={styles.error} testID="auth-error">
          {error}
        </Text>
      ) : null}

      {/* Guests only (rj t151u): it never signed anyone out, so while signed in (Google or
          phone onboarding, Add account) it just left the session as it was. */}
      {!user && step !== 'profile' ? (
        <Button
          title="Browse as guest"
          variant="outline"
          onPress={() => router.replace('/search')}
          style={{ marginTop: theme.spacing.lg }}
          testID="auth-guest"
        />
      ) : null}
      {step === 'profile' ? (
        <Text
          style={styles.signOutLink}
          onPress={async () => {
            await signOut();
            router.replace('/accounts');
          }}
          testID="auth-onboarding-sign-out"
        >
          Sign out
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  logo: {
    // wordmark-light.png is 2048x595
    width: 240,
    height: 70,
    alignSelf: 'center',
    marginBottom: theme.spacing.md,
  },
  signOutLink: {
    textAlign: 'center',
    color: theme.colors.text.secondary,
    textDecorationLine: 'underline',
    marginTop: theme.spacing.lg,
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
  switchLink: {
    textAlign: 'center',
    color: theme.colors.primary,
    marginTop: theme.spacing.sm,
  },
  or: {
    textAlign: 'center',
    color: theme.colors.text.secondary,
    marginVertical: theme.spacing.sm,
  },
  container: {
    flex: 1,
    padding: theme.spacing.lg,
    backgroundColor: theme.colors.background,
    justifyContent: 'center',
  },
  title: {
    ...theme.typography.h1,
    color: theme.colors.primary,
    textAlign: 'center',
    marginBottom: theme.spacing.xs,
  },
  subtitle: {
    ...theme.typography.body,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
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
  hint: {
    ...theme.typography.caption,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing.md,
  },
  row: { flexDirection: 'row', gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  error: { ...theme.typography.body, color: theme.colors.danger, marginTop: theme.spacing.md },
});
