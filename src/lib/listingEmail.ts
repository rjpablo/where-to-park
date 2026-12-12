// Verified email required before adding a listing. Pure helpers (no imports)
// so the node unit tests can load this file.

export const VERIFY_EMAIL_PATH = 'verify-email';
const APP_SCHEME = 'wheretopark';

/** Where the verification link lands. */
export function verifyEmailRedirectFor(platform: string, webOrigin: string | null): string {
  if (platform === 'web' && webOrigin)
    return `${webOrigin.replace(/\/+$/, '')}/${VERIFY_EMAIL_PATH}`;
  return `${APP_SCHEME}://${VERIFY_EMAIL_PATH}`;
}

/** Listing setup when the email is verified, otherwise the verify screen. */
export function listSpaceRoute(verified: boolean): '/operator/onboarding' | '/verify-email' {
  return verified ? '/operator/onboarding' : '/verify-email';
}

/** null when the code is not one of the listing-email errors. */
export function listingEmailBlockMessage(code: string | null | undefined): string | null {
  if (code === 'email_not_verified') return 'Verify your email before listing a parking space.';
  if (code === 'email_required')
    return 'This account has no email. Sign in with email or Google to list a parking space.';
  if (code === 'email_link_required')
    return 'Open the verification link from your email on this device.';
  return null;
}

export function listingEmailSentMessage(email: string): string {
  return (
    `We sent a link to ${email}. Open it on this device to verify your email and continue. ` +
    'Check spam if it is not in your inbox.'
  );
}

export function listingEmailSendError(
  err: { message?: string; code?: string; status?: number } | null | undefined
): string {
  const code = String(err?.code || '');
  const m = String(err?.message || '').toLowerCase();
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    err?.status === 429 ||
    m.includes('rate limit')
  )
    return 'Too many verification emails. Wait a few minutes and try again.';
  if (m.includes('signups not allowed') || code === 'otp_disabled')
    return 'Email verification is not available right now';
  return err?.message || 'Could not send the verification email';
}

/** A link that was already opened. The sign-in it created can still count. */
export function verifyLinkIsSpent(message: string | null | undefined): boolean {
  return /expired or was already used/i.test(message || '');
}

export function verifyLinkErrorMessage(error: string | null, description: string | null): string {
  const d = `${error || ''} ${description || ''}`.toLowerCase();
  if (/code verifier|verifier/.test(d))
    return 'Open the verification link on the same device and browser where you requested it, or request a new one.';
  if (/otp_expired|expired|invalid|access_denied|flow state|not found/.test(d))
    return 'This verification link has expired or was already used. Request a new one.';
  return description || error || 'This verification link could not be used. Request a new one.';
}

export type VerifyEmailLink =
  | { kind: 'code'; code: string }
  | { kind: 'token_hash'; tokenHash: string }
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'error'; message: string }
  | { kind: 'none' };

function readParams(url: string): Map<string, string> {
  const params = new Map<string, string>();
  const take = (part: string) => {
    for (const pair of part.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      try {
        const k = decodeURIComponent((eq < 0 ? pair : pair.slice(0, eq)).replace(/\+/g, ' '));
        const v = eq < 0 ? '' : decodeURIComponent(pair.slice(eq + 1).replace(/\+/g, ' '));
        if (!params.has(k)) params.set(k, v.trim());
      } catch {
        // A malformed pair is ignored.
      }
    }
  };
  const hashAt = url.indexOf('#');
  const beforeHash = hashAt < 0 ? url : url.slice(0, hashAt);
  const q = beforeHash.indexOf('?');
  if (q >= 0) take(beforeHash.slice(q + 1));
  if (hashAt >= 0) take(url.slice(hashAt + 1));
  return params;
}

/** A magic-link landing. A password-reset link (type=recovery) is ignored. */
export function parseVerifyEmailLink(url: string): VerifyEmailLink {
  const p = readParams(url);
  const get = (k: string) => p.get(k) || '';
  const err = get('error_code') || get('error');
  if (err) return { kind: 'error', message: verifyLinkErrorMessage(err, get('error_description')) };
  if (get('code')) return { kind: 'code', code: get('code') };
  const type = get('type');
  if (get('token_hash') && (!type || type === 'email' || type === 'magiclink' || type === 'signup'))
    return { kind: 'token_hash', tokenHash: get('token_hash') };
  if (get('access_token') && get('refresh_token') && type !== 'recovery')
    return { kind: 'tokens', accessToken: get('access_token'), refreshToken: get('refresh_token') };
  return { kind: 'none' };
}
