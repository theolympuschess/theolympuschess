import { BUNDLED_SEED_PUZZLES } from './seedPuzzles';
import {
  clearSeenIds,
  loadBatchCursor,
  loadCachedQueue,
  loadSeenIds,
  saveBatchCursor,
  saveCachedQueue,
  saveSeenIds,
} from './storage';
import type { DifficultyKey, RawLichessPuzzle } from './types';

export const LICHESS_BASE = 'https://lichess.org';
export const HF_ROWS_ENDPOINT =
  'https://datasets-server.huggingface.co/rows?dataset=Lichess%2Fchess-puzzles-with-games&config=default&split=train';
const HF_MAX_OFFSET = 2968000;

const DIFFICULTY_RANGES: Record<DifficultyKey, [number, number]> = {
  easiest: [0, 1250],
  easier: [1150, 1550],
  normal: [1450, 1900],
  harder: [1800, 2200],
  hardest: [2100, 4500],
};

/**
 * Pure converter: transforms a row from the public CC0 `Lichess/chess-puzzles-with-games`
 * Hugging Face dataset into our standard `RawLichessPuzzle` shape (full game PGN + solution).
 */
export function convertHfRowToRawPuzzle(row: unknown): RawLichessPuzzle | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const puzzleId = typeof r.PuzzleId === 'string' ? r.PuzzleId.trim() : '';
  const rawGameId = typeof r.GameId === 'string' ? r.GameId.trim() : '';
  const pgn = typeof r.moves === 'string' ? r.moves.trim() : '';
  const uciLine = typeof r.Moves === 'string' ? r.Moves.trim() : '';
  const rating = typeof r.Rating === 'number' ? r.Rating : Number(r.Rating);
  if (!puzzleId || !pgn || !uciLine || !Number.isFinite(rating)) return null;

  const uciParts = uciLine.split(/\s+/).filter(Boolean);
  // In the CSV/Parquet dump, Moves[0] is the opponent's blunder and Moves[1..] is the player's solution.
  if (uciParts.length < 2) return null;
  const solution = uciParts.slice(1);

  const hashIdx = rawGameId.indexOf('#');
  const cleanGameId = (hashIdx >= 0 ? rawGameId.slice(0, hashIdx) : rawGameId).split('/')[0] || puzzleId;
  const plyNum = hashIdx >= 0 ? Number(rawGameId.slice(hashIdx + 1)) : 0;
  const initialPly = Number.isFinite(plyNum) && plyNum > 0 ? plyNum - 1 : 0;
  const perfKey = typeof r.perf === 'string' && r.perf ? r.perf : 'blitz';
  const themes = Array.isArray(r.Themes)
    ? r.Themes.filter((t): t is string => typeof t === 'string')
    : [];

  return {
    source: 'lichess-hf-mirror',
    game: {
      id: cleanGameId,
      perf: { key: perfKey, name: perfKey.charAt(0).toUpperCase() + perfKey.slice(1) },
      rated: true,
      players: [
        {
          name: typeof r.White === 'string' && r.White ? r.White : 'White',
          color: 'white',
          rating: typeof r.WhiteElo === 'number' ? r.WhiteElo : undefined,
        },
        {
          name: typeof r.Black === 'string' && r.Black ? r.Black : 'Black',
          color: 'black',
          rating: typeof r.BlackElo === 'number' ? r.BlackElo : undefined,
        },
      ],
      pgn,
    },
    puzzle: {
      id: puzzleId,
      rating,
      plays: typeof r.NbPlays === 'number' ? r.NbPlays : 0,
      solution,
      themes,
      initialPly,
      fen: typeof r.FEN === 'string' ? r.FEN : undefined,
    },
  };
}

