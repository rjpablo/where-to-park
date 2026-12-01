import { Platform } from 'react-native';
import { supabase } from './supabase';
import { parseRecoveryLink, recoveryLinkErrorMessage, resetRedirectFor } from './passwordReset';

// Forgot password (PAD-8): the Supabase side of the reset link. Pure parts: passwordReset.ts.

/** Links already being exchanged (a deep link can arrive twice on Android). */
const claimed = new Set<string>();

export function passwordResetRedirect(): string {
  const origin =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : null;
  return resetRedirectFor(Platform.OS, origin);
}

/**
 * Turns the reset link into a (recovery) session: PKCE code exchange (default email,
 * same device), token_hash verify (custom template, any device) or implicit tokens.
 * Returns null when the link is already being handled; throws a friendly message otherwise.
 */
export async function exchangeRecoveryLink(url: string) {
  const link = parseRecoveryLink(url);
  if (link.kind === 'error') throw new Error(link.message);
  if (link.kind === 'none') throw new Error('This reset link is incomplete. Request a new one.');
  const key =
    link.kind === 'code'
      ? link.code
      : link.kind === 'token_hash'
        ? link.tokenHash
        : link.accessToken;
  if (claimed.has(key)) return null;
  claimed.add(key);
  const fail = (e: { name?: string; message?: string }) =>
    new Error(recoveryLinkErrorMessage(e.name || null, e.message || null));
  if (link.kind === 'code') {
    const { data, error } = await supabase.auth.exchangeCodeForSession(link.code);
    if (error) throw fail(error);
    return data.session;
  }
  if (link.kind === 'token_hash') {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: link.tokenHash,
      type: 'recovery',
    });
    if (error) throw fail(error);
    return data.session;
  }
  const { data, error } = await supabase.auth.setSession({
    access_token: link.accessToken,
    refresh_token: link.refreshToken,
  });
  if (error) throw fail(error);
  return data.session;
}
