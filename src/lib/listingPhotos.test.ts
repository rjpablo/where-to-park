import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_LISTING_PHOTOS,
  appendListingPhotos,
  listingCoverId,
  listingPhotoRoom,
  listingPhotoUploads,
  orderListingPhotos,
  removeListingPhoto,
  removedListingPhotos,
} from './listingPhotos.ts';
import type { ProcessedImage } from '../utils/processImage.ts';

function image(name: string): ProcessedImage {
  return { uri: `file://${name}`, base64: 'abc', contentType: 'image/jpeg', filename: 'photo.jpg' };
}

test('appendListingPhotos keeps the first photo and stops at the limit', () => {
  const first = appendListingPhotos([], [image('a'), image('b')], 1000);
  assert.equal(first.photos.length, 2);
  assert.equal(first.dropped, 0);
  assert.equal(first.photos[0].filename, 'facility-1000-1.jpg');
  assert.equal(listingCoverId(first.photos), null);
  assert.deepEqual(
    listingPhotoUploads(first.photos).map((photo) => photo.isCover),
    [true, false]
  );

  const existing = Array.from({ length: MAX_LISTING_PHOTOS - 1 }, (_, i) => ({
    key: `k-${i}`,
    uri: '',
    base64: '',
    contentType: 'image/jpeg' as const,
    filename: `facility-${i}.jpg`,
    savedId: `id-${i}`,
  }));
  const full = appendListingPhotos(existing, [image('c'), image('d')], 2000);
  assert.equal(full.photos.length, MAX_LISTING_PHOTOS);
  assert.equal(full.dropped, 1);
  assert.equal(listingPhotoRoom(full.photos.length), 0);
});

test('removeListingPhoto drops one photo and the next one becomes the cover upload', () => {
  const { photos } = appendListingPhotos([], [image('a'), image('b')], 1000);
  const left = removeListingPhoto(photos, photos[0].key);
  assert.equal(left.length, 1);
  assert.equal(listingPhotoUploads(left)[0].isCover, true);
});

test('orderListingPhotos puts the cover first', () => {
  assert.deepEqual(
    orderListingPhotos([
      { id: 'b', is_cover: false },
      { id: 'a', is_cover: true },
    ]).map((row) => row.id),
    ['a', 'b']
  );
});

test('removedListingPhotos is the saved photos the form no longer has', () => {
  const initial = [
    { id: 'a', path: 'loc/a.jpg' },
    { id: 'b', path: 'loc/b.jpg' },
  ];
  const current = [
    {
      key: 'a',
      uri: '',
      base64: '',
      contentType: 'image/jpeg',
      filename: 'a.jpg',
      savedId: 'a',
      savedPath: 'loc/a.jpg',
    },
  ];
  assert.deepEqual(removedListingPhotos(initial, current), [{ id: 'b', path: 'loc/b.jpg' }]);
});

test('listingCoverId points at a saved first photo', () => {
  assert.equal(
    listingCoverId([
      {
        key: 'a',
        uri: '',
        base64: '',
        contentType: 'image/jpeg',
        filename: 'a.jpg',
        savedId: 'a',
      },
    ]),
    'a'
  );
});