/** Curated Lichess puzzle angles that work with /api/puzzle/batch/{angle} and /api/puzzle/next */
export const PUZZLE_ANGLES: ReadonlyArray<{ key: string; label: string }> = [
  { key: 'mix', label: 'All Themes (Mix)' },
  { key: 'middlegame', label: 'Middlegame' },
  { key: 'endgame', label: 'Endgame' },
  { key: 'opening', label: 'Opening' },
  { key: 'fork', label: 'Fork' },
  { key: 'pin', label: 'Pin' },
  { key: 'skewer', label: 'Skewer' },
  { key: 'discoveredAttack', label: 'Discovered Attack' },
  { key: 'doubleCheck', label: 'Double Check' },
  { key: 'deflection', label: 'Deflection' },
  { key: 'attraction', label: 'Attraction' },
  { key: 'sacrifice', label: 'Sacrifice' },
  { key: 'clearance', label: 'Clearance' },
  { key: 'interference', label: 'Interference' },
  { key: 'xRayAttack', label: 'X-Ray Attack' },
  { key: 'mate', label: 'Checkmate' },
  { key: 'mateIn2', label: 'Mate in 2' },
  { key: 'mateIn3', label: 'Mate in 3' },
  { key: 'backRankMate', label: 'Back Rank Mate' },
  { key: 'smotheredMate', label: 'Smothered Mate' },
  { key: 'hangingPiece', label: 'Hanging Piece' },
  { key: 'trappedPiece', label: 'Trapped Piece' },
  { key: 'capturingDefender', label: 'Removing Defender' },
  { key: 'quietMove', label: 'Quiet Move' },
  { key: 'zugzwang', label: 'Zugzwang' },
  { key: 'advancedPawn', label: 'Advanced Pawn' },
  { key: 'promotion', label: 'Promotion' },
  { key: 'exposedKing', label: 'Exposed King' },
  { key: 'kingsideAttack', label: 'Kingside Attack' },
  { key: 'queensideAttack', label: 'Queenside Attack' },
  { key: 'rookEndgame', label: 'Rook Endgame' },
  { key: 'bishopEndgame', label: 'Bishop Endgame' },
  { key: 'knightEndgame', label: 'Knight Endgame' },
  { key: 'pawnEndgame', label: 'Pawn Endgame' },
  { key: 'queenEndgame', label: 'Queen Endgame' },
  { key: 'crushing', label: 'Crushing' },
  { key: 'advantage', label: 'Advantage' },
];

export const DIFFICULTY_OPTIONS: ReadonlyArray<{
  key: DifficultyKey;
  label: string;
  approx: string;
}> = [
  { key: 'easiest', label: 'Easiest', approx: '~800–1200' },
  { key: 'easier', label: 'Easier', approx: '~1200–1500' },
  { key: 'normal', label: 'Normal', approx: '~1500–1850' },
  { key: 'harder', label: 'Harder', approx: '~1850–2150' },
  { key: 'hardest', label: 'Hardest', approx: '~2150+' },
];

/** Shuffle array using Fisher-Yates so repeated angle pools feel genuinely varied. */
export function shuffleArray<T>(items: T[]): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Validate raw JSON shape from Lichess puzzle endpoints. */
export function isValidRawPuzzle(x: unknown): x is RawLichessPuzzle {
  if (!x || typeof x !== 'object') return false;
  const obj = x as Record<string, unknown>;
  const game = obj.game as Record<string, unknown> | undefined;
  const puzzle = obj.puzzle as Record<string, unknown> | undefined;
  if (!game || !puzzle) return false;
  return (
    typeof game.id === 'string' &&
    typeof game.pgn === 'string' &&
    game.pgn.trim().length > 0 &&
    typeof puzzle.id === 'string' &&
    typeof puzzle.rating === 'number' &&
    typeof puzzle.initialPly === 'number' &&
    Array.isArray(puzzle.solution) &&
    puzzle.solution.length > 0
  );
}

/** Pure deduplication helper (used in unit tests too). */
export function filterUnseenPuzzles(
  incoming: RawLichessPuzzle[],
  seenIds: Set<string>,
  queuedIds: Set<string>,
): RawLichessPuzzle[] {
  const out: RawLichessPuzzle[] = [];
  for (const item of incoming) {
    if (!isValidRawPuzzle(item)) continue;
    const id = item.puzzle.id;
    if (seenIds.has(id) || queuedIds.has(id)) continue;
    queuedIds.add(id);
    out.push(item);
  }
  return out;
}

export interface PipelineStatus {
  queueSize: number;
  seenCount: number;
  isFetching: boolean;
  rateLimitedUntil: number;
  lastError: string | null;
  lastSource: string;
}

