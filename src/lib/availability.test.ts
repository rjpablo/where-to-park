import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  availableSlots,
  combinedSpotLabel,
  freeSpaces,
  heldPreview,
  manualCountsError,
  omitsSpotCount,
  searchSummary,
  spotsLabel,
  totalAvailableSlots,
} from './availability.ts';

test('count listings contribute their free slots; open/full contribute 0', () => {
  assert.equal(availableSlots({ tracking_mode: 'count', available_count: 7 }), 7);
  assert.equal(availableSlots({ tracking_mode: 'slots', available_count: 2 }), 2);
  assert.equal(availableSlots({ tracking_mode: 'open_full', available_count: 30 }), 0);
  assert.equal(availableSlots({ tracking_mode: 'count', available_count: null }), 0);
  assert.equal(availableSlots({ tracking_mode: 'count', available_count: -3 }), 0);
});

test('totals add up', () => {
  assert.equal(
    totalAvailableSlots([
      { tracking_mode: 'count', available_count: 5 },
      { tracking_mode: 'count', available_count: 8 },
      { tracking_mode: 'open_full', available_count: 1 },
    ]),
    13
  );
  assert.equal(totalAvailableSlots([]), 0);
});

test('untracked listings add a plus; several of them count as one less than their number', () => {
  const tracked = { tracking_mode: 'count' as const, available_count: 4, open_status: true };
  const open = { tracking_mode: 'open_full' as const, available_count: null, open_status: true };
  assert.equal(omitsSpotCount(tracked), false);
  assert.equal(omitsSpotCount(open), true);
  assert.equal(omitsSpotCount({ ...open, open_status: false }), false);
  assert.equal(combinedSpotLabel(4, 0), '4');
  assert.equal(combinedSpotLabel(4, 1), '4+');
  assert.equal(combinedSpotLabel(4, 3), '6+');
  assert.equal(
    searchSummary([tracked, open, open, open]),
    '4 listings · 6+ spots available'
  );
  assert.equal(
    searchSummary([open]),
    '1 listing · 0+ spots available'
  );
  assert.equal(searchSummary([tracked]), '1 listing · 4 spots available');
});

test('summary line wording', () => {
  assert.equal(searchSummary([]), 'No listings found');
  assert.equal(
    searchSummary([{ tracking_mode: 'count', available_count: 1 }]),
    '1 listing · 1 spot available'
  );
  assert.equal(
    searchSummary([
      { tracking_mode: 'count', available_count: 40 },
      { tracking_mode: 'count', available_count: 8 },
      { tracking_mode: 'open_full', available_count: 0 },
    ]),
    '3 listings · 48+ spots available'
  );
});

test('spotsLabel: free count only, singular for 1, Unknown when missing', () => {
  assert.equal(spotsLabel(0), '0 spots');
  assert.equal(spotsLabel(1), '1 spot');
  assert.equal(spotsLabel(12), '12 spots');
  assert.equal(spotsLabel('3'), '3 spots');
  assert.equal(spotsLabel(null), 'Unknown');
  assert.equal(spotsLabel(undefined), 'Unknown');
  assert.equal(spotsLabel(NaN), 'Unknown');
  assert.equal(spotsLabel(-1), 'Unknown');
});

test('freeSpaces: the server free_spaces first, else the cached count; never below 0', () => {
  assert.equal(freeSpaces({ free_spaces: 9, available_count: 10 }), 9);
  assert.equal(freeSpaces({ free_spaces: 0, available_count: 10 }), 0);
  assert.equal(freeSpaces({ available_count: 7 }), 7);
  assert.equal(freeSpaces({ free_spaces: null, available_count: null }), 0);
  assert.equal(freeSpaces({ free_spaces: -2 }), 0);
});

test('slots editor: preview and errors', () => {
  assert.equal(heldPreview(79, 0, 2), 77);
  assert.equal(heldPreview(5, 4, 0), 9);
  assert.equal(heldPreview(1, 0, 3), 0);
  assert.equal(
    manualCountsError('no_longer_available'),
    "That's more spaces than are free right now."
  );
  assert.equal(manualCountsError('x'), 'x');
});

test('closed listings contribute 0 spots to summary and cluster totals', () => {
  const listings = [
    { tracking_mode: 'count' as const, available_count: 4, open_status: true, is_closed: false },
    { tracking_mode: 'count' as const, available_count: 10, open_status: true, is_closed: true },
    { tracking_mode: 'open_full' as const, available_count: null, open_status: true, is_closed: true },
  ];
  assert.equal(availableSlots(listings[1]), 0);
  assert.equal(omitsSpotCount(listings[2]), false);
  assert.equal(searchSummary(listings), '3 listings · 4 spots available');
});
