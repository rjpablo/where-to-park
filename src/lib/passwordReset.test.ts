import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRecoveryLink,
  passwordResetErrorMessage,
  recoveryLinkErrorMessage,
  RESET_LINK_COOLDOWN_MS,
  resetCooldownMessage,
  resetCooldownRemaining,
  resetRedirectFor,
  resetRequestSentMessage,
  validateNewPassword,
  validateResetEmail,
} from './passwordReset.ts';

test('resetRedirectFor: web origin path, else the app scheme', () => {
  assert.equal(
    resetRedirectFor('web', 'https://where-to-park.expo.app/'),
    'https://where-to-park.expo.app/reset-password'
  );
  assert.equal(resetRedirectFor('android', null), 'wheretopark://reset-password');
  assert.equal(resetRedirectFor('web', null), 'wheretopark://reset-password');
});

test('parseRecoveryLink reads code, token_hash, tokens and errors', () => {
  assert.deepEqual(parseRecoveryLink('wheretopark://reset-password?code=abc'), {
    kind: 'code',
    code: 'abc',
  });
  assert.deepEqual(parseRecoveryLink('https://x.app/reset-password?token_hash=h1&type=recovery'), {
    kind: 'token_hash',
    tokenHash: 'h1',
  });
  assert.equal(
    parseRecoveryLink('https://x.app/reset-password?token_hash=h1&type=signup').kind,
    'none'
  );
  assert.deepEqual(
    parseRecoveryLink('https://x.app/reset-password#access_token=a&refresh_token=r&type=recovery'),
    { kind: 'tokens', accessToken: 'a', refreshToken: 'r' }
  );
  const e = parseRecoveryLink(
    'https://x.app/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
  );
  assert.equal(e.kind, 'error');
  assert.match((e as { message: string }).message, /expired/);
  assert.deepEqual(parseRecoveryLink('https://x.app/reset-password'), { kind: 'none' });
  assert.deepEqual(parseRecoveryLink('https://x.app/reset-password?code=%E0%A4%A'), {
    kind: 'none',
  });
});

test('recoveryLinkErrorMessage', () => {
  assert.match(
    recoveryLinkErrorMessage('invalid_grant', 'code verifier mismatch'),
    /expired|same device/
  );
  assert.match(
    recoveryLinkErrorMessage(null, 'PKCE code verifier not found in storage'),
    /same device/
  );
});

test('validateResetEmail and validateNewPassword', () => {
  assert.equal(validateResetEmail(''), 'Enter your email');
  assert.equal(validateResetEmail('nope'), 'Enter a valid email');
  assert.equal(validateResetEmail(' A@B.co '), null);
  assert.equal(validateNewPassword('', ''), 'Enter a new password');
  assert.match(validateNewPassword('short', 'short') || '', /at least 8/);
  assert.equal(validateNewPassword('12345678', '1234567x'), 'The passwords do not match');
  assert.equal(validateNewPassword('12345678', '12345678'), null);
});

test('a reset link cannot be requested again for 3 minutes', () => {
  const now = Date.parse('2026-12-09T02:00:00Z');
  assert.equal(RESET_LINK_COOLDOWN_MS, 3 * 60 * 1000);
  assert.equal(resetCooldownRemaining(null, now), 0);
  assert.equal(resetCooldownRemaining(now, now), 0);
  assert.equal(resetCooldownRemaining(now + 3 * 60 * 1000, now), 3 * 60 * 1000);
  assert.equal(resetCooldownRemaining(now + 1000, now + 1000), 0);
  assert.equal(resetCooldownMessage(3 * 60 * 1000), 'Wait 3 minutes before requesting another link.');
  assert.equal(resetCooldownMessage(61 * 1000), 'Wait 2 minutes before requesting another link.');
  assert.equal(resetCooldownMessage(1000), 'Wait 1 minute before requesting another link.');
  assert.match(
    passwordResetErrorMessage({
      status: 429,
      message: 'Wait 3 minutes before requesting another link.',
    }),
    /Wait 3 minutes before requesting another link/
  );
});

test('reset messages never reveal whether the email exists', () => {
  const m = resetRequestSentMessage('a@b.co');
  assert.match(m, /^If an account uses a@b\.co/);
  assert.match(m, /Google/);
  assert.match(passwordResetErrorMessage({ code: 'over_email_send_rate_limit' }), /Too many/);
  assert.match(passwordResetErrorMessage({ status: 429, message: 'x' }), /Too many/);
  assert.match(passwordResetErrorMessage({ code: 'same_password' }), /different/);
  assert.match(passwordResetErrorMessage({ code: 'weak_password' }), /stronger/);
  assert.match(passwordResetErrorMessage({ message: 'Auth session missing!' }), /expired/);
  assert.match(passwordResetErrorMessage({ code: 'email_address_not_authorized' }), /contact us/);
  assert.equal(passwordResetErrorMessage(null), 'Something went wrong. Please try again.');
});
