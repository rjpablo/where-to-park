import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  OVERNIGHT_SAVE_FIRST,
  overnightContinueIssue,
  overnightError,
  overnightIssue,
  overnightAllowedLabel,
  overnightReviewLabel,
  overnightWindowLabel,
  overnightSaveArgs,
  overnightSaveMessage,
  overnightTimeText,
} from './overnight.ts';

test('overnight times keep hours and minutes', () => {
  assert.equal(overnightTimeText('22:00:00'), '22:00');
  assert.equal(overnightTimeText('6:05'), '06:05');
  assert.equal(overnightTimeText(null), '');
});

test('overnight requires a window and a price only when it is on', () => {
  assert.equal(overnightError(false, '', '', ''), null);
  assert.match(overnightError(true, '', '06:00', '200') || '', /start/);
  assert.match(overnightError(true, '22:00', 'bad', '200') || '', /end/);
  assert.match(overnightError(true, '22:00', '22:00', '200') || '', /different/);
  assert.match(overnightError(true, '22:00', '06:00', '0') || '', /price/);
  assert.equal(overnightError(true, '22:00', '06:00', '200'), null);
});

test('overnightIssue names the field the form should outline', () => {
  assert.equal(overnightIssue(false, '', '', ''), null);
  assert.equal(overnightIssue(true, '', '06:00', '200')?.field, 'overnightStart');
  assert.equal(overnightIssue(true, '22:00', 'bad', '200')?.field, 'overnightEnd');
  assert.equal(overnightIssue(true, '22:00', '22:00', '200')?.field, 'overnightEnd');
  assert.equal(overnightIssue(true, '22:00', '06:00', '0')?.field, 'overnightPrice');
});

test('overnight stays on the step until the hours and price are saved', () => {
  assert.equal(overnightContinueIssue(false, true, '', '', ''), null);
  assert.equal(overnightContinueIssue(true, false, '22:00', '06:00', '200'), null);
  assert.equal(overnightContinueIssue(true, true, '', '06:00', '200')?.field, 'overnightStart');
  assert.equal(
    overnightContinueIssue(true, true, '22:00', '06:00', '200')?.message,
    OVERNIGHT_SAVE_FIRST
  );
});

test('overnight save args and the review line', () => {
  assert.deepEqual(overnightSaveArgs(true, ' 22:00 ', '06:00', '200'), {
    p_enabled: true,
    p_start: '22:00',
    p_end: '06:00',
    p_amount: 200,
  });
  assert.deepEqual(overnightSaveArgs(false, '', '', ''), {
    p_enabled: false,
    p_start: null,
    p_end: null,
    p_amount: null,
  });
  assert.equal(overnightReviewLabel(false, '22:00', '06:00', '200'), 'Off');
  assert.equal(overnightReviewLabel(true, '22:00:00', '6:00', '200'), '200 from 10:00 PM to 6:00 AM');
  assert.equal(overnightWindowLabel('19:00:00', '06:00'), 'from 7:00 PM to 6:00 AM');
  assert.equal(overnightAllowedLabel(true, '19:00', '06:30'), 'Overnight Allowed (7PM-6:30AM)');
  assert.equal(overnightAllowedLabel(true, '07:00', '00:15'), 'Overnight Allowed (7AM-12:15AM)');
  assert.equal(overnightAllowedLabel(false, '19:00', '06:30'), null);
  assert.equal(overnightAllowedLabel(true, '19:00', ''), null);
  assert.equal(overnightWindowLabel('19:00', ''), null);
  assert.match(overnightSaveMessage('overnight_times'), /different/);
  assert.equal(overnightSaveMessage('other', 'Could not save overnight.'), 'Could not save overnight.');
});
