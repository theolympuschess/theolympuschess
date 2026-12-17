import { Chess } from 'chess.js';
import {
  DIFFICULTY_OPTIONS,
  EXTRA_THEME_LABELS,
  ROTATABLE_THEMES,
  THEME_MAP,
} from '../data/catalog';
import {
  AttemptResult,
  DifficultyKey,
  DifficultyStat,
  HistoryEntry,
  PreparedPuzzle,
  PuzzleMoveNode,
  RawPuzzle,
  ThemeKey,
  ThemeStat,
} from '../types/chess';

export function formatThemeLabel(key: string): string {
  if (THEME_MAP[key]) return THEME_MAP[key].label;
  if (EXTRA_THEME_LABELS[key]) return EXTRA_THEME_LABELS[key];
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/^./, (s) => s.toUpperCase());
}

export function getDifficultyRatingBand(
  difficulty: DifficultyKey,
  playerRating: number
): { min: number; max: number } {
  const opt = DIFFICULTY_OPTIONS.find((d) => d.key === difficulty) || DIFFICULTY_OPTIONS[2];
  const center = playerRating + opt.ratingOffset;
  if (difficulty === 'easiest') return { min: 400, max: Math.max(1250, center + 220) };
  if (difficulty === 'hardest') return { min: Math.min(2050, Math.max(1600, center - 220)), max: 3500 };
  return { min: Math.max(400, center - 240), max: Math.min(3500, center + 240) };
}

export function preparePuzzle(raw: RawPuzzle): PreparedPuzzle | null {
  try {
    const gameMoves: PuzzleMoveNode[] = [];
    let startFen: string;
    let triggerMove: PreparedPuzzle['triggerMove'] = null;
    let puzzleFen: string;
    let playerColor: 'w' | 'b';

    if (raw.initialFen) {
      const chess = new Chess(raw.initialFen);
      startFen = chess.fen();
      if (raw.triggerUci && raw.triggerUci.length >= 4) {
        const mv = chess.move({
          from: raw.triggerUci.slice(0, 2),
          to: raw.triggerUci.slice(2, 4),
          promotion: raw.triggerUci.length > 4 ? raw.triggerUci[4] : undefined,
        });
        if (!mv) return null;
        triggerMove = {
          from: mv.from,
          to: mv.to,
          san: mv.san,
          uci: `${mv.from}${mv.to}${mv.promotion || ''}`,
        };
        gameMoves.push({
          ply: 1,
          san: mv.san,
          uci: `${mv.from}${mv.to}${mv.promotion || ''}`,
          fen: chess.fen(),
          from: mv.from,
          to: mv.to,
          isTrigger: true,
          color: mv.color,
        });
      }
      puzzleFen = chess.fen();
      playerColor = chess.turn();
    } else {
      const chess = new Chess();
      const tokens = raw.pgn.trim().split(/\s+/).filter(Boolean);
      startFen = chess.fen();

      // Lichess pgn contains all moves up to and including the trigger blunder move.
      for (let i = 0; i < tokens.length; i++) {
        const fenBefore = chess.fen();
        const mv = chess.move(tokens[i]);
        if (!mv) return null;
        const isLast = i === tokens.length - 1;
        if (isLast) {
          startFen = fenBefore;
          triggerMove = {
            from: mv.from,
            to: mv.to,
            san: mv.san,
            uci: `${mv.from}${mv.to}${mv.promotion || ''}`,
          };
        }
        gameMoves.push({
          ply: i + 1,
          san: mv.san,
          uci: `${mv.from}${mv.to}${mv.promotion || ''}`,
          fen: chess.fen(),
          from: mv.from,
          to: mv.to,
          isTrigger: isLast,
          color: mv.color,
        });
      }
      puzzleFen = chess.fen();
      playerColor = chess.turn();
    }
    const solutionMoves: PuzzleMoveNode[] = [];
    const solChess = new Chess(puzzleFen);

    for (let i = 0; i < raw.solution.length; i++) {
      const uci = raw.solution[i];
      if (!uci || uci.length < 4) return null;
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length > 4 ? uci[4] : undefined;
      const mv = solChess.move({ from, to, promotion });
      if (!mv) return null;
      solutionMoves.push({
        ply: gameMoves.length + i + 1,
        san: mv.san,
        uci,
        fen: solChess.fen(),
        from: mv.from,
        to: mv.to,
        isPuzzleSolution: true,
        color: mv.color,
      });
    }

    if (solutionMoves.length === 0) return null;

    return {
      ...raw,
      startFen,
      puzzleFen,
      triggerMove,
      playerColor,
      gameMoves,
      solutionMoves,
      puzzleStartIndex: gameMoves.length - 1,
    };
  } catch {
    return null;
  }
}

