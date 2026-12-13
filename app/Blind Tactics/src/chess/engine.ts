import { Chess, Square } from 'chess.js';
import type {
  ActiveTacticState,
  Color,
  PreparedTactic,
  RawLichessPuzzle,
  ReplayMove,
} from './types';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'] as const;

export function parseUci(uci: string): { from: string; to: string; promotion?: string } {
  const clean = uci.trim().toLowerCase();
  return {
    from: clean.slice(0, 2),
    to: clean.slice(2, 4),
    promotion: clean.length > 4 ? clean.slice(4, 5) : undefined,
  };
}

export function buildReplayMove(
  moveObj: { from: string; to: string; san: string; promotion?: string; color: Color },
  fenAfter: string,
  plyNumber: number,
  origin: ReplayMove['origin'],
): ReplayMove {
  return {
    san: moveObj.san,
    uci: `${moveObj.from}${moveObj.to}${moveObj.promotion ?? ''}`,
    from: moveObj.from,
    to: moveObj.to,
    fenAfter,
    plyNumber,
    fullMoveNumber: Math.ceil(plyNumber / 2),
    color: moveObj.color,
    origin,
  };
}

/**
 * Replays a Lichess puzzle PGN and extracts the frozen board position + hidden moves.
 *
 * In Lichess puzzle JSON (`api/puzzle/next`, `api/puzzle/daily`, `api/puzzle/batch/*`),
 * `game.pgn` contains space-separated SAN moves from move 1.
 * `puzzle.initialPly` is the 0-based index of the opponent's last move (the blunder),
 * so replaying `initialPly + 1` plies yields the exact starting position where `solution[0]`
 * is legal. We also double-check against `puzzle.fen` and fallback cleanly to checking
 * whether `initialPly` vs `initialPly + 1` makes `solution[0]` legal, so edge cases never break.
 */
export function prepareTactic(
  raw: RawLichessPuzzle,
  requestedHiddenPlies: number,
): PreparedTactic {
  const clampedPlies = Math.max(0, Math.min(20, Math.floor(requestedHiddenPlies)));
  const rawTokens = raw.game.pgn
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\d+\.(\.\.)?/g, ' ')
    .replace(/1-0|0-1|1\/2-1\/2|\*/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  // Replay full game step-by-step and keep FEN + move records at every ply.
  const fullGame = new Chess();
  const fens: string[] = [fullGame.fen()];
  const allMoves: ReplayMove[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    const token = rawTokens[i];
    try {
      const m = fullGame.move(token);
      if (!m) break;
      fens.push(fullGame.fen());
      allMoves.push(
        buildReplayMove(
          {
            from: m.from,
            to: m.to,
            san: m.san,
            promotion: m.promotion,
            color: m.color,
          },
          fullGame.fen(),
          i + 1,
          'hidden-prefix',
        ),
      );
    } catch {
      break;
    }
  }

  // Pick the exact ply count where puzzle.solution[0] is legal.
  const firstSol = parseUci(raw.puzzle.solution[0] ?? '');
  const candidateCounts = [
    raw.puzzle.initialPly + 1,
    raw.puzzle.initialPly,
    allMoves.length,
    raw.puzzle.initialPly + 2,
  ].filter((c, idx, arr) => c >= 0 && c <= allMoves.length && arr.indexOf(c) === idx);

  let startPlyCount = allMoves.length;
  let matched = false;
  for (const count of candidateCounts) {
    const testChess = new Chess(fens[count]);
    const legal = testChess
      .moves({ verbose: true })
      .some((m) => m.from === firstSol.from && m.to === firstSol.to);
    if (legal) {
      startPlyCount = count;
      matched = true;
      break;
    }
  }

  if (!matched && raw.puzzle.fen) {
    // Final safety fallback: use explicit puzzle.fen with 0 hidden plies.
    const startFen = raw.puzzle.fen;
    const playerColor = new Chess(startFen).turn();
    const solutionSan = computeSolutionSan(startFen, raw.puzzle.solution);
    return {
      raw,
      id: raw.puzzle.id,
      gameId: raw.game.id,
      rating: raw.puzzle.rating,
      themes: raw.puzzle.themes ?? [],
      frozenFen: startFen,
      startFen,
      playerColor,
      requestedHiddenPlies: clampedPlies,
      actualHiddenPlies: 0,
      hiddenMoves: [],
      solutionUci: raw.puzzle.solution.slice(),
      solutionSan,
    };
  }

  const startFen = fens[startPlyCount];
  const playerColor = new Chess(startFen).turn();
  const actualHiddenPlies = Math.min(clampedPlies, startPlyCount);
  const frozenPlyCount = startPlyCount - actualHiddenPlies;
  const frozenFen = fens[frozenPlyCount];
  const hiddenMoves = allMoves.slice(frozenPlyCount, startPlyCount);
  const solutionSan = computeSolutionSan(startFen, raw.puzzle.solution);

  return {
    raw,
    id: raw.puzzle.id,
    gameId: raw.game.id,
    rating: raw.puzzle.rating,
    themes: raw.puzzle.themes ?? [],
    frozenFen,
    startFen,
    playerColor,
    requestedHiddenPlies: clampedPlies,
    actualHiddenPlies,
    hiddenMoves,
    solutionUci: raw.puzzle.solution.slice(),
    solutionSan,
  };
}

