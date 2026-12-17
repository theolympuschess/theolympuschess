import {
  DifficultyKey,
  RawPuzzle,
  RushModeConfig,
  RushModeKey,
  RushModeStat,
  RushRunRecord,
  RushStats,
} from '../types/chess';

export const RUSH_MODES: RushModeConfig[] = [
  {
    key: '1m',
    label: '1 min',
    shortLabel: '1m',
    durationSec: 60,
    maxStrikes: 3,
    description: '1 minute · 3 strikes',
  },
  {
    key: '2m',
    label: '2 min',
    shortLabel: '2m',
    durationSec: 120,
    maxStrikes: 3,
    description: '2 minutes · 3 strikes',
  },
  {
    key: '3m',
    label: '3 min',
    shortLabel: '3m',
    durationSec: 180,
    maxStrikes: 3,
    description: '3 minutes · 3 strikes',
  },
  {
    key: '4m',
    label: '4 min',
    shortLabel: '4m',
    durationSec: 240,
    maxStrikes: 3,
    description: '4 minutes · 3 strikes',
  },
  {
    key: '5m',
    label: '5 min',
    shortLabel: '5m',
    durationSec: 300,
    maxStrikes: 3,
    description: '5 minutes · 3 strikes',
  },
  {
    key: 'survival',
    label: 'Survival',
    shortLabel: 'Survival',
    durationSec: null,
    maxStrikes: 1,
    description: 'No timer · 1 mistake out',
  },
];

export const RUSH_MODE_MAP: Record<RushModeKey, RushModeConfig> = Object.fromEntries(
  RUSH_MODES.map((m) => [m.key, m])
) as Record<RushModeKey, RushModeConfig>;

export function getRushMode(key: RushModeKey): RushModeConfig {
  return RUSH_MODE_MAP[key] || RUSH_MODES[2];
}

export function formatRushClock(seconds: number | null): string {
  if (seconds === null) return '∞';
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatDurationCompact(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

/**
 * Escalates target rating smoothly like Chess.com Puzzle Rush as score climbs:
 * ~350 -> ~775 (score 5) -> ~1075 (score 10) -> ~1345 (score 17)
 * -> ~1555 (score 24) -> ~1750 (score 31) -> ~1890 (score 36) -> 2800+.
 */
export function getRushTargetRating(score: number): number {
  if (score <= 5) return 350 + score * 85;
  if (score <= 12) return 775 + (score - 5) * 60;
  if (score <= 24) return 1195 + (score - 12) * 30;
  if (score <= 36) return 1555 + (score - 24) * 28;
  return Math.min(2800, 1891 + (score - 36) * 25);
}

/**
 * Maps current rush score to Lichess batch difficulty angle for escalating batches.
 */
export function getRushDifficultyForScore(score: number): DifficultyKey {
  if (score < 7) return 'easiest';
  if (score < 16) return 'easier';
  if (score < 28) return 'normal';
  if (score < 39) return 'harder';
  return 'hardest';
}

/**
 * Picks the next non-repeating mixed-theme puzzle following a smooth Chess.com-style
 * monotonic rating progression. Never returns a puzzle whose ID is already in seenIds.
 */
export function pickNextRushPuzzle(
  pool: RawPuzzle[],
  seenIds: Set<string>,
  score: number,
  previousRating?: number,
  lastWasCorrect: boolean = true
): RawPuzzle | null {
  const unseen = pool.filter((p) => !seenIds.has(p.id));
  if (unseen.length === 0) return null;

  const curveTarget = getRushTargetRating(score);

  let effectiveTarget = curveTarget;
  let floorRating = 0;

  if (typeof previousRating === 'number' && Number.isFinite(previousRating)) {
    if (lastWasCorrect) {
      // Climb steadily after a solved puzzle, never dropping way below previous puzzle
      floorRating = Math.max(0, previousRating - 15);
      effectiveTarget = Math.max(curveTarget, previousRating + 22);
    } else {
      // After a mistake, hold steady near previous rating (like 1250 X -> 1245 -> 1254)
      floorRating = Math.max(0, previousRating - 40);
      effectiveTarget = Math.max(curveTarget, previousRating);
    }
  }

  // Prefer puzzles at or above the monotonic floor first so difficulty rises steadily
  const progressivePool = unseen.filter((p) => p.rating >= floorRating);
  const candidates = progressivePool.length > 0 ? progressivePool : unseen;

  const sorted = [...candidates].sort((a, b) => {
    const da = Math.abs(a.rating - effectiveTarget);
    const db = Math.abs(b.rating - effectiveTarget);
    if (da !== db) return da - db;
    return a.rating - b.rating;
  });

  // Only tie-break among near-identical rating matches (within 15 rating pts of closest)
  const bestDist = Math.abs(sorted[0].rating - effectiveTarget);
  const closeMatches = sorted.filter((p) => Math.abs(p.rating - effectiveTarget) <= bestDist + 15);
  return closeMatches[Math.floor(Math.random() * closeMatches.length)];
}

export function isSameLocalDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function computeRushStats(
  runs: RushRunRecord[],
  nowMs: number = Date.now()
): RushStats {
  let totalSolved = 0;
  let totalWrong = 0;
  let totalTimeSec = 0;
  let topScore = 0;
  let bestToday = 0;
  let scoreSum = 0;

  const buckets = new Map<
    RushModeKey,
    { runs: number; bestScore: number; scoreSum: number; solved: number; wrong: number }
  >();

  for (const mode of RUSH_MODES) {
    buckets.set(mode.key, { runs: 0, bestScore: 0, scoreSum: 0, solved: 0, wrong: 0 });
  }

  for (const run of runs) {
    totalSolved += run.score;
    totalWrong += run.wrongCount;
    totalTimeSec += run.durationUsedSec;
    scoreSum += run.score;
    if (run.score > topScore) topScore = run.score;
    if (isSameLocalDay(run.timestamp, nowMs) && run.score > bestToday) {
      bestToday = run.score;
    }

    const b = buckets.get(run.mode);
    if (b) {
      b.runs += 1;
      if (run.score > b.bestScore) b.bestScore = run.score;
      b.scoreSum += run.score;
      b.solved += run.score;
      b.wrong += run.wrongCount;
    }
  }

  const totalAttempted = totalSolved + totalWrong;
  const byMode: RushModeStat[] = RUSH_MODES.map((m) => {
    const b = buckets.get(m.key)!;
    const modeAttempts = b.solved + b.wrong;
    return {
      mode: m.key,
      label: m.label,
      runs: b.runs,
      bestScore: b.bestScore,
      avgScore: b.runs > 0 ? Math.round((b.scoreSum / b.runs) * 10) / 10 : 0,
      totalSolved: b.solved,
      accuracy: modeAttempts > 0 ? Math.round((b.solved / modeAttempts) * 100) : 0,
    };
  });

  return {
    totalRuns: runs.length,
    totalSolved,
    totalWrong,
    totalAttempted,
    accuracy: totalAttempted > 0 ? Math.round((totalSolved / totalAttempted) * 100) : 0,
    topScore,
    bestToday,
    avgScore: runs.length > 0 ? Math.round((scoreSum / runs.length) * 10) / 10 : 0,
    totalTimeSec,
    byMode,
  };
}
