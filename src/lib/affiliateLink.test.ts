import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  affiliateLastOpenedLabel,
  affiliateLinkFieldLabel,
  affiliateOpenCountLabel,
  canOpenAffiliateLink,
  decideAffiliateTap,
  parseAffiliateCooldownMinutes,
  parseAffiliateLinkConfig,
  parseAffiliateLinkUrl,
} from './affiliateLink.ts';

test('affiliate URL must be http or https', () => {
  assert.equal(parseAffiliateLinkUrl(' https://offer.example/a '), 'https://offer.example/a');
  assert.equal(parseAffiliateLinkUrl('http://offer.example'), 'http://offer.example');
  assert.equal(parseAffiliateLinkUrl('ftp://offer.example'), null);
  assert.equal(parseAffiliateLinkUrl(''), null);
});

test('cooldown defaults to 5 minutes', () => {
  assert.equal(parseAffiliateCooldownMinutes(undefined), 5);
  assert.equal(parseAffiliateCooldownMinutes(10), 10);
  assert.equal(parseAffiliateCooldownMinutes(0), 5);
  assert.equal(parseAffiliateLinkConfig({ url: 'https://offer.example' }).cooldownMinutes, 5);
});

test('admins never open the affiliate link', () => {
  assert.equal(canOpenAffiliateLink(null), true);
  assert.equal(canOpenAffiliateLink({ is_admin: false }), true);
  assert.equal(canOpenAffiliateLink({ is_admin: true }), false);
});

test('the first eligible tap only arms the flag', () => {
  assert.deepEqual(
    decideAffiliateTap({
      kind: 'listing',
      eligible: true,
      url: 'https://offer.example',
      armed: false,
      lastOpenedAt: null,
      now: 1_000,
      cooldownMinutes: 5,
    }),
    { arm: true, openAffiliate: false, skipMaps: false }
  );
});

test('the next listing tap opens the affiliate link and still opens the listing', () => {
  assert.deepEqual(
    decideAffiliateTap({
      kind: 'listing',
      eligible: true,
      url: 'https://offer.example',
      armed: true,
      lastOpenedAt: null,
      now: 1_000,
      cooldownMinutes: 5,
    }),
    { arm: false, openAffiliate: true, skipMaps: false }
  );
});

test('a Navigate tap that opens the affiliate link skips maps', () => {
  assert.deepEqual(
    decideAffiliateTap({
      kind: 'navigate',
      eligible: true,
      url: 'https://offer.example',
      armed: true,
      lastOpenedAt: null,
      now: 1_000,
      cooldownMinutes: 5,
    }),
    { arm: false, openAffiliate: true, skipMaps: true }
  );
});

test('the cooldown blocks another open until 5 minutes have passed', () => {
  const opened = 1_000_000;
  assert.equal(
    decideAffiliateTap({
      kind: 'listing',
      eligible: true,
      url: 'https://offer.example',
      armed: true,
      lastOpenedAt: opened,
      now: opened + 4 * 60 * 1000,
      cooldownMinutes: 5,
    }).openAffiliate,
    false
  );
  assert.equal(
    decideAffiliateTap({
      kind: 'listing',
      eligible: true,
      url: 'https://offer.example',
      armed: true,
      lastOpenedAt: opened,
      now: opened + 5 * 60 * 1000,
      cooldownMinutes: 5,
    }).openAffiliate,
    true
  );
});

test('admins and a missing URL do not open the affiliate link', () => {
  assert.equal(
    decideAffiliateTap({
      kind: 'listing',
      eligible: false,
      url: 'https://offer.example',
      armed: true,
      lastOpenedAt: null,
      now: 1_000,
      cooldownMinutes: 5,
    }).openAffiliate,
    false
  );
  assert.equal(
    decideAffiliateTap({
      kind: 'navigate',
      eligible: true,
      url: null,
      armed: true,
      lastOpenedAt: null,
      now: 1_000,
      cooldownMinutes: 5,
    }).skipMaps,
    false
  );
});

test('settings labels show the open count and last opened time', () => {
  assert.equal(affiliateOpenCountLabel(0), 'Opened 0 times');
  assert.equal(affiliateOpenCountLabel(1), 'Opened 1 time');
  assert.equal(affiliateLastOpenedLabel(null), 'Not opened yet');
  assert.match(affiliateLastOpenedLabel('2026-12-26T01:00:00.000Z'), /Dec 26, 2026/);
});

test('the read-only affiliate field shows the saved link or that none is set', () => {
  assert.equal(affiliateLinkFieldLabel('https://offer.example/a'), 'https://offer.example/a');
  assert.equal(affiliateLinkFieldLabel('  '), 'No affiliate link');
  assert.equal(affiliateLinkFieldLabel(null), 'No affiliate link');
});

test('System Settings keeps the affiliate field read-only until Edit, then after Save', () => {
  const src = readFileSync(new URL('../../app/admin/settings.tsx', import.meta.url), 'utf8');
  assert.match(src, /testID="settings-affiliate-edit"/);
  assert.match(src, /editable=\{affiliateEditing && affiliateLoaded && !affiliateSaving\}/);
  assert.match(src, /setAffiliateEditing\(false\)/);
});

test('opening the affiliate link sends the open-count request', () => {
  const src = readFileSync(new URL('./affiliateLinkOpen.ts', import.meta.url), 'utf8');
  assert.match(src, /record_affiliate_link_open'\)\.then\(/);
  assert.doesNotMatch(src, /void supabase\.rpc\('record_affiliate_link_open'\);/);
});
