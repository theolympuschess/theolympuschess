import type { AppSettings, HistoryEntry, RawLichessPuzzle, StatsData } from './types';

const KEYS = {
  settings: 'blind_tactics_settings_v1',
  seenIds: 'blind_tactics_seen_ids_v1',
  history: 'blind_tactics_history_v1',
  stats: 'blind_tactics_stats_v1',
  batchProgress: 'blind_tactics_batch_cursor_v1',
  cachedQueue: 'blind_tactics_queue_v1',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  hiddenPlies: 4,
  boardSize: 620,
  difficulty: 'normal',
  angle: 'mix',
  autoRotateAngles: true,
  hideLegalCircles: false,
  showCoordinates: true,
  soundEnabled: true,
  autoNextOnSolve: false,
  flipByDefault: false,
  theme: 'light',
};

export const DEFAULT_STATS: StatsData = {
  totalPlayed: 0,
  solved: 0,
  perfectStreak: 0,
  bestStreak: 0,
  currentStreak: 0,
};

function safeGet(key: string): string | null {
  try {
    return typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem(key)
      : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Storage quota or private browsing mode
  }
}

export function loadSettings(): AppSettings {
  const raw = safeGet(KEYS.settings);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      hiddenPlies: Math.max(0, Math.min(20, Number(parsed.hiddenPlies ?? DEFAULT_SETTINGS.hiddenPlies))),
      boardSize: Math.max(320, Math.min(820, Number(parsed.boardSize ?? DEFAULT_SETTINGS.boardSize))),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  safeSet(KEYS.settings, JSON.stringify(settings));
}

const MAX_SEEN_IDS = 12000;

export function loadSeenIds(): Set<string> {
  const raw = safeGet(KEYS.seenIds);
  if (!raw) return new Set();
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveSeenIds(ids: Set<string>): void {
  const arr = Array.from(ids);
  const trimmed = arr.length > MAX_SEEN_IDS ? arr.slice(arr.length - MAX_SEEN_IDS) : arr;
  safeSet(KEYS.seenIds, JSON.stringify(trimmed));
}

export function clearSeenIds(): void {
  safeSet(KEYS.seenIds, '[]');
}

export function loadHistory(): HistoryEntry[] {
  const raw = safeGet(KEYS.history);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(history: HistoryEntry[]): void {
  safeSet(KEYS.history, JSON.stringify(history.slice(0, 150)));
}

export function loadStats(): StatsData {
  const raw = safeGet(KEYS.stats);
  if (!raw) return { ...DEFAULT_STATS };
  try {
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveStats(stats: StatsData): void {
  safeSet(KEYS.stats, JSON.stringify(stats));
}

export function loadBatchCursor(): number {
  const raw = safeGet(KEYS.batchProgress);
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

export function saveBatchCursor(cursor: number): void {
  safeSet(KEYS.batchProgress, String(cursor));
}

const MAX_CACHED_QUEUE = 100;

export function loadCachedQueue(): RawLichessPuzzle[] {
  const raw = safeGet(KEYS.cachedQueue);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCachedQueue(queue: RawLichessPuzzle[]): void {
  safeSet(KEYS.cachedQueue, JSON.stringify(queue.slice(0, MAX_CACHED_QUEUE)));
}
