import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Flight, replay, missionScore, warpFor, TIME_LIMIT_MS } from './engine.ts';

const typeAll = (f: Flight, text: string, t0 = 0, step = 100) => {
  let t = t0;
  for (const ch of text) f.apply((t += step), ch);
  return t;
};

test('clean run completes with full hull and bonus', () => {
  const f = new Flight('alpha beta gamma', 'COMMANDER');
  typeAll(f, 'alpha beta gamma');
  assert.equal(f.done, true);
  assert.equal(f.breached, false);
  assert.equal(f.hull, 100);
  assert.equal(f.maxStreak, 3);
  assert.equal(f.correctChars, 16);
  assert.equal(f.score().bonus, 1000);
});

test('uncorrected typos cost 2% hull each, corrected ones break streak only', () => {
  const f = new Flight('abc def ghi');
  typeAll(f, 'abx ');            // 1 uncorrected
  f.apply(1000, 'x'); f.apply(1100, 'Backspace');
  typeAll(f, 'def ghi', 1100);   // corrected typo in "def"
  assert.equal(f.hull, 98);
  assert.equal(f.uncorrected, 1);
  assert.deepEqual(f.wordOk, [false, false, true]);
});

test('skipping chars and overtyping both count as errors', () => {
  const f = new Flight('abcd ef gh');
  typeAll(f, 'ab ');   // 2 missing
  typeAll(f, 'efzz ', 1000); // 2 extra
  assert.equal(f.hull, 92);
  typeAll(f, 'gh', 2000); // last word auto-commits when exact
  assert.equal(f.done, true);
});

test('hull breach ends the run', () => {
  const f = new Flight(Array(60).fill('word').join(' '));
  for (let i = 0; i < 13; i++) typeAll(f, 'xxxx ', i * 1000); // 4 errors * 2% * 13 = 104%
  assert.equal(f.breached, true);
  assert.equal(f.hull, 0);
  assert.equal(f.status, 'HULL_BREACH');
});

test('warp multiplier stages', () => {
  assert.equal(warpFor(0), 1);
  assert.equal(warpFor(5), 2);
  assert.equal(warpFor(99), 5);
});

test('score formula', () => {
  assert.equal(missionScore(60, 90, 2, 500).score, Math.floor(600 * 0.81 * 2 + 500));
});

test('replay rejects empty and implausible logs', () => {
  assert.ok('error' in replay('hello world', 'CADET', [[0, ' ']]));
  const fast = [...'hello world'].map((k, i) => [i, k]);
  assert.equal((replay('hello world', 'CADET', fast) as { error: string }).error, 'VELOCITY IMPLAUSIBLE');
  const ok = [...'hello world'].map((k, i) => [i * 150, k]);
  const r = replay('hello world', 'CADET', ok);
  assert.ok('flight' in r && r.flight?.done);
});

test('30 s limit: keys after the limit are ignored and WPM is measured over 30 s', () => {
  const f = new Flight('alpha beta gamma delta', 'COMMANDER');
  typeAll(f, 'alpha ', 0, 100);          // first key t=100
  f.apply(100 + TIME_LIMIT_MS + 5, 'b'); // too late
  assert.equal(f.done, true);
  assert.equal(f.timedOut, true);
  assert.equal(f.lastT - f.startT!, TIME_LIMIT_MS);
  assert.equal(f.score().bonus, 0);
  assert.equal(Math.round(f.wpm() * 10) / 10, 2.4); // 6 chars / 5 / 0.5 min
});

test('replay of an unfinished log is scored as a time-up, not rejected', () => {
  const r = replay('alpha beta gamma', 'COMMANDER', [[0, 'a'], [100, 'l'], [200, 'p'], [300, 'h'], [400, 'a'], [500, ' ']]);
  assert.ok(!('error' in r));
  if (!('error' in r)) { assert.equal(r.flight.timedOut, true); assert.equal(r.parts.bonus, 0); }
});
