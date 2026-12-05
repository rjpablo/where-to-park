import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../src/components/Button';
import { useBottomInset } from '../src/hooks/useBottomInset';
import {
  listingEmailSendError,
  listingEmailSentMessage,
  parseVerifyEmailLink,
  VERIFY_EMAIL_PATH,
  verifyLinkIsSpent,
} from '../src/lib/listingEmail';
import {
  confirmListingEmail,
  finishListingEmailLink,
  listingEmailStatus,
  sendListingEmailLink,
} from '../src/lib/listingEmailSession';
import { theme } from '../src/lib/theme';
import { useAuthStore } from '../src/stores/authStore';
import { showToast } from '../src/stores/toastStore';

function linkUrl(
  params: Record<string, string | string[] | undefined>,
  linkingUrl: string | null
): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.href;
  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) flat[k] = String(Array.isArray(v) ? v[0] : v);
  const hasLink = ['code', 'token_hash', 'access_token', 'error', 'error_code'].some(
    (k) => k in params
  );
  if (hasLink) {
    const q = new URLSearchParams(flat).toString();
    return `wheretopark://${VERIFY_EMAIL_PATH}?${q}`;
  }
  if (linkingUrl?.includes(VERIFY_EMAIL_PATH)) return linkingUrl;
  return `wheretopark://${VERIFY_EMAIL_PATH}`;
}

/**
 * Adding a listing requires a verified email. Google accounts skip this screen.
 * An email account requests a magic link and opens it on this device.
 */
export default function VerifyEmailScreen() {
  const bottomInset = useBottomInset(theme.spacing.lg);
  const router = useRouter();
  const params = useLocalSearchParams();
  const linkingUrl = Linking.useLinkingURL();
  const user = useAuthStore((s) => s.user);
  const [email, setEmail] = React.useState<string | null>(null);
  const [verified, setVerified] = React.useState(false);
  const [sent, setSent] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const handledUrl = React.useRef<string | null>(null);

  const continueListing = React.useCallback(() => {
    showToast('Email verified', 'success');
    router.replace('/operator/onboarding');
  }, [router]);

  const url = linkUrl(params, linkingUrl);
  const incoming = parseVerifyEmailLink(url).kind !== 'none';

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (incoming && handledUrl.current !== url) {
          handledUrl.current = url;
          setLoading(true);
          setError(null);
          try {
            const done = await finishListingEmailLink(url);
            if (cancelled) return;
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
              window.history.replaceState(null, '', `/${VERIFY_EMAIL_PATH}`);
            }
            if (done) {
              setVerified(true);
              continueListing();
              return;
            }
          } catch (e: any) {
            // Opening the same email link again is normal. Keep going with the
            // sign-in that link already created instead of hiding the account email.
            if (!verifyLinkIsSpent(e?.message)) throw e;
          }
        }
        const status = await listingEmailStatus();
        if (cancelled) return;
        if (status.error) setError(status.error);
        setEmail(status.email);
        if (status.verified) {
          setVerified(true);
          continueListing();
          return;
        }
        // The link can already have signed this device in. Recording it is a
        // second step, so try that before asking for another email.
        const confirmed = await confirmListingEmail();
        if (cancelled) return;
        if (confirmed === 'verified') {
          setVerified(true);
          continueListing();
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Could not check your email');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [continueListing, incoming, url]);

  const send = async () => {
    if (!email) return;
    setBusy(true);
    setError(null);
    try {
      await sendListingEmailLink(email);
      setSent(listingEmailSentMessage(email));
    } catch (e: any) {
      setError(listingEmailSendError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.container, bottomInset]} testID="verify-email">
      {loading ? (
        <ActivityIndicator color={theme.colors.primary} testID="verify-email-loading" />
      ) : !user ? (
        <>
          <Text style={styles.body}>Sign in to verify your email and list a parking space.</Text>
          <Button title="Sign in" onPress={() => router.push('/auth')} testID="verify-email-sign-in" />
        </>
      ) : verified ? (
        <>
          <Text style={styles.body}>Your email is verified. You can list a parking space.</Text>
          <Button
            title="List your parking space"
            onPress={continueListing}
            testID="verify-email-continue"
          />
        </>
      ) : !email ? (
        <Text style={styles.body} testID="verify-email-missing">
          This account has no email. Sign in with email or Google to list a parking space.
        </Text>
      ) : (
        <>
          <Text style={styles.body}>
            Listing a parking space needs a verified email. We will send a link to {email}. Open it
            on this device.
          </Text>
          {sent ? (
            <Text style={styles.sent} testID="verify-email-sent">
              {sent}
            </Text>
          ) : null}
          <Button
            title={sent ? 'Send the link again' : 'Send verification email'}
            onPress={send}
            loading={busy}
            testID="verify-email-send"
          />
        </>
      )}
      {error ? (
        <Text style={styles.error} testID="verify-email-error">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  body: { ...theme.typography.body, color: theme.colors.text.primary },
  sent: { ...theme.typography.body, color: theme.colors.text.secondary },
  error: { ...theme.typography.body, color: theme.colors.danger },
});
