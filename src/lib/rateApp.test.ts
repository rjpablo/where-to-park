import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_RATE_PROMPT,
  RATE_LATER_MS,
  afterRateLater,
  afterSentToStore,
  markNavigatePending,
  onReturnFromNavigate,
  parseRatePrompt,
} from './rateApp.ts';

const DAY = 24 * 60 * 60 * 1000;

test('parseRatePrompt keeps a saved prompt and drops junk', () => {
  assert.deepEqual(parseRatePrompt(null), EMPTY_RATE_PROMPT);
  assert.deepEqual(parseRatePrompt('nope'), EMPTY_RATE_PROMPT);
  assert.deepEqual(
    parseRatePrompt(JSON.stringify({ pendingReturn: true, laterUntil: 5, sentToStore: false })),
    { pendingReturn: true, laterUntil: 5, sentToStore: false }
  );
  assert.deepEqual(parseRatePrompt(JSON.stringify({ laterUntil: 'soon', sentToStore: 1 })), {
    pendingReturn: false,
    laterUntil: null,
    sentToStore: false,
  });
});

test('a return from Navigate shows the prompt once the later window has passed', () => {
  const pending = markNavigatePending(EMPTY_RATE_PROMPT);
  assert.equal(onReturnFromNavigate(pending, 1_000).show, true);
  assert.equal(onReturnFromNavigate(EMPTY_RATE_PROMPT, 1_000).show, false);

  const waiting = afterRateLater(pending, 0);
  assert.equal(waiting.laterUntil, RATE_LATER_MS);
  assert.equal(RATE_LATER_MS, 14 * DAY);
  const early = onReturnFromNavigate(markNavigatePending(waiting), RATE_LATER_MS - 1);
  assert.equal(early.show, false);
  assert.equal(early.record.pendingReturn, false);

  const due = onReturnFromNavigate(
    markNavigatePending({ ...waiting, pendingReturn: false }),
    RATE_LATER_MS
  );
  assert.equal(due.show, true);
});

test('opening the Play Store ends the asks', () => {
  const done = afterSentToStore(markNavigatePending(EMPTY_RATE_PROMPT));
  assert.equal(done.sentToStore, true);
  assert.equal(done.pendingReturn, false);
  assert.equal(markNavigatePending(done), done);
  assert.equal(onReturnFromNavigate({ ...done, pendingReturn: true }, 10).show, false);
});