export function calculateRatingChange(
  playerRating: number,
  puzzleRating: number,
  result: AttemptResult,
  rated: boolean
): number {
  if (!rated) return 0;
  const expected = 1 / (1 + Math.pow(10, (puzzleRating - playerRating) / 400));
  const K = 32;
  if (result === 'solved_first') {
    const rawDelta = Math.round(K * (1 - expected));
    return Math.max(4, Math.min(36, rawDelta));
  }
  if (result === 'solved_retry') {
    // Partial penalty or modest change on retry solve
    const rawDelta = Math.round(K * (0.35 - expected) * 0.65);
    return Math.max(-18, Math.min(8, rawDelta));
  }
  // given_up
  const rawDelta = Math.round(K * (0 - expected));
  return Math.max(-36, Math.min(-6, rawDelta));
}

export function normalizeLichessPayload(payload: unknown): RawPuzzle | null {
  try {
    if (!payload || typeof payload !== 'object') return null;
    const obj = payload as Record<string, unknown>;
    const g = obj.game as Record<string, unknown> | undefined;
    const p = obj.puzzle as Record<string, unknown> | undefined;
    if (!g || !p) return null;
    if (typeof p.id !== 'string' || !Array.isArray(p.solution) || p.solution.length === 0) {
      return null;
    }
    const pgnStr = typeof g.pgn === 'string' ? g.pgn.trim() : '';
    const initialFen =
      typeof p.initialFen === 'string'
        ? p.initialFen
        : typeof obj.initialFen === 'string'
          ? obj.initialFen
          : undefined;
    const triggerUci =
      typeof p.triggerUci === 'string'
        ? p.triggerUci
        : typeof obj.triggerUci === 'string'
          ? obj.triggerUci
          : undefined;
    if (!pgnStr && !initialFen) {
      return null;
    }
    const players = Array.isArray(g.players) ? (g.players as Array<Record<string, unknown>>) : [];
    const white = players.find((pl) => pl.color === 'white');
    const black = players.find((pl) => pl.color === 'black');
    const perf = (g.perf as Record<string, unknown> | undefined) || {};

    return {
      id: p.id,
      rating: typeof p.rating === 'number' ? p.rating : 1500,
      plays: typeof p.plays === 'number' ? p.plays : 0,
      themes: Array.isArray(p.themes) ? p.themes.map(String) : ['mix'],
      solution: p.solution.map(String),
      initialPly: typeof p.initialPly === 'number' ? p.initialPly : 0,
      gameId: typeof g.id === 'string' ? g.id : '',
      clock: typeof g.clock === 'string' ? g.clock : '',
      perf: typeof perf.name === 'string' ? perf.name : 'Game',
      white: typeof white?.name === 'string' ? white.name : 'White',
      whiteRating: typeof white?.rating === 'number' ? white.rating : 0,
      black: typeof black?.name === 'string' ? black.name : 'Black',
      blackRating: typeof black?.rating === 'number' ? black.rating : 0,
      pgn: pgnStr,
      ...(initialFen ? { initialFen } : {}),
      ...(triggerUci ? { triggerUci } : {}),
      source: 'lichess',
    };
  } catch {
    return null;
  }
}

export function isLightSquare(file: string, rank: string | number): boolean {
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const fileIndex = files.indexOf(file.toLowerCase());
  const rankNum = Number(rank);
  if (fileIndex < 0 || !Number.isFinite(rankNum)) return false;
  // a1 (0+1=1) is dark; h1 (7+1=8) is light; e1 (4+1=5, White king) is dark
  return (fileIndex + rankNum) % 2 === 0;
}

export function puzzleMatchesTheme(puzzle: RawPuzzle, theme: ThemeKey): boolean {
  if (theme === 'mix') return true;
  if (theme === 'mate') {
    return (
      puzzle.themes.includes('mate') ||
      puzzle.themes.some((t) => /^mateIn[1-5]$/.test(t))
    );
  }
  if (theme === 'capturingDefender') {
    return (
      puzzle.themes.includes('capturingDefender') ||
      puzzle.themes.includes('removingDefender')
    );
  }
  if (theme === 'swallowsTailMate') {
    return puzzle.themes.some((t) => t.toLowerCase() === 'swallowstailmate');
  }
  if (theme === 'underPromotion') {
    return (
      puzzle.themes.includes('underPromotion') ||
      puzzle.solution.some(
        (uci) => uci.length >= 5 && ['n', 'b', 'r'].includes(uci[4].toLowerCase())
      )
    );
  }
  if (theme === 'promotion') {
    return (
      puzzle.themes.includes('promotion') ||
      puzzle.solution.some((uci) => uci.length >= 5)
    );
  }
  return puzzle.themes.includes(theme);
}

