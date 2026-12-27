import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR, rewardClock } from '../reward-clock.js';
test('one hour maximum, no silent restart and no catch-up', () => {
  let state = rewardClock(null, 0, 2, 100, true);
  state = rewardClock(state, HOUR / 2, 2, 100);
  assert.equal(state.earned, '100');
  state = rewardClock(state, 3 * HOUR, 2, 100);
  assert.equal(state.earned, '200');
  state = rewardClock(state, 10 * HOUR, 2, 100, true);
  assert.equal(state.earned, '200');
  assert.equal(rewardClock(state, 11 * HOUR, 2, 100).earned, '400');
});
test('partial hours and building changes use the previous rate until the event', () => {
  let a = rewardClock(null, 0, 1, 1, true);
  a = rewardClock(a, HOUR / 2, 3, 1, true);
  assert.equal(a.earned, '0');
  a = rewardClock(a, HOUR, 0, 1);
  assert.equal(a.earned, '2');
  assert.equal(rewardClock(a, 2 * HOUR, 5, 1).earned, '2');
  assert.equal(rewardClock(a, 0, 0, 1).at, HOUR);
});