export function computeSolutionSan(startFen: string, solutionUci: string[]): string[] {
  const chess = new Chess(startFen);
  const sans: string[] = [];
  for (const uci of solutionUci) {
    const parsed = parseUci(uci);
    try {
      const m = chess.move({
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion ?? 'q',
      });
      sans.push(m ? m.san : uci);
    } catch {
      sans.push(uci);
    }
  }
  return sans;
}

export function createActiveTacticState(
  tactic: PreparedTactic,
  tacticNumber: number,
): ActiveTacticState {
  return {
    tactic,
    tacticNumber,
    status: 'solving',
    solutionStep: 0,
    currentFen: tactic.startFen,
    movesSinceFrozen: tactic.hiddenMoves.slice(),
    mistakes: 0,
    perfect: true,
    feedback: { kind: 'none', message: '' },
    replayIndex: 0,
    startedAt: Date.now(),
  };
}

export function getLegalDestinationsFrom(fen: string, fromSquare: string): string[] {
  try {
    const chess = new Chess(fen);
    const moves = chess.moves({ square: fromSquare as Square, verbose: true });
    return Array.from(new Set(moves.map((m) => m.to)));
  } catch {
    return [];
  }
}

export function isPromotionMove(fen: string, fromSquare: string, toSquare: string): boolean {
  try {
    const chess = new Chess(fen);
    const moves = chess.moves({ square: fromSquare as Square, verbose: true });
    return moves.some((m) => m.to === toSquare && Boolean(m.promotion));
  } catch {
    return false;
  }
}

export function getPieceAt(fen: string, square: string): { type: string; color: Color } | null {
  try {
    const chess = new Chess(fen);
    const piece = chess.get(square as Square);
    return piece ? { type: piece.type, color: piece.color } : null;
  } catch {
    return null;
  }
}

export function boardMatrixFromFen(fen: string): Array<Array<{ square: string; type: string; color: Color } | null>> {
  const chess = new Chess(fen);
  const raw = chess.board();
  return raw.map((row, rIdx) =>
    row.map((cell, cIdx) => {
      if (!cell) return null;
      return {
        square: `${FILES[cIdx]}${8 - rIdx}`,
        type: cell.type,
        color: cell.color,
      };
    }),
  );
}

/**
 * Formats a sequence of moves into Listudy-style chess notation:
 * e.g. "18. Qf3 Nxd3 19. Qxd3 Nxe5 20. Nf6+ Qxf6"
 * or if starting on Black's move: "18... Nxd3 19. Qxd3 Nxe5"
 */
