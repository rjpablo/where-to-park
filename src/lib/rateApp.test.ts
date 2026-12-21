import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_RATE_PROMPT,
  RATE_LATER_MS,
  afterRateLater,
  afterSentToStore,
  onAnsweredYes,
  parseRatePrompt,
  pendingRatePrompt,
} from './rateApp.ts';

const DAY = 24 * 60 * 60 * 1000;

test('parseRatePrompt keeps a saved prompt and drops junk', () => {
  assert.deepEqual(parseRatePrompt(null), EMPTY_RATE_PROMPT);
  assert.deepEqual(parseRatePrompt('nope'), EMPTY_RATE_PROMPT);
  assert.deepEqual(
    parseRatePrompt(JSON.stringify({ pendingPrompt: true, laterUntil: 5, sentToStore: false })),
    { pendingPrompt: true, laterUntil: 5, sentToStore: false }
  );
  assert.deepEqual(parseRatePrompt(JSON.stringify({ pendingReturn: true, laterUntil: 'soon' })), {
    pendingPrompt: false,
    laterUntil: null,
    sentToStore: false,
  });
});

test('the first Yes shows the prompt, and a later Yes waits out the window', () => {
  const first = onAnsweredYes(EMPTY_RATE_PROMPT, 1_000);
  assert.equal(first.show, true);
  assert.equal(first.record.pendingPrompt, true);
  assert.equal(pendingRatePrompt(EMPTY_RATE_PROMPT, 1_000).show, false);

  const waiting = afterRateLater(first.record, 0);
  assert.equal(waiting.pendingPrompt, false);
  assert.equal(waiting.laterUntil, RATE_LATER_MS);
  assert.equal(RATE_LATER_MS, DAY);
  const early = onAnsweredYes(waiting, RATE_LATER_MS - 1);
  assert.equal(early.show, false);
  assert.equal(early.record.pendingPrompt, false);

  const due = onAnsweredYes(waiting, RATE_LATER_MS);
  assert.equal(due.show, true);
  assert.equal(due.record.pendingPrompt, true);
});

test('a Yes that was not settled shows again the next time the app is open', () => {
  const pending = onAnsweredYes(EMPTY_RATE_PROMPT, 1_000).record;
  assert.equal(pendingRatePrompt(pending, 2_000).show, true);
  const held = afterRateLater(pending, 0);
  const early = pendingRatePrompt({ ...held, pendingPrompt: true }, RATE_LATER_MS - 1);
  assert.equal(early.show, false);
  assert.equal(early.record.pendingPrompt, false);
});

test('opening the Play Store ends the asks', () => {
  const done = afterSentToStore(onAnsweredYes(EMPTY_RATE_PROMPT, 1).record);
  assert.equal(done.sentToStore, true);
  assert.equal(done.pendingPrompt, false);
  assert.equal(onAnsweredYes(done, 10).show, false);
  assert.equal(pendingRatePrompt({ ...done, pendingPrompt: true }, 10).show, false);
});
