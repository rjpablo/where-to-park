import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  listSpaceRoute,
  listingEmailBlockMessage,
  listingEmailSendError,
  listingEmailSentMessage,
  parseVerifyEmailLink,
  verifyEmailRedirectFor,
  verifyLinkIsSpent,
} from './listingEmail.ts';

test('the verification link lands on verify-email', () => {
  assert.equal(
    verifyEmailRedirectFor('web', 'https://where-to-park.expo.app/'),
    'https://where-to-park.expo.app/verify-email'
  );
  assert.equal(verifyEmailRedirectFor('android', null), 'wheretopark://verify-email');
  assert.equal(verifyEmailRedirectFor('web', null), 'wheretopark://verify-email');
});

test('an unverified email opens the verify screen, a verified one opens listing setup', () => {
  assert.equal(listSpaceRoute(false), '/verify-email');
  assert.equal(listSpaceRoute(true), '/operator/onboarding');
});

test('listing email errors become sentences', () => {
  assert.match(listingEmailBlockMessage('email_not_verified') || '', /Verify your email/);
  assert.match(listingEmailBlockMessage('email_required') || '', /no email/);
  assert.match(listingEmailBlockMessage('email_link_required') || '', /this device/);
  assert.equal(listingEmailBlockMessage('name_required'), null);
  assert.match(listingEmailSentMessage('a@b.co'), /a@b.co/);
  assert.match(listingEmailSendError({ status: 429 }), /Too many/);
});

test('a verification link is a code, an email token, or tokens, not a password reset', () => {
  assert.deepEqual(parseVerifyEmailLink('wheretopark://verify-email?code=abc'), {
    kind: 'code',
    code: 'abc',
  });
  assert.deepEqual(parseVerifyEmailLink('https://x.app/verify-email?token_hash=h1&type=email'), {
    kind: 'token_hash',
    tokenHash: 'h1',
  });
  assert.equal(
    parseVerifyEmailLink('https://x.app/verify-email?token_hash=h1&type=recovery').kind,
    'none'
  );
  assert.equal(
    parseVerifyEmailLink(
      'https://x.app/verify-email#access_token=a&refresh_token=r&type=magiclink'
    ).kind,
    'tokens'
  );
  assert.equal(
    parseVerifyEmailLink('https://x.app/verify-email#error_code=otp_expired').kind,
    'error'
  );
  assert.equal(parseVerifyEmailLink('https://x.app/verify-email').kind, 'none');
});

test('an already-used verification link is recognized, and other failures are not', () => {
  assert.equal(
    verifyLinkIsSpent('This verification link has expired or was already used. Request a new one.'),
    true
  );
  assert.equal(verifyLinkIsSpent('Could not check your email'), false);
});