export function formatMovesNotation(moves: ReplayMove[]): string {
  if (moves.length === 0) return '';
  const parts: string[] = [];
  for (let i = 0; i < moves.length; i++) {
    const mv = moves[i];
    if (mv.color === 'w') {
      parts.push(`${mv.fullMoveNumber}.\u00A0${mv.san}`);
    } else if (i === 0) {
      parts.push(`${mv.fullMoveNumber}...\u00A0${mv.san}`);
    } else {
      parts.push(mv.san);
    }
  }
  return parts.join(' ');
}

export interface MoveNotationRow {
  fullMoveNumber: number;
  white?: { move: ReplayMove; plyIndex: number }; // 1-based index into moves[]
  black?: { move: ReplayMove; plyIndex: number };
}

/**
 * Groups a flat ply list into classic two-column chess score-sheet rows:
 * e.g. [{ fullMoveNumber: 1, white: e4, black: c5 }, ...]
 * If the sequence starts on Black's move, `white` is left undefined on the first row.
 */
export function groupMovesIntoRows(moves: ReplayMove[]): MoveNotationRow[] {
  const rows: MoveNotationRow[] = [];
  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    const plyIndex = i + 1;
    if (move.color === 'w') {
      rows.push({
        fullMoveNumber: move.fullMoveNumber,
        white: { move, plyIndex },
      });
    } else {
      const prev = rows[rows.length - 1];
      if (prev && !prev.black && prev.fullMoveNumber === move.fullMoveNumber) {
        prev.black = { move, plyIndex };
      } else {
        rows.push({
          fullMoveNumber: move.fullMoveNumber,
          black: { move, plyIndex },
        });
      }
    }
  }
  return rows;
}

export type FigurinePieceType = 'k' | 'q' | 'r' | 'b' | 'n';

export interface SanFigurineParts {
  piece?: FigurinePieceType;
  rest: string;
  promotionPiece?: 'q' | 'r' | 'b' | 'n';
  suffix: string;
}

const PIECE_MAP: Record<string, FigurinePieceType> = {
  K: 'k',
  Q: 'q',
  R: 'r',
  B: 'b',
  N: 'n',
};

/**
 * Splits a SAN move (e.g. "Nf3", "Qxd5+", "e8=Q#", "O-O") into structured parts
 * so the UI can render crisp inline figurine piece icons instead of uppercase letters.
 */
