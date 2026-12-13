import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyUserMove,
  applyUserTextMove,
  createActiveTacticState,
  formatMovesNotation,
  getDisplayedFen,
  getLegalDestinationsFrom,
  giveUpTactic,
  groupMovesIntoRows,
  parseSanFigurine,
  prepareTactic,
} from './engine';
import { convertHfRowToRawPuzzle, filterUnseenPuzzles } from './lichess';
import { BUNDLED_SEED_PUZZLES } from './seedPuzzles';

test('all bundled real Lichess puzzles prepare cleanly with legal solution moves', () => {
  for (const raw of BUNDLED_SEED_PUZZLES) {
    const tactic = prepareTactic(raw, 4);
    assert.equal(tactic.id, raw.puzzle.id);
    assert.equal(tactic.actualHiddenPlies, 4);
    assert.equal(tactic.hiddenMoves.length, 4);
    assert.notEqual(tactic.frozenFen, tactic.startFen);

    const firstFrom = tactic.solutionUci[0].slice(0, 2);
    const firstTo = tactic.solutionUci[0].slice(2, 4);
    const legal = getLegalDestinationsFrom(tactic.startFen, firstFrom);
    assert.ok(
      legal.includes(firstTo),
      `Expected ${tactic.solutionUci[0]} to be legal in puzzle ${tactic.id} (${tactic.startFen})`,
    );
  }
});

test('prepareTactic honors requested hidden plies from 0 up to 10+', () => {
  const raw = BUNDLED_SEED_PUZZLES[0];
  assert.equal(prepareTactic(raw, 0).actualHiddenPlies, 0);
  assert.equal(prepareTactic(raw, 2).actualHiddenPlies, 2);
  assert.equal(prepareTactic(raw, 6).actualHiddenPlies, 6);
  assert.equal(prepareTactic(raw, 10).actualHiddenPlies, 10);
  assert.equal(prepareTactic(raw, 0).frozenFen, prepareTactic(raw, 0).startFen);
});

test('formatMovesNotation formats white-start and black-start lines cleanly', () => {
  const whiteStart = prepareTactic(BUNDLED_SEED_PUZZLES[0], 4);
  const textW = formatMovesNotation(whiteStart.hiddenMoves);
  assert.match(textW, /^\d+\.\s/);

  const blackStart = prepareTactic(BUNDLED_SEED_PUZZLES[0], 3);
  const textB = formatMovesNotation(blackStart.hiddenMoves);
  assert.match(textB, /^\d+\.\.\.\s/);
});

test('blind tactic flow: wrong move retries, intermediate move keeps board frozen, final move reveals position', () => {
  const tactic = prepareTactic(BUNDLED_SEED_PUZZLES[0], 4); // 23hKO: d5b7, g7h6, b7a8
  let state = createActiveTacticState(tactic, 1);

  assert.equal(getDisplayedFen(state), tactic.frozenFen);

  // Wrong move (e.g. White plays g2g3 or Re7? Let's test Re1e2 -> e1e2)
  const wrongRes = applyUserMove(state, 'e1', 'e2');
  assert.equal(wrongRes.outcome, 'wrong');
  assert.equal(wrongRes.nextState.status, 'solving');
  assert.equal(wrongRes.nextState.mistakes, 1);
  assert.equal(wrongRes.nextState.solutionStep, 0);
  assert.equal(getDisplayedFen(wrongRes.nextState), tactic.frozenFen);
  state = wrongRes.nextState;

  // Correct first move: d5b7 (Qxb7+) -> opponent replies g7h6 (Kh6)
  const step1 = applyUserMove(state, 'd5', 'b7');
  assert.equal(step1.outcome, 'correct_more');
  assert.equal(step1.nextState.status, 'solving');
  assert.equal(step1.nextState.solutionStep, 2);
  assert.equal(step1.replySan, 'Kh6');
  assert.equal(step1.nextState.movesSinceFrozen.length, 6); // 4 hidden + 1 user + 1 opponent
  // CRITICAL: board must stay FROZEN while solving!
  assert.equal(getDisplayedFen(step1.nextState), tactic.frozenFen);
  state = step1.nextState;

  // Final winning move via SAN text input: Qxa8
  const step2 = applyUserTextMove(state, 'Qxa8');
  assert.equal(step2.outcome, 'solved');
  assert.equal(step2.nextState.status, 'solved');
  assert.equal(step2.nextState.mistakes, 1);
  // Now displayed board MUST reveal the final position!
  assert.notEqual(getDisplayedFen(step2.nextState), tactic.frozenFen);
  assert.equal(getDisplayedFen(step2.nextState), step2.nextState.currentFen);
});

test('giveUpTactic reveals full remaining solution and final board position', () => {
  const tactic = prepareTactic(BUNDLED_SEED_PUZZLES[1], 4);
  const state = createActiveTacticState(tactic, 2);
  const revealed = giveUpTactic(state);
  assert.equal(revealed.status, 'given_up');
  assert.equal(revealed.movesSinceFrozen.length, 4 + tactic.solutionUci.length);
  assert.equal(getDisplayedFen(revealed), revealed.currentFen);
});

