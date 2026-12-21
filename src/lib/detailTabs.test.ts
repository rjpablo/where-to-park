import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canViewListingActivities,
  DEFAULT_DETAIL_TAB,
  DETAIL_TABS,
  detailTabsFor,
  gridCellSize,
  tabLabel,
} from './detailTabs.ts';

test('tabs: Rates first and selected, then Reviews and Photos, About last', () => {
  assert.equal(DEFAULT_DETAIL_TAB, 'rates');
  assert.deepEqual(
    DETAIL_TABS.map((t) => t.key),
    ['rates', 'reviews', 'photos', 'about']
  );
  assert.equal(tabLabel('rates', 3, 4), 'Rates');
  assert.equal(tabLabel('reviews', 3, 4), 'Reviews (3)');
  assert.equal(tabLabel('photos', 3, 4), 'Photos (4)');
  assert.equal(tabLabel('about', 3, 4), 'About');
  assert.equal(tabLabel('reviews', 0, 0), 'Reviews');
  assert.equal(tabLabel('photos', 0, 0), 'Photos');
});

test('grid cells are square and fit the width', () => {
  assert.equal(gridCellSize(364), 118); // 3 × 118 + 2 × 4 = 362 ≤ 364
  assert.equal(gridCellSize(272), 88);
  assert.equal(gridCellSize(0), 0);
});

test('Activities tab: last, only for admins and the listing owner/manager', () => {
  assert.deepEqual(
    detailTabsFor(false).map((t) => t.key),
    ['rates', 'reviews', 'photos', 'about']
  );
  assert.deepEqual(
    detailTabsFor(true).map((t) => t.key),
    ['rates', 'reviews', 'photos', 'about', 'activities']
  );
  assert.equal(tabLabel('activities', 3, 4), 'Activities');

  assert.equal(canViewListingActivities(true, null), true);
  assert.equal(canViewListingActivities(true, 'staff'), true);
  assert.equal(canViewListingActivities(false, 'owner'), true);
  assert.equal(canViewListingActivities(false, 'manager'), true);
  assert.equal(canViewListingActivities(false, 'staff'), false);
  assert.equal(canViewListingActivities(false, null), false);
  assert.equal(canViewListingActivities(undefined, undefined), false);
});