export function buildFullPgn(
  puzzle: PreparedPuzzle,
  displayedMoves: PuzzleMoveNode[]
): string {
  try {
    const chess = puzzle.initialFen ? new Chess(puzzle.initialFen) : new Chess();
    chess.header('Event', puzzle.perf ? `Lichess ${puzzle.perf}` : 'Olympus Tactics Trainer');
    chess.header('Site', puzzle.gameId ? `https://lichess.org/${puzzle.gameId}` : 'Olympus Tactics Trainer');
    if (puzzle.white) chess.header('White', puzzle.white);
    if (puzzle.black) chess.header('Black', puzzle.black);
    if (puzzle.whiteRating) chess.header('WhiteElo', String(puzzle.whiteRating));
    if (puzzle.blackRating) chess.header('BlackElo', String(puzzle.blackRating));
    chess.header('PuzzleId', puzzle.id);

    const movesToInclude = displayedMoves.length >= puzzle.gameMoves.length
      ? displayedMoves
      : puzzle.gameMoves;
    for (const node of movesToInclude) {
      const mv = chess.move(node.san);
      if (!mv) break;
    }
    return chess.pgn({ maxWidth: 0 });
  } catch {
    return puzzle.pgn || puzzle.initialFen || '';
  }
}

export function pickNextPuzzleFromPool(
  pool: RawPuzzle[],
  seenIds: Set<string>,
  theme: ThemeKey,
  difficulty: DifficultyKey,
  playerRating: number,
  autoRotateThemes: boolean,
  excludeIds?: Set<string>
): { puzzle: RawPuzzle | null; usedTheme: ThemeKey } {
  const unseen = pool.filter(
    (p) => !seenIds.has(p.id) && (!excludeIds || !excludeIds.has(p.id))
  );
  if (unseen.length === 0) return { puzzle: null, usedTheme: theme };

  const band = getDifficultyRatingBand(difficulty, playerRating);
  const byTheme = unseen.filter((p) => puzzleMatchesTheme(p, theme));

  const pickBestByRating = (candidates: RawPuzzle[]) => {
    const inBand = candidates.filter((p) => p.rating >= band.min && p.rating <= band.max);
    if (inBand.length > 0) {
      return inBand[Math.floor(Math.random() * inBand.length)];
    }
    const target = (band.min + band.max) / 2;
    const sorted = [...candidates].sort(
      (a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)
    );
    const slice = sorted.slice(0, Math.min(8, sorted.length));
    return slice[Math.floor(Math.random() * slice.length)];
  };

  if (byTheme.length > 0) {
    return { puzzle: pickBestByRating(byTheme), usedTheme: theme };
  }

  if (autoRotateThemes) {
    const rotated = ROTATABLE_THEMES.find((rk) =>
      unseen.some((p) => puzzleMatchesTheme(p, rk))
    );
    const fallback = pickBestByRating(unseen);
    return { puzzle: fallback, usedTheme: rotated || 'mix' };
  }

  return { puzzle: null, usedTheme: theme };
}

export interface ComputedStats {
  attempted: number;
  solved: number;
  firstTrySolved: number;
  givenUp: number;
  accuracy: number;
  currentStreak: number;
  bestStreak: number;
  avgSolvedRating: number;
  themeStats: ThemeStat[];
  strengths: ThemeStat[];
  weaknesses: ThemeStat[];
  difficultyStats: DifficultyStat[];
}

const SKIP_STAT_THEMES = new Set(['short', 'long', 'veryLong', 'oneMove', 'master', 'masterVsMaster', 'superGM']);