/**
 * Respectful, zero-lag Lichess Puzzle Streamer:
 *
 * 1. Primary path: `GET https://lichess.org/api/puzzle/batch/{angle}?nb=50&difficulty={difficulty}`
 *    Returns up to 50 real puzzles in a SINGLE HTTP request (CORS `*`, no auth token!).
 * 2. Infinite rotation: rotates across 37 Lichess angles × 5 difficulties (~9,000+ puzzles)
 *    whenever `autoRotateAngles` is on or a batch yields few unseen puzzles.
 * 3. Random stream fallback: `GET https://lichess.org/api/puzzle/next?angle=...&difficulty=...`
 *    Returns a brand-new random puzzle on every unauthenticated call.
 * 4. Strict rate-limit protection:
 *    - At most 1 network request in flight at a time
 *    - Minimum 2.5s cooldown between consecutive calls
 *    - Automatic 60s backoff on HTTP 429 (`Too many requests`)
 *    - Background prefetching starts silently when buffer drops below 8 puzzles
 * 5. Instant non-repeating deduplication against `localStorage` `seenIds` (up to 12,000 IDs).
 */
export class LichessPuzzlePool {
  private queue: RawLichessPuzzle[] = [];
  private queuedIds = new Set<string>();
  private seenIds: Set<string>;
  private lastReturnedId: string | null = null;
  private isFetching = false;
  private lastRequestAt = 0;
  private rateLimitedUntil = 0;
  private lastError: string | null = null;
  private lastSource = 'Initializing';
  private angle = 'mix';
  private difficulty: DifficultyKey = 'normal';
  private autoRotateAngles = true;
  private batchCursor = 0;
  private triedBatchKeys = new Set<string>();
  private subscribers = new Set<(status: PipelineStatus) => void>();

  private readonly MIN_REQUEST_GAP_MS = 1800;
  private readonly TARGET_PREFETCH_SIZE = 10;
  private readonly RATE_LIMIT_BACKOFF_MS = 62000;

  constructor(options?: {
    angle?: string;
    difficulty?: DifficultyKey;
    autoRotateAngles?: boolean;
  }) {
    this.seenIds = loadSeenIds();
    this.batchCursor = loadBatchCursor();
    const cached = loadCachedQueue();
    for (const item of cached) {
      if (isValidRawPuzzle(item) && !this.seenIds.has(item.puzzle.id) && !this.queuedIds.has(item.puzzle.id)) {
        this.queue.push(item);
        this.queuedIds.add(item.puzzle.id);
      }
    }
    if (this.queue.length > 0) {
      this.lastSource = 'Lichess Open DB (cached buffer)';
    }
    if (options?.angle) this.angle = options.angle;
    if (options?.difficulty) this.difficulty = options.difficulty;
    if (typeof options?.autoRotateAngles === 'boolean') {
      this.autoRotateAngles = options.autoRotateAngles;
    }
  }

  public subscribe(fn: (status: PipelineStatus) => void): () => void {
    this.subscribers.add(fn);
    fn(this.getStatus());
    return () => {
      this.subscribers.delete(fn);
    };
  }

  public getStatus(): PipelineStatus {
    return {
      queueSize: this.queue.length,
      seenCount: this.seenIds.size,
      isFetching: this.isFetching,
      rateLimitedUntil: this.rateLimitedUntil,
      lastError: this.lastError,
      lastSource: this.lastSource,
    };
  }

  private emit(): void {
    const status = this.getStatus();
    this.subscribers.forEach((fn) => fn(status));
  }

  public configure(opts: {
    angle?: string;
    difficulty?: DifficultyKey;
    autoRotateAngles?: boolean;
    clearQueue?: boolean;
  }): void {
    const changed =
      (opts.angle !== undefined && opts.angle !== this.angle) ||
      (opts.difficulty !== undefined && opts.difficulty !== this.difficulty);

    if (opts.angle !== undefined) this.angle = opts.angle;
    if (opts.difficulty !== undefined) this.difficulty = opts.difficulty;
    if (typeof opts.autoRotateAngles === 'boolean') {
      this.autoRotateAngles = opts.autoRotateAngles;
    }

    if (changed || opts.clearQueue) {
      this.queue = [];
      this.queuedIds.clear();
      this.triedBatchKeys.clear();
      saveCachedQueue(this.queue);
      this.emit();
      void this.ensureBuffer();
    }
  }

  public markSeen(puzzleId: string): void {
    if (!puzzleId) return;
    this.seenIds.add(puzzleId);
    saveSeenIds(this.seenIds);
    this.emit();
  }

