// Forgot password (rj t249u, PAD-8): pure helpers for the reset email and the link back
// into the app. Self-contained (no imports) so the node unit tests can load it.

export const RESET_PASSWORD_PATH = 'reset-password';
const APP_SCHEME = 'wheretopark';
/** Same as Supabase Auth password_min_length (staging/prod) and emailAuth.ts. */
export const RESET_MIN_PASSWORD_LENGTH = 8;

/** Where the email link lands: <web origin>/reset-password, or wheretopark://reset-password. */
export function resetRedirectFor(platform: string, webOrigin: string | null): string {
  if (platform === 'web' && webOrigin)
    return `${webOrigin.replace(/\/+$/, '')}/${RESET_PASSWORD_PATH}`;
  return `${APP_SCHEME}://${RESET_PASSWORD_PATH}`;
}

export type RecoveryLink =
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

/**
 * What the reset link carried: a PKCE ?code= (default Supabase email), a
 * ?token_hash=…&type=recovery (custom template), #access_token (implicit), or an error
 * (expired / already used link).
 */
export function parseRecoveryLink(url: string): RecoveryLink {
  const p = readParams(url);
  const get = (k: string) => p.get(k) || '';
  const err = get('error_code') || get('error');
  if (err)
    return { kind: 'error', message: recoveryLinkErrorMessage(err, get('error_description')) };
  if (get('code')) return { kind: 'code', code: get('code') };
  if (get('token_hash') && (!get('type') || get('type') === 'recovery'))
    return { kind: 'token_hash', tokenHash: get('token_hash') };
  if (get('access_token') && get('refresh_token'))
    return { kind: 'tokens', accessToken: get('access_token'), refreshToken: get('refresh_token') };
  return { kind: 'none' };
}

/** A reset link that can't be used any more. */
export function recoveryLinkErrorMessage(error: string | null, description: string | null): string {
  const d = `${error || ''} ${description || ''}`.toLowerCase();
  if (/code verifier|verifier/.test(d))
    return 'Open the reset link on the same device and browser where you requested it, or request a new one.';
  if (/otp_expired|expired|invalid|access_denied|flow state|not found/.test(d))
    return 'This reset link has expired or was already used. Request a new one.';
  return description || error || 'This reset link could not be used. Request a new one.';
}

/** Another reset link for this device, and another recovery mail for one address, wait this long. */
export const RESET_LINK_COOLDOWN_MS = 3 * 60 * 1000;

/**
 * Milliseconds until another link can be requested.
 * requestedAt is when the wait ends. 0 when it is missing or already over.
 */
export function resetCooldownRemaining(until: number | null, now: number): number {
  if (until == null || !Number.isFinite(until)) return 0;
  const left = until - now;
  return left > 0 ? left : 0;
}

/** The wait shown when a link was just requested. At least one minute. */
export function resetCooldownMessage(remainingMs: number): string {
  const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
  const unit = minutes === 1 ? 'minute' : 'minutes';
  return `Wait ${minutes} ${unit} before requesting another link.`;
}

/** Shown after "Send reset link", whether or not the email has an account (no enumeration). */
export function resetRequestSentMessage(email: string): string {
  return (
    `If an account uses ${email}, we've sent it a link to reset the password. ` +
    'Check your inbox (and spam). Signed up with Google? Use Continue with Google, ' +
    'or open the link to add a password.'
  );
}

/** null when the reset request can be sent, else the message to show. */
export function validateResetEmail(email: string): string | null {
  const e = email.trim().toLowerCase();
  if (!e) return 'Enter your email';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return 'Enter a valid email';
  return null;
}

/** null when the new password can be saved, else the message to show. */
export function validateNewPassword(password: string, confirm: string): string | null {
  if (!password) return 'Enter a new password';
  if (password.length < RESET_MIN_PASSWORD_LENGTH)
    return `Use at least ${RESET_MIN_PASSWORD_LENGTH} characters for your password`;
  if (password !== confirm) return 'The passwords do not match';
  return null;
}

/**
 * Errors from resetPasswordForEmail / updateUser. Never says whether the email exists:
 * Supabase answers an unknown email with success, and that is what the screen shows.
 */
export function passwordResetErrorMessage(
  err: { message?: string; code?: string; status?: number } | null | undefined
): string {
  const code = String(err?.code || '');
  const raw = String(err?.message || '');
  const m = raw.toLowerCase();
  if (m.includes('before requesting another link'))
    return 'Wait 3 minutes before requesting another link.';
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    err?.status === 429 ||
    m.includes('rate limit')
  )
    return 'Too many reset emails. Wait a few minutes and try again.';
  if (code === 'same_password' || m.includes('different from the old'))
    return 'Choose a password different from your current one';
  if (code === 'weak_password' || m.includes('password should be'))
    return `Use a stronger password (at least ${RESET_MIN_PASSWORD_LENGTH} characters)`;
  if (
    code === 'session_not_found' ||
    code === 'session_expired' ||
    m.includes('auth session missing')
  )
    return 'This reset link has expired. Request a new one.';
  if (code === 'email_address_invalid') return 'Enter a valid email';
  // Supabase's built-in mailer (no custom SMTP yet) only sends to the project's team.
  if (code === 'email_address_not_authorized' || m.includes('not authorized'))
    return "We couldn't send email to this address right now. Please contact us for help.";
  return err?.message || 'Something went wrong. Please try again.';
}