test('filterUnseenPuzzles prevents duplicate puzzle IDs across batches', () => {
  const seen = new Set<string>(['23hKO']);
  const queued = new Set<string>(['tAG8m']);
  const sample = BUNDLED_SEED_PUZZLES.slice(0, 4);
  const fresh = filterUnseenPuzzles(sample, seen, queued);
  assert.deepEqual(
    fresh.map((x) => x.puzzle.id),
    ['dLqxS', 'nHtII'],
  );
  // Running again with the same queued set yields empty array
  assert.equal(filterUnseenPuzzles(sample, seen, queued).length, 0);
});

test('last vs current position toggle returns frozen FEN when on and live FEN when off', () => {
  const tactic = prepareTactic(BUNDLED_SEED_PUZZLES[0], 4);
  let state = createActiveTacticState(tactic, 1);

  // Before any move, last = frozenFen, current = startFen
  assert.equal(getDisplayedFen(state, 'last'), tactic.frozenFen);
  assert.equal(getDisplayedFen(state, 'current'), tactic.startFen);
  assert.notEqual(getDisplayedFen(state, 'last'), getDisplayedFen(state, 'current'));

  // After intermediate move + opponent reply, current advances while last stays frozen
  const step1 = applyUserMove(state, 'd5', 'b7');
  state = step1.nextState;
  assert.equal(getDisplayedFen(state, 'last'), tactic.frozenFen);
  assert.equal(getDisplayedFen(state, 'current'), state.currentFen);
});

test('groupMovesIntoRows groups white-start and black-start moves into two-column rows', () => {
  const whiteStart = prepareTactic(BUNDLED_SEED_PUZZLES[0], 4);
  const rowsW = groupMovesIntoRows(whiteStart.hiddenMoves);
  assert.equal(rowsW.length, 2);
  assert.ok(rowsW[0].white && rowsW[0].black);
  assert.equal(rowsW[0].white?.plyIndex, 1);
  assert.equal(rowsW[0].black?.plyIndex, 2);
  assert.equal(rowsW[1].white?.plyIndex, 3);
  assert.equal(rowsW[1].black?.plyIndex, 4);

  const blackStart = prepareTactic(BUNDLED_SEED_PUZZLES[0], 3);
  const rowsB = groupMovesIntoRows(blackStart.hiddenMoves);
  assert.equal(rowsB.length, 2);
  assert.equal(rowsB[0].white, undefined);
  assert.equal(rowsB[0].black?.plyIndex, 1);
  assert.equal(rowsB[1].white?.plyIndex, 2);
  assert.equal(rowsB[1].black?.plyIndex, 3);
});

test('parseSanFigurine splits piece icons, body, promotion, and check suffixes', () => {
  assert.deepEqual(parseSanFigurine('e4'), {
    piece: undefined,
    rest: 'e4',
    promotionPiece: undefined,
    suffix: '',
  });
  assert.deepEqual(parseSanFigurine('Nf3'), {
    piece: 'n',
    rest: 'f3',
    promotionPiece: undefined,
    suffix: '',
  });
  assert.deepEqual(parseSanFigurine('Qxd5+'), {
    piece: 'q',
    rest: 'xd5',
    promotionPiece: undefined,
    suffix: '+',
  });
  assert.deepEqual(parseSanFigurine('e8=Q#'), {
    piece: undefined,
    rest: 'e8',
    promotionPiece: 'q',
    suffix: '#',
  });
  assert.deepEqual(parseSanFigurine('O-O-O+'), {
    piece: undefined,
    rest: 'O-O-O',
    promotionPiece: undefined,
    suffix: '+',
  });
});

test('convertHfRowToRawPuzzle converts official Lichess HF mirror rows and prepares legally', () => {
  const raw = convertHfRowToRawPuzzle({
    PuzzleId: 'cRxmK',
    GameId: 'dO8t9YOQ/black#42',
    FEN: '1k1r3r/pp1qb1pp/n7/2pNQ3/5P2/4B3/P5PP/R4RK1 b - - 1 21',
    Moves: 'b8c8 d5e7 d7e7 e5e7',
    moves:
      'e4 e5 Nf3 Nc6 d4 exd4 Bc4 d6 c3 dxc3 Nxc3 Bg4 O-O Bxf3 Qxf3 Ne5 Qe2 Nxc4 Qxc4 Nf6 f4 Be7 e5 Nd7 e6 fxe6 Qxe6 Nc5 Qc4 Qd7 b4 Na6 Nd5 O-O-O Be3 Kb8 Qd4 c5 bxc5 dxc5 Qe5+ Kc8 Nxe7+ Qxe7 Qxe7 Rhe8 Qg5',
    Rating: 1157,
    NbPlays: 402,
    Themes: ['crushing', 'middlegame', 'short'],
    White: 'fighter2005',
    Black: 'Edelalgarcia',
    WhiteElo: 2407,
    BlackElo: 1842,
    perf: 'blitz',
  });
  assert.ok(raw);
  assert.equal(raw.source, 'lichess-hf-mirror');
  assert.deepEqual(raw.puzzle.solution, ['d5e7', 'd7e7', 'e5e7']);
  const tactic = prepareTactic(raw, 4);
  assert.equal(tactic.actualHiddenPlies, 4);
  const legal = getLegalDestinationsFrom(tactic.startFen, 'd5');
  assert.ok(legal.includes('e7'));
});
