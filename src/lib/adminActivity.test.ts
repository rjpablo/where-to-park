import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVITY_TYPES, activityLabel } from './activity.ts';
import {
  activityFeedCountLabel,
  activityTypeFilterSummary,
  activityTypesForFeed,
  recentLogActivityTypes,
  buildActivityTypeOptions,
  actorDisplay,
  activityActorProfilePath,
  DEFAULT_ACTIVITY_RANGE,
  formatPct,
  parseActivityRangePreset,
  parseAdminGuestProfile,
  parseAdminUserProfile,
  navAppLabel,
  parseActivityFeed,
  parseActivityOverview,
  parseListingDetail,
  parseListingSummary,
  sourceLabel,
} from './adminActivity.ts';

test('parseActivityOverview parses summary, byType, and daily', () => {
  const parsed = parseActivityOverview({
    success: true,
    summary: {
      active_actors: 12,
      active_users: 5,
      active_guests: 7,
      sign_ups: 2,
      searches: 40,
      listing_views: 25,
      listing_navigates: 10,
      reservations: 3,
    },
    by_type: [{ activity_type: 'listing_view', total: 25, unique_actors: 9 }],
    daily: [{ day: '2026-12-18', searches: 10, listing_views: 8, listing_navigates: 3, sign_ups: 1 }],
  });
  assert.ok(parsed);
  assert.equal(parsed.summary.activeActors, 12);
  assert.equal(parsed.summary.activeGuests, 7);
  assert.equal(parsed.byType[0].activityType, 'listing_view');
  assert.equal(parsed.daily[0].day, '2026-12-18');
  assert.equal(parseActivityOverview({ error: 'Permission denied' }), null);
});

test('parseListingSummary parses paged rows and navRatePct', () => {
  const parsed = parseListingSummary({
    success: true,
    total_count: 1,
    items: [
      {
        location_id: 'loc-1',
        location_name: 'Burnham Park Lot',
        views: 20,
        unique_viewers: 14,
        navigates: 5,
        nav_rate_pct: 25,
        shortcuts_added: 2,
        reservations: 1,
        reviews: 1,
        chats: 0,
        total_events: 29,
      },
    ],
  });
  assert.ok(parsed);
  assert.equal(parsed.totalCount, 1);
  assert.equal(parsed.items[0].navRatePct, 25);
  assert.equal(formatPct(parsed.items[0].navRatePct), '25%');
});

test('parseListingDetail parses counts, sources, navApps, and daily', () => {
  const parsed = parseListingDetail({
    success: true,
    location_id: 'loc-1',
    location_name: 'Session Rd',
    counts: {
      views: 10,
      unique_viewers: 8,
      navigates: 4,
      navigates_from_details: 3,
      navigates_from_list: 1,
      nav_rate_pct: 40,
      shortcuts_added: 1,
      shortcuts_removed: 0,
      tab_views: 2,
      photo_opens: 3,
      reviews: 1,
      reports: 0,
      reserve_starts: 2,
      reservations: 1,
      chat_opens: 1,
      chat_messages: 2,
    },
    sources: [{ source: 'map_pin', count: 6 }],
    nav_apps: [{ nav_app: 'waze', count: 3 }],
    daily: [{ day: '2026-12-18', views: 10, navigates: 4 }],
  });
  assert.ok(parsed);
  assert.equal(parsed.counts.navigatesFromDetails, 3);
  assert.equal(parsed.sources[0].source, 'map_pin');
  assert.equal(sourceLabel(parsed.sources[0].source), 'Map pin');
  assert.equal(navAppLabel(parsed.navApps[0].navApp), 'Waze');
});

test('parseActivityFeed and actorDisplay handle signed-in users and guests', () => {
  const parsed = parseActivityFeed({
    success: true,
    has_more: true,
    items: [
      {
        id: 42,
        activity_type: 'listing_view',
        user_id: null,
        user_name: null,
        device_id: 'd1234567890abcdef',
        location_id: 'loc-1',
        location_name: 'Test Lot',
        platform: 'android',
        source: 'map_pin',
        metadata: {},
        created_at: '2026-12-18T00:00:00Z',
      },
    ],
  });
  assert.ok(parsed);
  assert.equal(parsed.hasMore, true);
  assert.equal(actorDisplay(parsed.items[0]), 'Guest (d1234567)');
  assert.equal(
    actorDisplay({ userId: 'u1', userName: 'RJ', deviceId: 'd1234567890' }),
    'RJ'
  );
  assert.equal(buildActivityTypeOptions(ACTIVITY_TYPES, activityLabel).length, 26);
});

