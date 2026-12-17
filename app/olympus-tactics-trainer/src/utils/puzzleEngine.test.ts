import test from 'node:test';
import assert from 'node:assert/strict';
import { THEME_DEFINITIONS, THEME_MAP, THEME_SECTIONS } from '../data/catalog';
import { OFFLINE_PUZZLES } from '../data/offlineBank';
import {
  buildFullPgn,
  calculateRatingChange,
  computeStats,
  formatThemeLabel,
  isLightSquare,
  pickNextPuzzleFromPool,
  preparePuzzle,
  puzzleMatchesTheme,
} from './puzzleEngine';
import { HistoryEntry, RawPuzzle } from '../types/chess';

test('catalog includes all 73 unique Lichess themes across 10 sections', () => {
  assert.equal(THEME_DEFINITIONS.length, 73);
  const keys = new Set(THEME_DEFINITIONS.map((t) => t.key));
  assert.equal(keys.size, 73);

  const requiredKeys = [
    'mix',
    'capturingDefender',
    'collinearMove',
    'discoveredCheck',
    'anastasiaMate',
    'vukovicMate',
    'smotheredMate',
    'queenRookEndgame',
    'enPassant',
    'underPromotion',
    'masterVsMaster',
    'zugzwang',
  ];
  for (const key of requiredKeys) {
    assert.ok(keys.has(key as any), `Missing expected theme key: ${key}`);
  }

  assert.equal(THEME_SECTIONS.length, 10);
  for (const section of THEME_SECTIONS) {
    for (const key of section.keys) {
      assert.ok(THEME_MAP[key], `Section "${section.title}" references unknown theme key: ${key}`);
    }
  }
});

test('every built-in offline puzzle parses and has legal solution line', () => {
  assert.ok(OFFLINE_PUZZLES.length >= 50, `Expected at least 50 offline puzzles, got ${OFFLINE_PUZZLES.length}`);
  for (const raw of OFFLINE_PUZZLES) {
    const prep = preparePuzzle(raw);
    assert.ok(prep, `Puzzle ${raw.id} failed preparePuzzle`);
    assert.ok(prep.solutionMoves.length >= 1, `Puzzle ${raw.id} has empty solution`);
    assert.ok(prep.gameMoves.length >= 1, `Puzzle ${raw.id} has empty game history`);
    assert.ok(prep.triggerMove, `Puzzle ${raw.id} missing trigger move`);
  }
});

test('calculateRatingChange respects rated flag and Elo direction', () => {
  assert.equal(calculateRatingChange(1500, 1500, 'solved_first', false), 0);
  assert.equal(calculateRatingChange(1500, 1500, 'given_up', false), 0);

  const winEqual = calculateRatingChange(1500, 1500, 'solved_first', true);
  assert.equal(winEqual, 16);

  const winHard = calculateRatingChange(1500, 1900, 'solved_first', true);
  assert.ok(winHard > winEqual, `Beating harder puzzle (${winHard}) should grant more than equal (${winEqual})`);

  const loseEqual = calculateRatingChange(1500, 1500, 'given_up', true);
  assert.equal(loseEqual, -16);
});

test('pickNextPuzzleFromPool never repeats seen IDs and supports auto-rotate', () => {
  const sample = OFFLINE_PUZZLES.slice(0, 6);
  const seen = new Set([sample[0].id, sample[1].id]);
  const pick = pickNextPuzzleFromPool(sample, seen, 'mix', 'normal', 1500, true);
  assert.ok(pick.puzzle);
  assert.equal(seen.has(pick.puzzle.id), false);

  // When all puzzles seen, returns null (never repeats silently)
  const allSeen = new Set(sample.map((p) => p.id));
  const emptyPick = pickNextPuzzleFromPool(sample, allSeen, 'mix', 'normal', 1500, true);
  assert.equal(emptyPick.puzzle, null);
});

test('computeStats accurately computes streaks, accuracy, strengths and weaknesses', () => {
  const p = OFFLINE_PUZZLES[0];
  const history: HistoryEntry[] = [
    {
      index: 1,
      id: 'p1',
      rating: 1400,
      hiddenPlies: 2,
      themes: ['fork', 'middlegame'],
      result: 'solved_first',
      attempts: 1,
      ratingDelta: 12,
      ratingAfter: 1512,
      timestamp: 1,
      puzzleData: p,
      source: 'offline',
    },
    {
      index: 2,
      id: 'p2',
      rating: 1600,
      hiddenPlies: 4,
      themes: ['fork', 'endgame'],
      result: 'solved_first',
      attempts: 1,
      ratingDelta: 18,
      ratingAfter: 1530,
      timestamp: 2,
      puzzleData: p,
      source: 'offline',
    },
    {
      index: 3,
      id: 'p3',
      rating: 1750,
      hiddenPlies: 4,
      themes: ['pin', 'middlegame'],
      result: 'given_up',
      attempts: 1,
      ratingDelta: -14,
      ratingAfter: 1516,
      timestamp: 3,
      puzzleData: p,
      source: 'offline',
    },
  ];

  const stats = computeStats(history);
  assert.equal(stats.attempted, 3);
  assert.equal(stats.solved, 2);
  assert.equal(stats.bestStreak, 2);
  assert.equal(stats.currentStreak, 0);
  assert.equal(stats.accuracy, 67);
  assert.ok(stats.strengths.some((s) => s.key === 'fork' && s.accuracy === 100));
  assert.ok(stats.weaknesses.some((w) => w.key === 'pin' && w.accuracy === 0));
});