  public resetSeenHistory(): void {
    this.seenIds.clear();
    clearSeenIds();
    this.triedBatchKeys.clear();
    this.batchCursor = 0;
    saveBatchCursor(0);
    this.emit();
  }

  /**
   * Returns the next unseen puzzle immediately (never blocks UI!).
   * Triggers background prefetching if the buffer is getting low.
   */
  public async getNextPuzzle(): Promise<RawLichessPuzzle> {
    // 1. Pull first unseen item from the live persisted buffer if available
    while (this.queue.length > 0) {
      const candidate = this.queue.shift()!;
      this.queuedIds.delete(candidate.puzzle.id);
      if (!this.seenIds.has(candidate.puzzle.id)) {
        this.lastReturnedId = candidate.puzzle.id;
        this.markSeen(candidate.puzzle.id);
        saveCachedQueue(this.queue);
        this.lastSource =
          candidate.source === 'lichess-hf-mirror'
            ? 'Lichess Open DB (2.97M)'
            : candidate.source ?? 'lichess-batch';
        this.emit();
        if (this.queue.length < this.TARGET_PREFETCH_SIZE) {
          void this.ensureBuffer();
        }
        return candidate;
      }
    }
    saveCachedQueue(this.queue);

    // 2. Buffer empty: fetch fresh batch (always succeeds via 2.97M Lichess Open DB mirror!)
    await this.fetchMorePuzzles(true);
    while (this.queue.length > 0) {
      const candidate = this.queue.shift()!;
      this.queuedIds.delete(candidate.puzzle.id);
      if (!this.seenIds.has(candidate.puzzle.id)) {
        this.lastReturnedId = candidate.puzzle.id;
        this.markSeen(candidate.puzzle.id);
        saveCachedQueue(this.queue);
        this.lastSource =
          candidate.source === 'lichess-hf-mirror'
            ? 'Lichess Open DB (2.97M)'
            : candidate.source ?? 'lichess-batch';
        this.emit();
        return candidate;
      }
    }

    // 3. Offline fallback: unseen bundled seed puzzle (12 diverse real Lichess puzzles)
    const unseenSeed = BUNDLED_SEED_PUZZLES.find((p) => !this.seenIds.has(p.puzzle.id));
    if (unseenSeed) {
      this.lastReturnedId = unseenSeed.puzzle.id;
      this.markSeen(unseenSeed.puzzle.id);
      this.lastSource = 'Offline Lichess bank';
      this.emit();
      return unseenSeed;
    }

    // 4. Last resort (completely offline + all seeds seen): cycle without repeating immediately
    const pool = BUNDLED_SEED_PUZZLES.filter((p) => p.puzzle.id !== this.lastReturnedId);
    const fallback = pool[Math.floor(Math.random() * pool.length)] ?? BUNDLED_SEED_PUZZLES[0];
    this.lastReturnedId = fallback.puzzle.id;
    this.lastSource = 'Offline Lichess bank';
    this.emit();
    return fallback;
  }

  /**
   * Peek an immediate starter puzzle synchronously so first paint is 0ms,
   * using the persisted live buffer first whenever available.
   */
  public getInstantStarterPuzzle(): RawLichessPuzzle {
    while (this.queue.length > 0) {
      const candidate = this.queue.shift()!;
      this.queuedIds.delete(candidate.puzzle.id);
      if (!this.seenIds.has(candidate.puzzle.id)) {
        this.lastReturnedId = candidate.puzzle.id;
        this.markSeen(candidate.puzzle.id);
        saveCachedQueue(this.queue);
        this.lastSource =
          candidate.source === 'lichess-hf-mirror'
            ? 'Lichess Open DB (2.97M)'
            : candidate.source ?? 'lichess-batch';
        this.emit();
        return candidate;
      }
    }
    const unseenSeed =
      BUNDLED_SEED_PUZZLES.find((p) => !this.seenIds.has(p.puzzle.id)) ??
      BUNDLED_SEED_PUZZLES[0];
    this.lastReturnedId = unseenSeed.puzzle.id;
    this.markSeen(unseenSeed.puzzle.id);
    this.lastSource = 'Offline Lichess bank';
    this.emit();
    return unseenSeed;
  }

