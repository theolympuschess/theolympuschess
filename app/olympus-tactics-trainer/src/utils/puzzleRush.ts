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
 * Escalates target rating smoothly like Chess.com Puzzle Rush as score climbs.
 */
export function getRushTargetRating(score: number): number {
  if (score <= 2) return 700 + score * 90;
  if (score <= 8) return 900 + (score - 2) * 75;
  if (score <= 18) return 1350 + (score - 8) * 55;
  if (score <= 30) return 1900 + (score - 18) * 40;
  return Math.min(2800, 2380 + (score - 30) * 30);
}

/**
 * Maps current rush score to Lichess batch difficulty angle for escalating batches.
 */
export function getRushDifficultyForScore(score: number): DifficultyKey {
  if (score < 5) return 'easiest';
  if (score < 12) return 'easier';
  if (score < 22) return 'normal';
  if (score < 32) return 'harder';
  return 'hardest';
}

/**
 * Picks the next non-repeating mixed-theme puzzle closest to the escalating Rush target rating.
 * Never returns a puzzle whose ID is already in seenIds.
 */
export function pickNextRushPuzzle(
  pool: RawPuzzle[],
  seenIds: Set<string>,
  score: number
): RawPuzzle | null {
  const unseen = pool.filter((p) => !seenIds.has(p.id));
  if (unseen.length === 0) return null;

  const target = getRushTargetRating(score);
  const sorted = [...unseen].sort(
    (a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)
  );
  // Randomize slightly among top 5 closest matches so runs stay fresh and varied
  const band = sorted.slice(0, Math.min(5, sorted.length));
  return band[Math.floor(Math.random() * band.length)];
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