test('formatThemeLabel formats special keys nicely', () => {
  assert.equal(formatThemeLabel('capturingDefender'), 'Capture the defender');
  assert.equal(formatThemeLabel('backRankMate'), 'Back rank mate');
  assert.equal(formatThemeLabel('discoveredAttack'), 'Discovered attack');
});

test('isLightSquare follows standard chess board orientation (White king on dark e1)', () => {
  assert.equal(isLightSquare('a', '1'), false);
  assert.equal(isLightSquare('h', '1'), true);
  assert.equal(isLightSquare('e', '1'), false);
  assert.equal(isLightSquare('d', '1'), true);
  assert.equal(isLightSquare('e', '8'), true);
  assert.equal(isLightSquare('d', '8'), false);
  assert.equal(isLightSquare('a', '8'), true);
  assert.equal(isLightSquare('h', '8'), false);
});

test('puzzleMatchesTheme strictly filters underPromotion and matches mateIn* for mate', () => {
  const forkPuzzle: RawPuzzle = {
    ...OFFLINE_PUZZLES[0],
    themes: ['fork', 'middlegame'],
    solution: ['e4e5', 'd7d5'],
  };
  const queenPromoPuzzle: RawPuzzle = {
    ...OFFLINE_PUZZLES[0],
    themes: ['promotion', 'endgame'],
    solution: ['e7e8q'],
  };
  const underPromoByTag: RawPuzzle = {
    ...OFFLINE_PUZZLES[0],
    themes: ['underPromotion', 'promotion'],
    solution: ['e7e8n'],
  };
  const underPromoByMove: RawPuzzle = {
    ...OFFLINE_PUZZLES[0],
    themes: ['endgame'],
    solution: ['a2a1n'],
  };
  const mateIn2Puzzle: RawPuzzle = {
    ...OFFLINE_PUZZLES[0],
    themes: ['mateIn2', 'short'],
    solution: ['d1h5'],
  };

  assert.equal(puzzleMatchesTheme(forkPuzzle, 'underPromotion'), false);
  assert.equal(puzzleMatchesTheme(queenPromoPuzzle, 'underPromotion'), false);
  assert.equal(puzzleMatchesTheme(underPromoByTag, 'underPromotion'), true);
  assert.equal(puzzleMatchesTheme(underPromoByMove, 'underPromotion'), true);
  assert.equal(puzzleMatchesTheme(mateIn2Puzzle, 'mate'), true);
  assert.equal(puzzleMatchesTheme(forkPuzzle, 'mate'), false);
});

test('buildFullPgn outputs valid headers and complete numbered move list', () => {
  const prep = preparePuzzle(OFFLINE_PUZZLES[0]);
  assert.ok(prep);
  const pgn = buildFullPgn(prep, [...prep.gameMoves, ...prep.solutionMoves]);
  assert.ok(pgn.includes(`[PuzzleId "${prep.id}"]`));
  assert.ok(pgn.includes('1. '));
  assert.ok(pgn.includes(prep.solutionMoves[0].san));
});

test('all 73 catalog themes have at least 8 verified puzzles in offline bank', () => {
  assert.ok(OFFLINE_PUZZLES.length >= 900, `Expected >= 900 offline puzzles, got ${OFFLINE_PUZZLES.length}`);
  for (const def of THEME_DEFINITIONS) {
    const matches = OFFLINE_PUZZLES.filter((p) => puzzleMatchesTheme(p, def.key));
    assert.ok(
      matches.length >= 8,
      `Theme "${def.key}" (${def.label}) only has ${matches.length} offline puzzles (expected >= 8)`
    );
  }
  const f2f7 = OFFLINE_PUZZLES.filter((p) => puzzleMatchesTheme(p, 'attackingF2F7'));
  assert.ok(f2f7.length >= 12, `Expected >= 12 attackingF2F7 puzzles, got ${f2f7.length}`);
});

test('FEN-seeded puzzles prepare cleanly, handle swallowsTailMate casing, and support excludeIds', () => {
  const fenPuzzle = OFFLINE_PUZZLES.find((p) => Boolean(p.initialFen));
  assert.ok(fenPuzzle, 'Expected at least one FEN-seeded puzzle in OFFLINE_PUZZLES');
  const prep = preparePuzzle(fenPuzzle!);
  assert.ok(prep, `FEN puzzle ${fenPuzzle!.id} failed preparePuzzle`);
  assert.ok(prep.solutionMoves.length >= 1);
  assert.ok(prep.triggerMove, 'FEN puzzle missing triggerMove');

  const pgn = buildFullPgn(prep, [...prep.gameMoves, ...prep.solutionMoves]);
  assert.ok(pgn.includes(`[PuzzleId "${prep.id}"]`));

  // Lichess spells swallowsTailMate with lowercase t in dataset JSON
  const swallowsLower: RawPuzzle = {
    ...fenPuzzle!,
    themes: ['swallowstailMate', 'mateIn2'],
  };
  assert.equal(puzzleMatchesTheme(swallowsLower, 'swallowsTailMate'), true);

  // excludeIds prevents repeating currently visible puzzle even if seen set is empty
  const f2f7Pool = OFFLINE_PUZZLES.filter((p) => puzzleMatchesTheme(p, 'attackingF2F7'));
  const firstId = f2f7Pool[0].id;
  for (let i = 0; i < 8; i++) {
    const next = pickNextPuzzleFromPool(
      f2f7Pool,
      new Set(),
      'attackingF2F7',
      'normal',
      1500,
      false,
      new Set([firstId])
    );
    assert.ok(next.puzzle);
    assert.notEqual(next.puzzle.id, firstId, 'excludeIds must skip currently shown puzzle');
  }
});