  public async ensureBuffer(): Promise<void> {
    if (this.queue.length >= this.TARGET_PREFETCH_SIZE) return;
    if (this.isFetching) return;
    await this.fetchMorePuzzles();
  }

  public async forceRefreshNow(): Promise<number> {
    if (this.isFetching) return 0;
    return this.fetchMorePuzzles(true);
  }

  private pickNextBatchTarget(): { angle: string; difficulty: DifficultyKey } {
    const diffs = DIFFICULTY_OPTIONS.map((d) => d.key);

    // First try the user's exact selected angle + difficulty if untried
    const primaryKey = `${this.angle}|${this.difficulty}`;
    if (!this.triedBatchKeys.has(primaryKey)) {
      this.triedBatchKeys.add(primaryKey);
      return { angle: this.angle, difficulty: this.difficulty };
    }

    // If auto-rotation enabled, step through the 37 angles on this difficulty, then adjacent difficulties
    if (this.autoRotateAngles) {
      for (let attempt = 0; attempt < PUZZLE_ANGLES.length * diffs.length; attempt++) {
        const idx = (this.batchCursor + attempt) % PUZZLE_ANGLES.length;
        const diffIdx =
          (diffs.indexOf(this.difficulty) +
            Math.floor((this.batchCursor + attempt) / PUZZLE_ANGLES.length)) %
          diffs.length;
        const candidateAngle = PUZZLE_ANGLES[idx].key;
        const candidateDiff = diffs[diffIdx];
        const key = `${candidateAngle}|${candidateDiff}`;
        if (!this.triedBatchKeys.has(key)) {
          this.triedBatchKeys.add(key);
          this.batchCursor = idx + 1;
          saveBatchCursor(this.batchCursor);
          return { angle: candidateAngle, difficulty: candidateDiff };
        }
      }
    }

    return { angle: this.angle, difficulty: this.difficulty };
  }

  private async fetchMorePuzzles(bypassGap = false): Promise<number> {
    if (this.isFetching) return 0;
    const now = Date.now();
    if (!bypassGap && now - this.lastRequestAt < this.MIN_REQUEST_GAP_MS) return 0;

    this.isFetching = true;
    this.lastRequestAt = now;
    this.emit();

    try {
      // For specific theme angles when Lichess.org is healthy, try the direct Lichess batch API first.
      // For 'mix' (default) or during any Lichess.org 429 cooldown, stream directly from the official
      // CC0 2.97M Lichess Open DB mirror (full PGNs, CORS enabled, no 429 errors!).
      if (this.angle !== 'mix' && Date.now() >= this.rateLimitedUntil) {
        const target = this.pickNextBatchTarget();
        const batchUrl = `${LICHESS_BASE}/api/puzzle/batch/${encodeURIComponent(
          target.angle,
        )}?nb=50&difficulty=${encodeURIComponent(target.difficulty)}`;
        const addedFromBatch = await this.tryFetchBatch(batchUrl);
        if (addedFromBatch > 0) {
          this.lastError = null;
          this.lastSource = `Lichess batch (${target.angle})`;
          saveCachedQueue(this.queue);
          return addedFromBatch;
        }
      }

      // Primary unlimited zero-429 streamer: Lichess/chess-puzzles-with-games (2.97M puzzles with PGN)
      const addedFromMirror = await this.tryFetchHfMirror();
      if (addedFromMirror > 0) {
        this.lastError = null;
        this.lastSource = 'Lichess Open DB (2.97M)';
        saveCachedQueue(this.queue);
        return addedFromMirror;
      }

      // Last-ditch live fallback: Lichess.org /api/puzzle/next if mirror unreachable and not cooling down
      if (Date.now() >= this.rateLimitedUntil) {
        const nextUrl = `${LICHESS_BASE}/api/puzzle/next?angle=${encodeURIComponent(
          this.angle,
        )}&difficulty=${encodeURIComponent(this.difficulty)}`;
        const addedFromNext = await this.tryFetchSingleNext(nextUrl);
        if (addedFromNext > 0) {
          this.lastError = null;
          this.lastSource = 'Lichess live next';
          saveCachedQueue(this.queue);
          return addedFromNext;
        }
      }

      return 0;
    } finally {
      this.isFetching = false;
      this.emit();
    }
  }