export function parseSanFigurine(san: string): SanFigurineParts {
  const match = san.match(/^([KQRBN])?(.*?)(?:=([QRBN]))?([+#!?]*)$/);
  if (!match) {
    return { rest: san, suffix: '' };
  }
  const [, pieceChar, body, promoChar, suffix] = match;
  return {
    piece: pieceChar ? PIECE_MAP[pieceChar] : undefined,
    rest: body,
    promotionPiece: promoChar ? (PIECE_MAP[promoChar] as 'q' | 'r' | 'b' | 'n') : undefined,
    suffix: suffix ?? '',
  };
}

export interface MoveResult {
  outcome: 'illegal' | 'wrong' | 'correct_more' | 'solved';
  nextState: ActiveTacticState;
  playedSan?: string;
  replySan?: string;
  isCapture?: boolean;
  isCheck?: boolean;
}

/**
 * Applies a user's move (either from click-to-move `from`/`to`/`promotion`
 * or algebraic text input parsed via `tryApplySanOrUci`) against the current hidden position.
 *
 * Alternative checkmate moves in Lichess mate puzzles are also accepted as solved!
 */
export function applyUserMove(
  state: ActiveTacticState,
  from: string,
  to: string,
  promotion?: string,
): MoveResult {
  if (state.status !== 'solving') {
    return { outcome: 'illegal', nextState: state };
  }

  const chess = new Chess(state.currentFen);
  let played;
  try {
    played = chess.move({
      from: from as Square,
      to: to as Square,
      promotion: promotion ?? 'q',
    });
  } catch {
    return { outcome: 'illegal', nextState: state };
  }

  if (!played) {
    return { outcome: 'illegal', nextState: state };
  }

  const expectedUci = state.tactic.solutionUci[state.solutionStep];
  const expected = parseUci(expectedUci);
  const playedUci = `${played.from}${played.to}${played.promotion ?? ''}`;
  const isCapture = played.flags.includes('c') || played.flags.includes('e');
  const isCheck = played.san.includes('+') || played.san.includes('#');

  // Check if exact solution match (or promotion-equivalent checkmate!)
  const exactMatch =
    played.from === expected.from &&
    played.to === expected.to &&
    (!expected.promotion || played.promotion === expected.promotion);

  const isImmediateMate = chess.isCheckmate();

  if (!exactMatch && !isImmediateMate) {
    return {
      outcome: 'wrong',
      playedSan: played.san,
      isCapture,
      isCheck,
      nextState: {
        ...state,
        mistakes: state.mistakes + 1,
        perfect: false,
        feedback: {
          kind: 'wrong',
          message: `${played.san} is not the best move. Try again.`,
          wrongMoveSan: played.san,
        },
      },
    };
  }

  // Move is correct! Advance the hidden internal board.
  const userPlyNum =
    state.movesSinceFrozen.length > 0
      ? state.movesSinceFrozen[state.movesSinceFrozen.length - 1].plyNumber + 1
      : 1;

  const userReplayMove = buildReplayMove(
    {
      from: played.from,
      to: played.to,
      san: played.san,
      promotion: played.promotion ?? undefined,
      color: played.color,
    },
    chess.fen(),
    userPlyNum,
    'user',
  );

  const nextMoves = [...state.movesSinceFrozen, userReplayMove];
  const nextStepAfterUser = state.solutionStep + 1;

  // Puzzle solved if no more solution moves remain OR user delivered checkmate.
  if (isImmediateMate || nextStepAfterUser >= state.tactic.solutionUci.length) {
    return {
      outcome: 'solved',
      playedSan: played.san,
      isCapture,
      isCheck,
      nextState: {
        ...state,
        status: 'solved',
        solutionStep: state.tactic.solutionUci.length,
        currentFen: chess.fen(),
        movesSinceFrozen: nextMoves,
        replayIndex: nextMoves.length,
        finishedAt: Date.now(),
        feedback: {
          kind: 'solved',
          message:
            state.mistakes === 0
              ? 'Solved on the first try! Compare your mental board with the final position.'
              : `Solved in ${state.mistakes + 1} tries! Compare your mental board with the final position.`,
        },
      },
    };
  }

  // Otherwise, automatically play the opponent's forced reply on the hidden board!
  const replyUci = state.tactic.solutionUci[nextStepAfterUser];
  const parsedReply = parseUci(replyUci);
  let replyMove;
  try {
    replyMove = chess.move({
      from: parsedReply.from as Square,
      to: parsedReply.to as Square,
      promotion: parsedReply.promotion ?? 'q',
    });
  } catch {
    replyMove = null;
  }

  if (!replyMove) {
    // Graceful safety: if reply can't be applied, mark solved cleanly.
    return {
      outcome: 'solved',
      playedSan: played.san,
      isCapture,
      isCheck,
      nextState: {
        ...state,
        status: 'solved',
        solutionStep: state.tactic.solutionUci.length,
        currentFen: chess.fen(),
        movesSinceFrozen: nextMoves,
        replayIndex: nextMoves.length,
        finishedAt: Date.now(),
        feedback: {
          kind: 'solved',
          message: 'Solved! Compare your mental board with the final position.',
        },
      },
    };
  }

  const replyReplayMove = buildReplayMove(
    {
      from: replyMove.from,
      to: replyMove.to,
      san: replyMove.san,
      promotion: replyMove.promotion ?? undefined,
      color: replyMove.color,
    },
    chess.fen(),
    userPlyNum + 1,
    'opponent',
  );

  const movesWithReply = [...nextMoves, replyReplayMove];
  const stepAfterReply = nextStepAfterUser + 1;

  // Edge case: if solution ends right on opponent reply
  if (stepAfterReply >= state.tactic.solutionUci.length) {
    return {
      outcome: 'solved',
      playedSan: played.san,
      replySan: replyMove.san,
      isCapture,
      isCheck,
      nextState: {
        ...state,
        status: 'solved',
        solutionStep: state.tactic.solutionUci.length,
        currentFen: chess.fen(),
        movesSinceFrozen: movesWithReply,
        replayIndex: movesWithReply.length,
        finishedAt: Date.now(),
        feedback: {
          kind: 'solved',
          message: `Solved! They replied with ${replyMove.san}.`,
          lastReplySan: replyMove.san,
        },
      },
    };
  }

  return {
    outcome: 'correct_more',
    playedSan: played.san,
    replySan: replyMove.san,
    isCapture,
    isCheck,
    nextState: {
      ...state,
      solutionStep: stepAfterReply,
      currentFen: chess.fen(),
      movesSinceFrozen: movesWithReply,
      feedback: {
        kind: 'correct_more',
        message: `Correct move, there are still more moves. They replied with ${replyMove.san}`,
        lastReplySan: replyMove.san,
      },
    },
  };
}

/**
 * Parses blind SAN (e.g., "Qxb7+", "Rc3", "e4") or UCI (e.g., "d5b7") move text.
 */
export function applyUserTextMove(state: ActiveTacticState, input: string): MoveResult {
  const trimmed = input.trim();
  if (!trimmed || state.status !== 'solving') {
    return { outcome: 'illegal', nextState: state };
  }

  const chess = new Chess(state.currentFen);
  // Try SAN first (handles castling O-O, disambiguation, captures, etc.)
  try {
    const normalized = trimmed.replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O');
    const sanMatch = chess.move(normalized);
    if (sanMatch) {
      return applyUserMove(state, sanMatch.from, sanMatch.to, sanMatch.promotion ?? undefined);
    }
  } catch {
    // Fall through to UCI try
  }

  // Try UCI (e.g., e2e4 or a7a8q)
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(trimmed)) {
    const parsed = parseUci(trimmed);
    return applyUserMove(state, parsed.from, parsed.to, parsed.promotion);
  }

  return { outcome: 'illegal', nextState: state };
}

/**
 * Reveals the complete remaining solution and transitions status to 'given_up'.
 */
export function giveUpTactic(state: ActiveTacticState): ActiveTacticState {
  if (state.status !== 'solving') return state;

  const chess = new Chess(state.currentFen);
  const nextMoves = [...state.movesSinceFrozen];
  let plyNum =
    nextMoves.length > 0 ? nextMoves[nextMoves.length - 1].plyNumber + 1 : 1;

  for (let i = state.solutionStep; i < state.tactic.solutionUci.length; i++) {
    const parsed = parseUci(state.tactic.solutionUci[i]);
    try {
      const mv = chess.move({
        from: parsed.from as Square,
        to: parsed.to as Square,
        promotion: parsed.promotion ?? 'q',
      });
      if (!mv) break;
      const origin: ReplayMove['origin'] = i % 2 === 0 ? 'user' : 'opponent';
      nextMoves.push(
        buildReplayMove(
          {
            from: mv.from,
            to: mv.to,
            san: mv.san,
            promotion: mv.promotion ?? undefined,
            color: mv.color,
          },
          chess.fen(),
          plyNum++,
          origin,
        ),
      );
    } catch {
      break;
    }
  }

  const remainingLine = formatMovesNotation(
    nextMoves.slice(state.movesSinceFrozen.length),
  );

  return {
    ...state,
    status: 'given_up',
    solutionStep: state.tactic.solutionUci.length,
    currentFen: chess.fen(),
    movesSinceFrozen: nextMoves,
    replayIndex: nextMoves.length,
    finishedAt: Date.now(),
    perfect: false,
    feedback: {
      kind: 'given_up',
      message: remainingLine
        ? `Solution: ${remainingLine}`
        : 'Solution revealed. Step through the board below.',
    },
  };
}

/**
 * Returns the FEN to actually render on the chessboard:
 * - While 'solving':
 *   - 'last' (default): shows the frozen board position (`tactic.frozenFen`).
 *   - 'current': shows the live current board position (`state.currentFen`).
 * - Once 'solved' or 'given_up':
 *   - respects replay scrubber position (`state.replayIndex`).
 */
export function getDisplayedFen(
  state: ActiveTacticState,
  viewMode: 'last' | 'current' = 'last',
): string {
  if (state.status === 'solving') {
    return viewMode === 'current' ? state.currentFen : state.tactic.frozenFen;
  }
  const idx = Math.max(0, Math.min(state.replayIndex, state.movesSinceFrozen.length));
  if (idx === 0) return state.tactic.frozenFen;
  return state.movesSinceFrozen[idx - 1].fenAfter;
}

export function getLastDisplayedMove(
  state: ActiveTacticState,
  viewMode: 'last' | 'current' = 'last',
): { from: string; to: string } | null {
  if (state.status === 'solving') {
    if (viewMode !== 'current' || state.movesSinceFrozen.length === 0) {
      return null;
    }
    const mv = state.movesSinceFrozen[state.movesSinceFrozen.length - 1];
    return { from: mv.from, to: mv.to };
  }
  const idx = Math.max(0, Math.min(state.replayIndex, state.movesSinceFrozen.length));
  if (idx === 0) return null;
  const mv = state.movesSinceFrozen[idx - 1];
  return { from: mv.from, to: mv.to };
}

export function formatThemeLabel(theme: string): string {
  const map: Record<string, string> = {
    mix: 'All Themes (Mix)',
    mateIn1: 'Mate in 1',
    mateIn2: 'Mate in 2',
    mateIn3: 'Mate in 3',
    mateIn4: 'Mate in 4',
    mate: 'Checkmate',
    fork: 'Fork',
    pin: 'Pin',
    skewer: 'Skewer',
    discoveredAttack: 'Discovered Attack',
    doubleCheck: 'Double Check',
    deflection: 'Deflection',
    attraction: 'Attraction',
    sacrifice: 'Sacrifice',
    clearance: 'Clearance',
    interference: 'Interference',
    xRayAttack: 'X-Ray Attack',
    backRankMate: 'Back Rank Mate',
    smotheredMate: 'Smothered Mate',
    hangingPiece: 'Hanging Piece',
    trappedPiece: 'Trapped Piece',
    capturingDefender: 'Removing Defender',
    quietMove: 'Quiet Move',
    zugzwang: 'Zugzwang',
    promotion: 'Promotion',
    advancedPawn: 'Advanced Pawn',
    exposedKing: 'Exposed King',
    kingsideAttack: 'Kingside Attack',
    queensideAttack: 'Queenside Attack',
    endgame: 'Endgame',
    middlegame: 'Middlegame',
    opening: 'Opening',
    rookEndgame: 'Rook Endgame',
    bishopEndgame: 'Bishop Endgame',
    knightEndgame: 'Knight Endgame',
    pawnEndgame: 'Pawn Endgame',
    queenEndgame: 'Queen Endgame',
    crushing: 'Crushing',
    advantage: 'Advantage',
    short: 'Short',
    long: 'Long',
    veryLong: 'Very Long',
    oneMove: 'One Move',
    master: 'Master Games',
  };
  if (map[theme]) return map[theme];
  return theme.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
}

export function formatElapsedSeconds(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
