import { DifficultyKey, RawPuzzle, ThemeKey } from '../types/chess';
import { normalizeLichessPayload } from './puzzleEngine';

const isFileProtocol = () =>
  typeof window !== 'undefined' && window.location.protocol === 'file:';

const LICHESS_BASE = 'https://lichess.org/api/puzzle';

async function fetchJsonWithTimeout(url: string, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchPuzzleBatch(
  theme: ThemeKey,
  difficulty: DifficultyKey,
  nb = 35
): Promise<{ puzzles: RawPuzzle[]; source: 'lichess' | 'offline'; rateLimited?: boolean }> {
  const clampedNb = Math.max(1, Math.min(50, nb));
  const urls = isFileProtocol()
    ? [`${LICHESS_BASE}/batch/${encodeURIComponent(theme)}?nb=${clampedNb}&difficulty=${encodeURIComponent(difficulty)}`]
    : [
        `/api/puzzle/batch?angle=${encodeURIComponent(theme)}&difficulty=${encodeURIComponent(difficulty)}&nb=${clampedNb}`,
        `${LICHESS_BASE}/batch/${encodeURIComponent(theme)}?nb=${clampedNb}&difficulty=${encodeURIComponent(difficulty)}`,
      ];

  let rateLimited = false;
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const isProxy = url.startsWith('/api/');
    try {
      const res = await fetchJsonWithTimeout(url, 8500);
      if (res.status === 429) {
        rateLimited = true;
        // If our shared server proxy is rate-limited, still try Lichess directly from the user's browser IP
        if (isProxy && i + 1 < urls.length) continue;
        break;
      }
      if (!res.ok) continue;
      const data = await res.json();
      const rawList = Array.isArray(data?.puzzles) ? data.puzzles : [];
      const normalized: RawPuzzle[] = [];
      for (const item of rawList) {
        const p = normalizeLichessPayload(item);
        if (p) normalized.push(p);
      }
      if (normalized.length > 0) {
        return { puzzles: normalized, source: 'lichess' };
      }
    } catch {
      // Try next endpoint or fall back cleanly
    }
  }
  return { puzzles: [], source: 'offline', rateLimited };
}

export async function fetchDailyPuzzle(): Promise<RawPuzzle | null> {
  const urls = isFileProtocol()
    ? [`${LICHESS_BASE}/daily`]
    : ['/api/puzzle/daily', `${LICHESS_BASE}/daily`];

  for (const url of urls) {
    try {
      const res = await fetchJsonWithTimeout(url, 8000);
      if (!res.ok) continue;
      const data = await res.json();
      const norm = normalizeLichessPayload(data);
      if (norm) return norm;
    } catch {
      // Try next
    }
  }
  return null;
}

export async function fetchPuzzleById(id: string): Promise<RawPuzzle | null> {
  const safeId = id.replace(/[^a-zA-Z0-9]/g, '');
  if (!safeId) return null;
  const urls = isFileProtocol()
    ? [`${LICHESS_BASE}/${safeId}`]
    : [`/api/puzzle/${safeId}`, `${LICHESS_BASE}/${safeId}`];

  for (const url of urls) {
    try {
      const res = await fetchJsonWithTimeout(url, 8000);
      if (!res.ok) continue;
      const data = await res.json();
      const norm = normalizeLichessPayload(data);
      if (norm) return norm;
    } catch {
      // Try next
    }
  }
  return null;
}
