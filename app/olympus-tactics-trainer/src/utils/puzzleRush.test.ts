import test from 'node:test';
import assert from 'node:assert/strict';
import { OFFLINE_PUZZLES } from '../data/offlineBank';
import { RushRunRecord } from '../types/chess';
import {
  RUSH_MODES,
  computeRushStats,
  formatRushClock,
  getRushDifficultyForScore,
  getRushMode,
  getRushTargetRating,
  pickNextRushPuzzle,
} from './puzzleRush';

test('RUSH_MODES defines 1-5 min with 3 strikes and Survival with no timer and 1 strike', () => {
  assert.equal(RUSH_MODES.length, 6);
  assert.deepEqual(
    RUSH_MODES.map((m) => m.key),
    ['1m', '2m', '3m', '4m', '5m', 'survival']
  );

  assert.equal(getRushMode('1m').durationSec, 60);
  assert.equal(getRushMode('2m').durationSec, 120);
  assert.equal(getRushMode('3m').durationSec, 180);
  assert.equal(getRushMode('4m').durationSec, 240);
  assert.equal(getRushMode('5m').durationSec, 300);

  for (const key of ['1m', '2m', '3m', '4m', '5m'] as const) {
    assert.equal(getRushMode(key).maxStrikes, 3);
  }
  assert.equal(getRushMode('survival').durationSec, null);
  assert.equal(getRushMode('survival').maxStrikes, 1);
});

test('formatRushClock formats timers accurately and infinity for survival', () => {
  assert.equal(formatRushClock(null), '∞');
  assert.equal(formatRushClock(0), '0:00');
  assert.equal(formatRushClock(45), '0:45');
  assert.equal(formatRushClock(180), '3:00');
  assert.equal(formatRushClock(299), '4:59');
  assert.equal(formatRushClock(-5), '0:00');
});

test('rush rating and difficulty escalate smoothly like Chess.com Puzzle Rush', () => {
  assert.ok(getRushTargetRating(0) < 500);
  assert.ok(getRushTargetRating(0) < getRushTargetRating(5));
  assert.ok(getRushTargetRating(5) < getRushTargetRating(10));
  assert.ok(getRushTargetRating(10) < getRushTargetRating(25));
  assert.ok(getRushTargetRating(25) < getRushTargetRating(36));
  assert.equal(getRushDifficultyForScore(0), 'easiest');
  assert.equal(getRushDifficultyForScore(6), 'easiest');
  assert.equal(getRushDifficultyForScore(10), 'easier');
  assert.equal(getRushDifficultyForScore(20), 'normal');
  assert.equal(getRushDifficultyForScore(30), 'harder');
  assert.equal(getRushDifficultyForScore(42), 'hardest');
});

test('pickNextRushPuzzle progresses monotonically and never repeats seen puzzle IDs', () => {
  const seen = new Set<string>();
  const pickedIds: string[] = [];
  let prevRating: number | undefined;

  for (let i = 0; i < Math.min(18, OFFLINE_PUZZLES.length); i++) {
    const p = pickNextRushPuzzle(OFFLINE_PUZZLES, seen, i, prevRating, true);
    assert.ok(p);
    assert.equal(seen.has(p.id), false);
    if (prevRating !== undefined) {
      assert.ok(
        p.rating >= prevRating - 15,
        `Expected progressive rating >= ${prevRating - 15}, got ${p.rating} at step ${i}`
      );
    }
    seen.add(p.id);
    pickedIds.push(p.id);
    prevRating = p.rating;
  }
  assert.equal(new Set(pickedIds).size, pickedIds.length);

  // When all puzzles in pool are seen, returns null
  const allSeen = new Set(OFFLINE_PUZZLES.map((p) => p.id));
  assert.equal(pickNextRushPuzzle(OFFLINE_PUZZLES, allSeen, 5), null);
});

test('computeRushStats aggregates top score, best today, accuracy, and per-mode stats', () => {
  const now = new Date('2026-12-15T12:00:00Z').getTime();
  const yesterday = now - 24 * 60 * 60 * 1000;

  const runs: RushRunRecord[] = [
    {
      id: 'r1',
      mode: '3m',
      score: 18,
      wrongCount: 3,
      totalAttempted: 21,
      durationUsedSec: 160,
      timeRemainingSec: 20,
      endReason: 'strikes',
      attempts: [],
      timestamp: yesterday,
    },
    {
      id: 'r2',
      mode: '3m',
      score: 12,
      wrongCount: 2,
      totalAttempted: 14,
      durationUsedSec: 180,
      timeRemainingSec: 0,
      endReason: 'time',
      attempts: [],
      timestamp: now,
    },
    {
      id: 'r3',
      mode: 'survival',
      score: 15,
      wrongCount: 1,
      totalAttempted: 16,
      durationUsedSec: 240,
      timeRemainingSec: null,
      endReason: 'strikes',
      attempts: [],
      timestamp: now,
    },
  ];

  const stats = computeRushStats(runs, now);
  assert.equal(stats.totalRuns, 3);
  assert.equal(stats.totalSolved, 45);
  assert.equal(stats.totalWrong, 6);
  assert.equal(stats.topScore, 18);
  assert.equal(stats.bestToday, 15);
  assert.equal(stats.accuracy, Math.round((45 / 51) * 100));

  const m3 = stats.byMode.find((m) => m.mode === '3m')!;
  assert.equal(m3.runs, 2);
  assert.equal(m3.bestScore, 18);
  assert.equal(m3.avgScore, 15);

  const surv = stats.byMode.find((m) => m.mode === 'survival')!;
  assert.equal(surv.runs, 1);
  assert.equal(surv.bestScore, 15);
});
