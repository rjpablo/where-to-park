import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canManageListingPhotos,
  collectionImages,
  FROM_REVIEW_LABEL,
  listingPhotoWrites,
  moveListingPhoto,
  photoDropIndex,
  reorderListingPhotos,
  sortCollection,
} from './photoCollection.ts';

const rows = [
  {
    id: 'r1',
    source: 'review',
    storage_path: 'rev/1.jpg',
    source_rank: 1,
    cover_rank: 1,
    sort_order: 0,
    created_at: '2026-10-31T01:00:00Z',
  },
  {
    id: 'o2',
    source: 'listing',
    storage_path: 'loc/2.jpg',
    source_rank: 0,
    cover_rank: 1,
    sort_order: 1,
  },
  {
    id: 'o1',
    source: 'listing',
    storage_path: 'loc/1.jpg',
    source_rank: 0,
    cover_rank: 0,
    sort_order: 5,
  },
  {
    id: 'r0',
    source: 'review',
    storage_path: 'rev/0.jpg',
    source_rank: 1,
    cover_rank: 1,
    sort_order: 0,
    created_at: '2026-10-30T01:00:00Z',
  },
];
const url = (source: string, path: string) => `https://x/${source}/${path}`;

test('operator photos first (cover first), then review photos oldest first', () => {
  assert.deepEqual(
    sortCollection(rows).map((r) => r.id),
    ['o1', 'o2', 'r0', 'r1']
  );
});

test('review photos are marked; URLs per source; rows without a URL dropped', () => {
  const imgs = collectionImages(rows, url);
  assert.deepEqual(
    imgs.map((i) => [i.key, i.label ?? null, i.fromReview]),
    [
      ['op-o1', null, false],
      ['op-o2', null, false],
      ['rv-r0', FROM_REVIEW_LABEL, true],
      ['rv-r1', FROM_REVIEW_LABEL, true],
    ]
  );
  assert.equal(imgs[2].uri, 'https://x/review/rev/0.jpg');
  assert.equal(collectionImages(rows, (s) => (s === 'review' ? null : 'u')).length, 2);
  assert.deepEqual(collectionImages(null, url), []);
});

test('only an owner or manager can change listing photos', () => {
  assert.equal(canManageListingPhotos('owner'), true);
  assert.equal(canManageListingPhotos('manager'), true);
  assert.equal(canManageListingPhotos('staff'), false);
  assert.equal(canManageListingPhotos(null), false);
});

test('listing photos swap; review photos stay put; the first becomes the cover', () => {
  const photos = [
    { id: 'a', fromReview: false },
    { id: 'b', fromReview: false },
    { id: 'c', fromReview: true },
  ];
  assert.deepEqual(
    moveListingPhoto(photos, 1, -1).map((p) => p.id),
    ['b', 'a', 'c']
  );
  assert.equal(moveListingPhoto(photos, 0, -1), photos);
  assert.equal(moveListingPhoto(photos, 1, 1), photos);
  assert.equal(moveListingPhoto(photos, 2, -1), photos);
  assert.deepEqual(listingPhotoWrites(['b', 'a']), [
    { id: 'b', sortOrder: 0, isCover: true },
    { id: 'a', sortOrder: 1, isCover: false },
  ]);
});

test('drag reorders listing photos and leaves review photos in place', () => {
  const photos = [
    { id: 'a', fromReview: false },
    { id: 'b', fromReview: false },
    { id: 'c', fromReview: false },
    { id: 'r', fromReview: true },
  ];
  assert.deepEqual(
    reorderListingPhotos(photos, 0, 2).map((p) => p.id),
    ['b', 'c', 'a', 'r']
  );
  assert.deepEqual(
    reorderListingPhotos(photos, 2, 0).map((p) => p.id),
    ['c', 'a', 'b', 'r']
  );
  assert.equal(reorderListingPhotos(photos, 1, 1), photos);
  assert.equal(reorderListingPhotos(photos, 0, 3), photos);
  assert.equal(photoDropIndex(10, 10, 100, 4, 3, 4), 0);
  assert.equal(photoDropIndex(110, 10, 100, 4, 3, 4), 1);
  assert.equal(photoDropIndex(10, 110, 100, 4, 3, 4), 3);
  assert.equal(photoDropIndex(10, 110, 100, 4, 3, 2), 1);
  assert.equal(photoDropIndex(10, 10, 100, 4, 3, 0), -1);
});
