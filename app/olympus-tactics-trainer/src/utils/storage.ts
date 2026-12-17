import { DEFAULT_PREFERENCES, INITIAL_RATING } from '../data/catalog';
import { HistoryEntry, RawPuzzle, RatingPoint, RushRunRecord, UserPreferences } from '../types/chess';

const KEYS = {
  prefs: 'olympus_tactics_prefs_v1',
  rating: 'olympus_tactics_rating_v1',
  peakRating: 'olympus_tactics_peak_v1',
  ratingHistory: 'olympus_tactics_rating_curve_v1',
  seenIds: 'olympus_tactics_seen_ids_v1',
  history: 'olympus_tactics_history_v1',
  buffer: 'olympus_tactics_buffer_v1',
  rushHistory: 'olympus_tactics_rush_history_v1',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable
  }
}

export function loadPreferences(): UserPreferences {
  const saved = safeRead<Partial<UserPreferences>>(KEYS.prefs, {});
  return { ...DEFAULT_PREFERENCES, ...saved };
}

export function savePreferences(prefs: UserPreferences): void {
  safeWrite(KEYS.prefs, prefs);
}

export function loadRating(): { rating: number; peakRating: number; curve: RatingPoint[] } {
  const rating = safeRead<number>(KEYS.rating, INITIAL_RATING);
  const peakRating = safeRead<number>(KEYS.peakRating, rating);
  const curve = safeRead<RatingPoint[]>(KEYS.ratingHistory, [
    { step: 0, rating, timestamp: Date.now() },
  ]);
  return {
    rating: Number.isFinite(rating) ? rating : INITIAL_RATING,
    peakRating: Number.isFinite(peakRating) ? Math.max(peakRating, rating) : rating,
    curve: Array.isArray(curve) && curve.length > 0 ? curve : [{ step: 0, rating, timestamp: Date.now() }],
  };
}

export function saveRating(rating: number, peakRating: number, curve: RatingPoint[]): void {
  safeWrite(KEYS.rating, rating);
  safeWrite(KEYS.peakRating, peakRating);
  safeWrite(KEYS.ratingHistory, curve.slice(-300));
}

export function loadSeenIds(): Set<string> {
  const arr = safeRead<string[]>(KEYS.seenIds, []);
  return new Set(Array.isArray(arr) ? arr : []);
}

export function saveSeenIds(ids: Set<string>): void {
  safeWrite(KEYS.seenIds, [...ids].slice(-50000));
}

export function loadHistory(): HistoryEntry[] {
  const arr = safeRead<HistoryEntry[]>(KEYS.history, []);
  return Array.isArray(arr) ? arr : [];
}

export function saveHistory(history: HistoryEntry[]): void {
  safeWrite(KEYS.history, history.slice(0, 1000));
}

export function loadCachedBuffer(): RawPuzzle[] {
  const arr = safeRead<RawPuzzle[]>(KEYS.buffer, []);
  return Array.isArray(arr) ? arr : [];
}

export function saveCachedBuffer(puzzles: RawPuzzle[]): void {
  // Keep up to 200 buffered puzzles cached for instant offline resume
  safeWrite(KEYS.buffer, puzzles.slice(0, 200));
}

export function loadRushHistory(): RushRunRecord[] {
  const arr = safeRead<RushRunRecord[]>(KEYS.rushHistory, []);
  return Array.isArray(arr) ? arr : [];
}

export function saveRushHistory(runs: RushRunRecord[]): void {
  safeWrite(KEYS.rushHistory, runs.slice(-500));
}
