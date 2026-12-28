import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_AD_BANNER_HEIGHT,
  CUSTOM_AD_NATIVE_HEIGHT,
  CUSTOM_AD_DELAY_MAX_MS,
  CUSTOM_AD_RENDER_DELAY_MS,
  customAdClickActivity,
  customAdDelayFromRpc,
  customAdFormError,
  customAdRenderWaitMs,
  parseCustomAdDelayInput,
  parseCustomAdDelayMs,
  customAdSlotHeight,
  customAdListTabLabel,
  customAdsForTab,
  customAdTypeActiveLabel,
  customAdTypeCounts,
  customAdTypeLabel,
  parseCustomAdUrl,
  parseCustomAds,
  pickCustomAd,
  type CustomAd,
} from './customAds.ts';

const banner: CustomAd = {
  id: 'ad-1',
  type: 'banner',
  image_path: 'ad-1/image.jpg',
  link_url: 'https://offer.example/a',
  active: true,
};

const native: CustomAd = {
  id: 'ad-2',
  type: 'native',
  image_path: 'ad-2/image.jpg',
  link_url: 'https://offer.example/b',
  active: true,
};

test('custom ad types match the AdMob banner and native slots', () => {
  assert.equal(customAdTypeLabel('banner'), 'Banner');
  assert.equal(customAdTypeLabel('native'), 'Native');
  assert.equal(customAdSlotHeight('banner'), CUSTOM_AD_BANNER_HEIGHT);
  assert.equal(customAdSlotHeight('native'), CUSTOM_AD_NATIVE_HEIGHT);
  assert.equal(CUSTOM_AD_BANNER_HEIGHT, 50);
  assert.equal(CUSTOM_AD_NATIVE_HEIGHT, 140);
});

test('a custom ad waits the saved delay before it renders', () => {
  assert.equal(CUSTOM_AD_RENDER_DELAY_MS, 1000);
  assert.equal(CUSTOM_AD_DELAY_MAX_MS, 10000);
  assert.equal(parseCustomAdDelayMs(500), 500);
  assert.equal(parseCustomAdDelayMs(0), 0);
  assert.equal(parseCustomAdDelayMs(10001), 1000);
  assert.equal(parseCustomAdDelayMs('250'), 250);
  assert.equal(customAdDelayFromRpc({ delay_ms: 750 }), 750);
  assert.equal(customAdDelayFromRpc(null), 1000);
  assert.deepEqual(parseCustomAdDelayInput('500'), { delayMs: 500 });
  assert.deepEqual(parseCustomAdDelayInput('0'), { delayMs: 0 });
  assert.ok('error' in parseCustomAdDelayInput(''));
  assert.ok('error' in parseCustomAdDelayInput('1.5'));
  assert.ok('error' in parseCustomAdDelayInput('10001'));
  assert.equal(customAdRenderWaitMs(0), 1000);
  assert.equal(customAdRenderWaitMs(200), 800);
  assert.equal(customAdRenderWaitMs(1000), 0);
  assert.equal(customAdRenderWaitMs(1200), 0);
  assert.equal(customAdRenderWaitMs(200, 500), 300);
  assert.equal(customAdRenderWaitMs(0, 0), 0);
});

test('custom ad link must be http or https', () => {
  assert.equal(parseCustomAdUrl(' https://offer.example/a '), 'https://offer.example/a');
  assert.equal(parseCustomAdUrl('http://offer.example'), 'http://offer.example');
  assert.equal(parseCustomAdUrl('offer.example'), null);
  assert.equal(parseCustomAdUrl(''), null);
});

test('custom ad form requires type, image, and link', () => {
  assert.equal(customAdFormError({}), 'Choose Banner or Native.');
  assert.equal(customAdFormError({ type: 'banner' }), 'Add an image.');
  assert.equal(
    customAdFormError({ type: 'banner', hasImage: true, linkUrl: 'ftp://x' }),
    'Enter a link that starts with http:// or https://.'
  );
  assert.equal(
    customAdFormError({ type: 'native', hasImage: true, linkUrl: 'https://offer.example' }),
    null
  );
});

test('incomplete custom ads are dropped, and inactive ads stay in the admin list', () => {
  assert.deepEqual(
    parseCustomAds([
      banner,
      { ...native, active: false },
      { id: 'bad', type: 'banner', image_path: '', link_url: 'https://x.example', active: true },
    ]),
    [banner, { ...native, active: false }]
  );
});

test('System Settings counts active ads of each type against every ad of that type', () => {
  const ads = [
    banner,
    { ...banner, id: 'ad-3', active: false },
    native,
    { ...native, id: 'ad-4', active: false },
    { ...native, id: 'ad-5', active: true },
  ];
  assert.deepEqual(customAdTypeCounts(ads, 'banner'), { active: 1, total: 2 });
  assert.deepEqual(customAdTypeCounts(ads, 'native'), { active: 2, total: 3 });
  assert.equal(customAdTypeActiveLabel(ads, 'banner'), 'Banner: 1 of 2 active');
  assert.equal(customAdTypeActiveLabel([], 'native'), 'Native: 0 of 0 active');
});

test('Custom Ads tabs group All, Banner, and Native', () => {
  const ads = [banner, native, { ...banner, id: 'ad-3', active: false }];
  assert.equal(customAdListTabLabel('all'), 'All');
  assert.equal(customAdListTabLabel('banner'), 'Banner');
  assert.equal(customAdListTabLabel('native'), 'Native');
  assert.deepEqual(
    customAdsForTab(ads, 'all').map((ad) => ad.id),
    ['ad-1', 'ad-2', 'ad-3']
  );
  assert.deepEqual(
    customAdsForTab(ads, 'banner').map((ad) => ad.id),
    ['ad-1', 'ad-3']
  );
  assert.deepEqual(
    customAdsForTab(ads, 'native').map((ad) => ad.id),
    ['ad-2']
  );
});

test('a custom ad click stores the ad id and type', () => {
  assert.deepEqual(customAdClickActivity(banner), {
    source: 'banner',
    metadata: { ad_id: 'ad-1', ad_type: 'banner' },
  });
  assert.deepEqual(customAdClickActivity(native), {
    source: 'native',
    metadata: { ad_id: 'ad-2', ad_type: 'native' },
  });
});

test('the web slot picks one active ad of the matching type at random', () => {
  const ads = [banner, native, { ...banner, id: 'ad-3', active: true }];
  assert.equal(pickCustomAd(ads, 'banner', 0)?.id, 'ad-1');
  assert.equal(pickCustomAd(ads, 'banner', 0.6)?.id, 'ad-3');
  assert.equal(pickCustomAd(ads, 'native', 0)?.id, 'ad-2');
  assert.equal(pickCustomAd([{ ...banner, active: false }], 'banner', 0), null);
});