test('activity type multi-select: all, none, and a subset', () => {
  const all = ['listing_view', 'listing_navigate', 'sign_in'];
  assert.equal(activityTypeFilterSummary(all, all, activityLabel), 'All activities');
  assert.equal(activityTypesForFeed(all, all), null);
  assert.equal(activityTypeFilterSummary([], all, activityLabel), 'No activities');
  assert.deepEqual(activityTypesForFeed([], all), []);
  assert.equal(
    activityTypeFilterSummary(['listing_navigate'], all, activityLabel),
    'Navigate'
  );
  assert.deepEqual(activityTypesForFeed(['sign_in', 'listing_view'], all), [
    'listing_view',
    'sign_in',
  ]);
  assert.equal(activityTypeFilterSummary(['listing_view', 'sign_in'], all, activityLabel), '2 activities');
});

test('recent log names how many events are in the list', () => {
  assert.equal(activityFeedCountLabel(0), '0 events');
  assert.equal(activityFeedCountLabel(1), '1 event');
  assert.equal(activityFeedCountLabel(12), '12 events');
  assert.equal(activityFeedCountLabel(12.9), '12 events');
});

test('activity date menus start on Today, and signed-in and guest actors open a profile', () => {
  assert.equal(DEFAULT_ACTIVITY_RANGE, 'today');
  assert.equal(parseActivityRangePreset(undefined), 'today');
  assert.equal(parseActivityRangePreset('last7'), 'last7');
  assert.equal(parseActivityRangePreset('nope'), 'today');
  assert.equal(
    activityActorProfilePath('9cccb838-245c-447b-af68-96b128628381'),
    '/admin/user/9cccb838-245c-447b-af68-96b128628381?tab=activities'
  );
  assert.equal(
    activityActorProfilePath(null, 'd1234567890abcdef'),
    '/admin/guest/d1234567890abcdef?tab=activities'
  );
  assert.equal(activityActorProfilePath(null), null);
  assert.equal(activityActorProfilePath(null, 'short'), null);
  assert.equal(activityActorProfilePath('guest-device'), null);
  const guest = parseAdminGuestProfile({ success: true, device_id: 'd1234567890abcdef' });
  assert.ok(guest);
  assert.equal(guest.deviceId, 'd1234567890abcdef');
  assert.equal(parseAdminGuestProfile({ error: 'not_found' }), null);
  const profile = parseAdminUserProfile({
    success: true,
    id: '9cccb838-245c-447b-af68-96b128628381',
    display_name: 'Joe',
    avatar_url: null,
    account_type: 'operator',
    is_admin: true,
  });
  assert.ok(profile);
  assert.equal(profile.displayName, 'Joe');
  assert.equal(profile.accountType, 'operator');
  assert.equal(profile.isAdmin, true);
  assert.equal(parseAdminUserProfile({ error: 'Permission denied' }), null);
});

test('recent log hides activity types that logging has turned off', () => {
  const all = ['listing_view', 'listing_navigate', 'sign_in'];
  const shown = recentLogActivityTypes(all, ['sign_in'], all);
  assert.deepEqual(shown.options, ['listing_view', 'listing_navigate']);
  assert.deepEqual(shown.selection, ['listing_view', 'listing_navigate']);
  assert.deepEqual(shown.filter, ['listing_view', 'listing_navigate']);
  const subset = recentLogActivityTypes(['listing_navigate', 'sign_in'], ['sign_in'], all);
  assert.deepEqual(subset.selection, ['listing_navigate']);
  assert.deepEqual(subset.filter, ['listing_navigate']);
  assert.equal(recentLogActivityTypes(all, [], all).filter, null);
});
