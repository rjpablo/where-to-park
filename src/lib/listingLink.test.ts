import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildListingShareUrl,
  listingDocumentDescription,
  listingDocumentTitle,
  listingPath,
  listingSeo,
  parseListingId,
} from './listingLink.ts';
import { WEB_HOST, httpsLinkOpensApp } from './appLinks.ts';

const ORIGIN = 'https://parkaboo.expo.app';
const ID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';

test('parseListingId accepts a UUID and rejects missing or invalid ids', () => {
  assert.equal(parseListingId(ID), ID);
  assert.equal(parseListingId(ID.toUpperCase()), ID);
  assert.equal(parseListingId([ID]), ID);
  assert.equal(parseListingId('  ' + ID + '  '), ID);
  assert.equal(parseListingId(undefined), null);
  assert.equal(parseListingId(''), null);
  assert.equal(parseListingId('not-a-uuid'), null);
  assert.equal(parseListingId('abc'), null);
  assert.equal(parseListingId(['', ID]), null);
});

test('listingPath and buildListingShareUrl write /location/<id>', () => {
  assert.equal(listingPath(ID), `/location/${ID}`);
  assert.equal(
    buildListingShareUrl(ORIGIN, ID),
    `https://parkaboo.expo.app/location/${ID}`
  );
  assert.equal(
    buildListingShareUrl(`${ORIGIN}/`, ID),
    `https://parkaboo.expo.app/location/${ID}`
  );
});

test('listing SEO names the listing and uses the site share image', () => {
  const seo = listingSeo(ORIGIN, { id: ID, name: 'SM Baguio Parking' });
  assert.equal(seo.title, 'SM Baguio Parking | Parkaboo');
  assert.equal(
    seo.description,
    'Parking at SM Baguio Parking. See rates, open spots, hours, and reviews on Parkaboo.'
  );
  assert.equal(seo.canonical, `https://parkaboo.expo.app/location/${ID}`);
  assert.equal(seo.image, 'https://parkaboo.expo.app/og-image.png');
  assert.equal(seo.imageWidth, 1200);
  assert.equal(seo.imageHeight, 630);
  assert.ok(seo.description.length <= 160);

  const empty = listingSeo(ORIGIN, null);
  assert.equal(empty.title, 'Listing | Parkaboo');
  assert.match(empty.description, /Parkaboo/);
  assert.equal(empty.canonical, 'https://parkaboo.expo.app/location');
});

test('listing share image path matches search SEO (public/og-image.png)', () => {
  const searchLink = readFileSync(new URL('./searchLink.ts', import.meta.url), 'utf8');
  assert.match(searchLink, /path:\s*'\/og-image\.png'/);
  const listing = listingSeo(ORIGIN, { id: ID, name: 'Lot' });
  assert.equal(listing.image, `${ORIGIN}/og-image.png`);
});

test('listingDocumentTitle and description trim the name', () => {
  assert.equal(listingDocumentTitle('  Lot A  '), 'Lot A | Parkaboo');
  assert.equal(listingDocumentTitle('   '), 'Listing | Parkaboo');
  assert.ok(listingDocumentDescription('Lot A').length <= 160);
});

test('https listing links on the public host open the app (App Links path)', () => {
  const url = buildListingShareUrl(`https://${WEB_HOST}`, ID);
  assert.equal(httpsLinkOpensApp(url), true);
  assert.equal(httpsLinkOpensApp(`https://${WEB_HOST}/location/${ID}`), true);
});

test('Listing details wires Share through the shared link builder and share sheet', () => {
  const src = readFileSync(new URL('../../app/location/[id].tsx', import.meta.url), 'utf8');
  assert.match(src, /buildListingShareUrl/);
  assert.match(src, /shareLink/);
  assert.match(src, /testID="listing-share"/);
  assert.match(src, /from ['"]\.\.\/\.\.\/src\/lib\/listingLink['"]/);
});
