import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MEMBER_MARKS, YARD_MARKS, atOwnLimit, marksToClose } from '../src/parking.ts';

const marks = (count: number, fresh: boolean, confirmedAt = 0) =>
  Array.from({ length: count }, (_, index) => ({
    id: `${fresh ? 'fresh' : 'old'}-${confirmedAt + index}`,
    fresh,
    confirmedAt: confirmedAt + index,
  }));

test('only a resident is held to a few fresh marks', () => {
  assert.equal(atOwnLimit(false, MEMBER_MARKS - 1), false);
  assert.equal(atOwnLimit(false, MEMBER_MARKS), true);
  assert.equal(atOwnLimit(true, MEMBER_MARKS), false);
  assert.equal(atOwnLimit(true, YARD_MARKS), false);
});

test('nothing closes while one more mark fits the yard', () => {
  assert.deepEqual(marksToClose([]), []);
  assert.deepEqual(marksToClose(marks(YARD_MARKS - 1, false)), []);
});

test('a full yard closes its oldest old marks, as many as one more needs', () => {
  const young = marks(1, false, 500);
  const oldest = marks(1, false, 100);
  assert.deepEqual(marksToClose([...young, ...marks(YARD_MARKS - 2, true), ...oldest]), ['old-100']);
  assert.deepEqual(marksToClose([...young, ...marks(YARD_MARKS - 1, true), ...oldest]), ['old-100', 'old-500']);
});

test('a yard full of fresh marks has no room', () => {
  assert.equal(marksToClose(marks(YARD_MARKS, true)), null);
});