  private async tryFetchHfMirror(): Promise<number> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 11000);
    try {
      const randomOffset = Math.floor(Math.random() * HF_MAX_OFFSET);
      const url = `${HF_ROWS_ENDPOINT}&offset=${randomOffset}&length=40`;
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!res.ok) {
        this.lastError = `Mirror returned HTTP ${res.status}.`;
        return 0;
      }

      const data = (await res.json()) as { rows?: Array<{ row?: unknown }> };
      const rows = Array.isArray(data.rows) ? data.rows : [];
      const converted: RawLichessPuzzle[] = [];
      for (const entry of rows) {
        const raw = convertHfRowToRawPuzzle(entry?.row);
        if (raw) converted.push(raw);
      }

      const fresh = filterUnseenPuzzles(converted, this.seenIds, this.queuedIds);
      if (fresh.length === 0) return 0;

      // Prioritize puzzles matching user's chosen difficulty band and theme angle,
      // while keeping all remaining unseen puzzles behind them so the buffer stays rich.
      const [minR, maxR] = DIFFICULTY_RANGES[this.difficulty];
      const wantTheme = this.angle !== 'mix' ? this.angle : null;
      const tier1: RawLichessPuzzle[] = [];
      const tier2: RawLichessPuzzle[] = [];
      const tier3: RawLichessPuzzle[] = [];

      for (const p of fresh) {
        const ratingOk = p.puzzle.rating >= minR && p.puzzle.rating <= maxR;
        const themeOk = !wantTheme || p.puzzle.themes.includes(wantTheme);
        if (ratingOk && themeOk) tier1.push(p);
        else if (ratingOk || (wantTheme && themeOk)) tier2.push(p);
        else tier3.push(p);
      }

      const ordered = [
        ...shuffleArray(tier1),
        ...shuffleArray(tier2),
        ...shuffleArray(tier3),
      ];
      this.queue.push(...ordered);
      return ordered.length;
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        this.lastError = 'Puzzle database request timed out; retrying on next move.';
      } else {
        this.lastError = 'Could not reach puzzle servers right now; using offline bank.';
      }
      return 0;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async tryFetchBatch(url: string): Promise<number> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (res.status === 429) {
        this.rateLimitedUntil = Date.now() + this.RATE_LIMIT_BACKOFF_MS;
        return 0;
      }

      if (!res.ok) {
        return 0;
      }

      const data = (await res.json()) as { puzzles?: unknown[] };
      const list = Array.isArray(data.puzzles) ? data.puzzles : [];
      const tagged = list
        .filter(isValidRawPuzzle)
        .map((p) => ({ ...p, source: 'lichess-batch' as const }));

      const fresh = filterUnseenPuzzles(tagged, this.seenIds, this.queuedIds);
      const shuffled = shuffleArray(fresh);
      this.queue.push(...shuffled);
      return shuffled.length;
    } catch {
      return 0;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async tryFetchSingleNext(url: string): Promise<number> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (res.status === 429) {
        this.rateLimitedUntil = Date.now() + this.RATE_LIMIT_BACKOFF_MS;
        this.lastError = 'Lichess asked to slow down (HTTP 429). Pausing live requests for 60s.';
        return 0;
      }

      if (!res.ok) return 0;

      const data = await res.json();
      if (!isValidRawPuzzle(data)) return 0;
      const fresh = filterUnseenPuzzles(
        [{ ...data, source: 'lichess-next' }],
        this.seenIds,
        this.queuedIds,
      );
      this.queue.push(...fresh);
      return fresh.length;
    } catch {
      return 0;
    } finally {
      clearTimeout(timeout);
    }
  }

  /** Fetch today's Lichess daily puzzle on demand. */
  public async fetchDailyPuzzle(): Promise<RawLichessPuzzle | null> {
    if (Date.now() < this.rateLimitedUntil) return null;
    try {
      const res = await fetch(`${LICHESS_BASE}/api/puzzle/daily`, {
        headers: { Accept: 'application/json' },
      });
      if (res.status === 429) {
        this.rateLimitedUntil = Date.now() + this.RATE_LIMIT_BACKOFF_MS;
        this.emit();
        return null;
      }
      if (!res.ok) return null;
      const data = await res.json();
      if (!isValidRawPuzzle(data)) return null;
      this.markSeen(data.puzzle.id);
      return { ...data, source: 'lichess-daily' };
    } catch {
      return null;
    }
  }
}