export function computeStats(history: HistoryEntry[]): ComputedStats {
  const attempted = history.length;
  let solved = 0;
  let firstTrySolved = 0;
  let givenUp = 0;
  let solvedRatingSum = 0;
  let bestStreak = 0;
  let runningStreak = 0;

  const themeBuckets = new Map<
    string,
    { attempts: number; solved: number; firstTry: number; givenUp: number; ratingSum: number; deltaSum: number }
  >();

  const diffBuckets: Record<DifficultyKey, { attempts: number; solved: number }> = {
    easiest: { attempts: 0, solved: 0 },
    easier: { attempts: 0, solved: 0 },
    normal: { attempts: 0, solved: 0 },
    harder: { attempts: 0, solved: 0 },
    hardest: { attempts: 0, solved: 0 },
  };

  // History is stored chronologically (oldest first -> newest last) when computing streak
  const ordered = [...history].sort((a, b) => a.timestamp - b.timestamp || a.index - b.index);

  for (const h of ordered) {
    const isSolved = h.result === 'solved_first' || h.result === 'solved_retry';
    if (isSolved) {
      solved++;
      solvedRatingSum += h.rating;
      if (h.result === 'solved_first') {
        firstTrySolved++;
        runningStreak++;
        if (runningStreak > bestStreak) bestStreak = runningStreak;
      } else {
        runningStreak = 0;
      }
    } else {
      givenUp++;
      runningStreak = 0;
    }

    const bucketKey: DifficultyKey =
      h.rating < 1200
        ? 'easiest'
        : h.rating < 1500
          ? 'easier'
          : h.rating < 1850
            ? 'normal'
            : h.rating < 2150
              ? 'harder'
              : 'hardest';
    diffBuckets[bucketKey].attempts++;
    if (isSolved) diffBuckets[bucketKey].solved++;

    const seenInRow = new Set<string>();
    for (const rawTheme of h.themes) {
      if (SKIP_STAT_THEMES.has(rawTheme) || seenInRow.has(rawTheme)) continue;
      seenInRow.add(rawTheme);
      const cur = themeBuckets.get(rawTheme) || {
        attempts: 0,
        solved: 0,
        firstTry: 0,
        givenUp: 0,
        ratingSum: 0,
        deltaSum: 0,
      };
      cur.attempts++;
      if (isSolved) cur.solved++;
      if (h.result === 'solved_first') cur.firstTry++;
      if (h.result === 'given_up') cur.givenUp++;
      cur.ratingSum += h.rating;
      cur.deltaSum += h.ratingDelta;
      themeBuckets.set(rawTheme, cur);
    }
  }

  const themeStats: ThemeStat[] = [...themeBuckets.entries()]
    .map(([key, b]) => ({
      key,
      label: formatThemeLabel(key),
      attempts: b.attempts,
      solved: b.solved,
      firstTry: b.firstTry,
      givenUp: b.givenUp,
      accuracy: b.attempts > 0 ? Math.round((b.solved / b.attempts) * 100) : 0,
      avgRating: b.attempts > 0 ? Math.round(b.ratingSum / b.attempts) : 0,
      ratingDelta: b.deltaSum,
    }))
    .sort((a, b) => b.attempts - a.attempts || b.accuracy - a.accuracy);

  const byAccuracyDesc = [...themeStats].sort(
    (a, b) => b.accuracy - a.accuracy || b.solved - a.solved || b.attempts - a.attempts
  );
  const strengths = byAccuracyDesc.filter((t) => t.accuracy >= 60).slice(0, 5);
  const weaknesses = [...themeStats]
    .sort((a, b) => a.accuracy - b.accuracy || b.givenUp - a.givenUp || b.attempts - a.attempts)
    .filter((t) => t.accuracy < 75 && t.attempts > 0)
    .slice(0, 5);

  const difficultyStats: DifficultyStat[] = DIFFICULTY_OPTIONS.map((d) => {
    const b = diffBuckets[d.key];
    return {
      key: d.key,
      label: `${d.label} (${d.rangeLabel})`,
      attempts: b.attempts,
      solved: b.solved,
      accuracy: b.attempts > 0 ? Math.round((b.solved / b.attempts) * 100) : 0,
    };
  });

  return {
    attempted,
    solved,
    firstTrySolved,
    givenUp,
    accuracy: attempted > 0 ? Math.round((solved / attempted) * 100) : 0,
    currentStreak: runningStreak,
    bestStreak,
    avgSolvedRating: solved > 0 ? Math.round(solvedRatingSum / solved) : 0,
    themeStats,
    strengths,
    weaknesses,
    difficultyStats,
  };
}

export function formatUciToCheckmateKingSquare(fen: string): string | null {
  try {
    const chess = new Chess(fen);
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${files[c]}${8 - r}`;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function getLegalDestinations(fen: string, fromSquare: string): string[] {
  try {
    const chess = new Chess(fen);
    const moves = chess.moves({ square: fromSquare as any, verbose: true });
    return [...new Set(moves.map((m) => m.to))];
  } catch {
    return [];
  }
}

export function needsPromotion(fen: string, fromSquare: string, toSquare: string): boolean {
  try {
    const chess = new Chess(fen);
    const moves = chess.moves({ square: fromSquare as any, verbose: true });
    return moves.some((m) => m.to === toSquare && Boolean(m.promotion));
  } catch {
    return false;
  }
}

export function isMoveLegal(fen: string, from: string, to: string, promotion?: string): boolean {
  try {
    const chess = new Chess(fen);
    const mv = chess.move({ from, to, promotion: promotion as any });
    return Boolean(mv);
  } catch {
    return false;
  }
}
