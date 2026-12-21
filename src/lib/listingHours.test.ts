import assert from 'node:assert/strict';
import test from 'node:test';
import {
  describeListingHours,
  isListingClosed,
  isListingOpenAt,
  listingClock,
  listingHoursIssue,
} from './listingHours.ts';

test('listing hours default to a start and end, and all day clears them', () => {
  assert.deepEqual(listingHoursIssue(false, '', ''), {
    field: 'opens',
    message: 'Choose an opening time',
  });
  assert.equal(listingHoursIssue(false, '08:00', '')?.field, 'closes');
  assert.equal(listingHoursIssue(false, '08:00', '18:30'), null);
  assert.equal(listingHoursIssue(true, '', ''), null);
  assert.equal(describeListingHours(false, '08:00', '18:00'), '8:00 AM – 6:00 PM');
  assert.equal(describeListingHours(false, '00:15', '12:00'), '12:15 AM – 12:00 PM');
  assert.equal(describeListingHours(true, null, null), 'Open all day');
  assert.equal(describeListingHours(false, null, null), '');
  assert.equal(listingClock('8:05:00'), '08:05');
});

test('isListingOpenAt evaluates daytime, 24h, overnight, and unset hours in Asia/Manila', () => {
  // 2026-12-20T02:00:00Z = 2026-12-20 10:00 Asia/Manila (Sunday 10:00 AM)
  const sun10am = new Date('2026-12-20T02:00:00Z');
  // 2026-12-20T10:00:00Z = 2026-12-20 18:00 Asia/Manila (Sunday 6:00 PM)
  const sun6pm = new Date('2026-12-20T10:00:00Z');
  // 2026-12-19T19:00:00Z = 2026-12-20 03:00 Asia/Manila (Sunday 3:00 AM)
  const sun3am = new Date('2026-12-19T19:00:00Z');
  // 2026-12-20T15:30:00Z = 2026-12-20 23:30 Asia/Manila (Sunday 11:30 PM)
  const sun1130pm = new Date('2026-12-20T15:30:00Z');

  // 24-hour listing is always open
  assert.equal(isListingOpenAt({ open_all_day: true, opens_at: null, closes_at: null }, sun3am), true);
  // Unset hours count as open
  assert.equal(isListingOpenAt({ open_all_day: false, opens_at: null, closes_at: null }, sun3am), true);
  // Equal open/close counts as open
  assert.equal(isListingOpenAt({ open_all_day: false, opens_at: '00:00', closes_at: '00:00' }, sun3am), true);

  // Daytime schedule 08:00 - 18:00
  const daytime = { open_all_day: false, opens_at: '08:00:00', closes_at: '18:00:00' };
  assert.equal(isListingOpenAt(daytime, sun10am), true);
  assert.equal(isListingOpenAt(daytime, sun6pm), false);
  assert.equal(isListingOpenAt(daytime, sun3am), false);

  // Overnight / past-midnight schedule 18:00 - 06:00
  const overnight = { open_all_day: false, opens_at: '18:00:00', closes_at: '06:00:00' };
  assert.equal(isListingOpenAt(overnight, sun6pm), true);
  assert.equal(isListingOpenAt(overnight, sun1130pm), true);
  assert.equal(isListingOpenAt(overnight, sun3am), true);
  assert.equal(isListingOpenAt(overnight, sun10am), false);

  // isListingClosed respects explicit server flag and falls back to hours
  assert.equal(isListingClosed({ is_closed: true, open_all_day: true }, sun10am), true);
  assert.equal(isListingClosed({ is_closed: false, ...daytime }, sun3am), false);
  assert.equal(isListingClosed(daytime, sun3am), true);
  assert.equal(isListingClosed(daytime, sun10am), false);
});
