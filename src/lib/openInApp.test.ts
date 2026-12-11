import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ANDROID_PACKAGE as APP_LINKS_PACKAGE,
  APP_LINK_PATH_PREFIXES,
  WEB_HOST,
  httpsLinkOpensApp,
} from './appLinks.ts';
import {
  ANDROID_PACKAGE,
  OPEN_IN_APP_PATH_PREFIXES,
  PLAY_STORE_LISTING,
  isAndroidBrowser,
  openInAppIntentUrl,
  openInAppPromptVisible,
  pageOpensInApp,
} from './openInApp.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const site = (path: string) => `https://${WEB_HOST}${path}`;

test('the prompt is an Android browser, on a page the app opens', () => {
  assert.equal(ANDROID_PACKAGE, APP_LINKS_PACKAGE);
  assert.equal(
    ANDROID_PACKAGE,
    JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo.android.package
  );
  assert.deepEqual(OPEN_IN_APP_PATH_PREFIXES, APP_LINK_PATH_PREFIXES);
  assert.equal(
    PLAY_STORE_LISTING,
    `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`
  );

  assert.equal(isAndroidBrowser('web', ANDROID_CHROME), true);
  assert.equal(isAndroidBrowser('web', IPHONE), false);
  assert.equal(isAndroidBrowser('web', DESKTOP), false);
  assert.equal(isAndroidBrowser('android', ANDROID_CHROME), false);
  assert.equal(isAndroidBrowser('ios', ANDROID_CHROME), false);

  for (const path of ['/', '/search?lat=14.55&lng=121.02', '/location/abc', '/operator/listings']) {
    assert.equal(pageOpensInApp(new URL(site(path)).pathname), httpsLinkOpensApp(site(path)));
    assert.equal(openInAppPromptVisible('web', ANDROID_CHROME, site(path), false), true);
  }
  assert.equal(openInAppPromptVisible('web', IPHONE, site('/search'), false), false);
  assert.equal(openInAppPromptVisible('web', DESKTOP, site('/search'), false), false);
  assert.equal(openInAppPromptVisible('android', ANDROID_CHROME, site('/search'), false), false);
  assert.equal(openInAppPromptVisible('web', ANDROID_CHROME, site('/search'), true), false);
  assert.equal(
    openInAppPromptVisible('web', ANDROID_CHROME, site('/oauth-callback?code=abc'), false),
    false
  );
  assert.equal(
    openInAppPromptVisible('web', ANDROID_CHROME, site('/reset-password'), false),
    false
  );
  assert.equal(openInAppPromptVisible('web', ANDROID_CHROME, 'not a url', false), false);
});

test('Open builds an intent for this page, and falls back to the Play listing', () => {
  const search = openInAppIntentUrl(site('/search?lat=14.55&lng=121.02&place=Makati%20City'));
  assert.equal(
    search,
    'intent://search?lat=14.55&lng=121.02&place=Makati%20City#Intent;scheme=wheretopark;package=com.thebadcompany.wheretopark;S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dcom.thebadcompany.wheretopark;end'
  );
  assert.equal(
    openInAppIntentUrl(site('/')),
    'intent://search#Intent;scheme=wheretopark;package=com.thebadcompany.wheretopark;S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dcom.thebadcompany.wheretopark;end'
  );
  assert.equal(
    openInAppIntentUrl(site('/location/abc')),
    'intent://location/abc#Intent;scheme=wheretopark;package=com.thebadcompany.wheretopark;S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dcom.thebadcompany.wheretopark;end'
  );
  assert.equal(openInAppIntentUrl(site('/oauth-callback?code=abc')), null);
  assert.equal(openInAppIntentUrl(site('/reset-password')), null);
});
