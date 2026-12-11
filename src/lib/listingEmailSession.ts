import { Platform } from 'react-native';
import { supabase } from './supabase';
import {
  listingEmailBlockMessage,
  parseVerifyEmailLink,
  verifyEmailRedirectFor,
  verifyLinkErrorMessage,
} from './listingEmail';

const claimed = new Set<string>();

export function verifyEmailRedirect(): string {
  const origin =
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : null;
  return verifyEmailRedirectFor(Platform.OS, origin);
}

export async function listingEmailStatus(): Promise<{
  verified: boolean;
  email: string | null;
  error: string | null;
}> {
  const { data, error } = await supabase.rpc('listing_email_status');
  if (error) return { verified: false, email: null, error: error.message };
  if (data?.error)
    return {
      verified: false,
      email: null,
      error: listingEmailBlockMessage(String(data.error)) || String(data.error),
    };
  return {
    verified: data?.verified === true,
    email: typeof data?.email === 'string' && data.email ? data.email : null,
    error: null,
  };
}

export async function sendListingEmailLink(email: string): Promise<void> {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: verifyEmailRedirect() },
  });
  if (error) throw error;
}

/**
 * Record the email when this session is the magic link opened in the last hour.
 * 'need_link' is the normal state before that link is opened.
 */
export async function confirmListingEmail(): Promise<'verified' | 'need_link'> {
  const { data, error } = await supabase.rpc('confirm_listing_email');
  if (error) throw error;
  if (data?.error === 'email_link_required') return 'need_link';
  if (data?.error) {
    throw new Error(listingEmailBlockMessage(String(data.error)) || 'Could not verify the email');
  }
  return 'verified';
}

/** Exchange the magic link and record the email as verified. Null when already handled. */
export async function finishListingEmailLink(url: string): Promise<boolean | null> {
  const link = parseVerifyEmailLink(url);
  if (link.kind === 'error') throw new Error(link.message);
  if (link.kind === 'none') throw new Error('This verification link is incomplete. Request a new one.');
  const key =
    link.kind === 'code'
      ? link.code
      : link.kind === 'token_hash'
        ? link.tokenHash
        : link.accessToken;
  if (claimed.has(key)) return null;
  claimed.add(key);
  const fail = (e: { name?: string; message?: string }) =>
    new Error(verifyLinkErrorMessage(e.name || null, e.message || null));
  let session: { user?: { id: string } } | null = null;
  if (link.kind === 'code') {
    const { data, error } = await supabase.auth.exchangeCodeForSession(link.code);
    if (error) throw fail(error);
    session = data.session;
  } else if (link.kind === 'token_hash') {
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash: link.tokenHash,
      type: 'email',
    });
    if (error) throw fail(error);
    session = data.session;
  } else {
    const { data, error } = await supabase.auth.setSession({
      access_token: link.accessToken,
      refresh_token: link.refreshToken,
    });
    if (error) throw fail(error);
    session = data.session;
  }
  if (!session?.user) throw new Error('This verification link could not be used. Request a new one.');
  const confirmed = await confirmListingEmail();
  if (confirmed === 'need_link') {
    throw new Error(listingEmailBlockMessage('email_link_required') || 'Could not verify the email');
  }
  return true;
}
