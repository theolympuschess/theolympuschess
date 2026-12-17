import { DifficultyKey, RawPuzzle, ThemeKey } from '../types/chess';
import { normalizeLichessPayload, puzzleMatchesTheme } from './puzzleEngine';

const isFileProtocol = () =>
  typeof window !== 'undefined' && window.location.protocol === 'file:';

const LICHESS_BASE = 'https://lichess.org/api/puzzle';

let directLichessCooldownUntil = 0;
const clientHfCursor = new Map<string, number>();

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

async function fetchFromHfClientFallback(
  theme: ThemeKey,
  difficulty: DifficultyKey,
  nb: number
): Promise<RawPuzzle[]> {
  try {
    const band =
      difficulty === 'easiest'
        ? { min: 400, max: 1250 }
        : difficulty === 'easier'
          ? { min: 1050, max: 1550 }
          : difficulty === 'harder'
            ? { min: 1750, max: 2250 }
            : difficulty === 'hardest'
              ? { min: 2050, max: 3500 }
              : { min: 1250, max: 1900 };

    const url =
      theme === 'mix'
        ? `https://datasets-server.huggingface.co/rows?dataset=Lichess%2Fchess-puzzles&config=default&split=train&offset=${Math.floor(Math.random() * 4200000)}&length=100`
        : `https://datasets-server.huggingface.co/search?dataset=Lichess%2Fchess-puzzles&config=default&split=train&query=${encodeURIComponent(theme === 'mate' ? 'mateIn2' : theme)}&offset=${clientHfCursor.get(theme) ?? 0}&length=100`;

    const res = await fetchJsonWithTimeout(url, 8500);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      num_rows_total?: number;
      rows?: Array<{ row?: Record<string, unknown> }>;
    };
    if (theme !== 'mix') {
      const prev = clientHfCursor.get(theme) ?? 0;
      const total = typeof data.num_rows_total === 'number' && data.num_rows_total > 0 ? data.num_rows_total : 1000;
      clientHfCursor.set(theme, prev + 100 >= total ? 0 : prev + 100);
    }

    const inBand: RawPuzzle[] = [];
    const outBand: RawPuzzle[] = [];
    for (const entry of data.rows || []) {
      const row = entry.row;
      if (!row) continue;
      const id = String(row.PuzzleId || '');
      const fen = String(row.FEN || '');
      const movesStr = String(row.Moves || '').trim();
      const rating = Number(row.Rating || 1500);
      const plays = Number(row.NbPlays || 0);
      const themes = Array.isArray(row.Themes) ? row.Themes.map(String) : [];
      const gameId = String(row.GameId || '').split('#')[0].split('/')[0];
      const moves = movesStr.split(/\s+/).filter(Boolean);
      if (!id || !fen || moves.length < 2) continue;

      const raw: RawPuzzle = {
        id,
        rating,
        plays,
        themes,
        solution: moves.slice(1),
        initialPly: 0,
        gameId,
        clock: '',
        perf: 'Lichess',
        white: 'White',
        whiteRating: 0,
        black: 'Black',
        blackRating: 0,
        pgn: '',
        initialFen: fen,
        triggerUci: moves[0],
        source: 'lichess',
      };
      if (!puzzleMatchesTheme(raw, theme)) continue;
      if (rating >= band.min && rating <= band.max) inBand.push(raw);
      else outBand.push(raw);
    }
    return [...inBand, ...outBand].slice(0, nb);
  } catch {
    return [];
  }
}

export async function fetchPuzzleBatch(
  theme: ThemeKey,
  difficulty: DifficultyKey,
  nb = 35
): Promise<{ puzzles: RawPuzzle[]; source: 'lichess' | 'offline'; rateLimited?: boolean }> {
  const clampedNb = Math.max(1, Math.min(50, nb));
  const urls: string[] = [];
  if (!isFileProtocol()) {
    urls.push(
      `/api/puzzle/batch?angle=${encodeURIComponent(theme)}&difficulty=${encodeURIComponent(difficulty)}&nb=${clampedNb}`
    );
  }
  if (Date.now() >= directLichessCooldownUntil && isFileProtocol()) {
    urls.push(
      `${LICHESS_BASE}/batch/${encodeURIComponent(theme)}?nb=${clampedNb}&difficulty=${encodeURIComponent(difficulty)}`
    );
  }

  let rateLimited = false;
  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    const isProxy = url.startsWith('/api/');
    try {
      const res = await fetchJsonWithTimeout(url, 8500);
      if (res.status === 429) {
        rateLimited = true;
        if (!isProxy) directLichessCooldownUntil = Date.now() + 90_000;
        if (isProxy && i + 1 < urls.length) continue;
        break;
      }
      if (!res.ok) continue;
      const data = await res.json();
      if (data?.rateLimited) rateLimited = true;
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

  // Standalone file:// or offline-fallback direct HuggingFace attempt when Lichess rate-limited
  if (isFileProtocol()) {
    const hf = await fetchFromHfClientFallback(theme, difficulty, clampedNb);
    if (hf.length > 0) {
      return { puzzles: hf, source: 'lichess' };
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
  const urls: string[] = [];
  if (!isFileProtocol()) {
    urls.push(`/api/puzzle/${safeId}`);
  } else if (Date.now() >= directLichessCooldownUntil) {
    urls.push(`${LICHESS_BASE}/${safeId}`);
  }

  for (const url of urls) {
    try {
      const res = await fetchJsonWithTimeout(url, 8000);
      if (res.status === 429) {
        if (!url.startsWith('/api/')) directLichessCooldownUntil = Date.now() + 90_000;
        continue;
      }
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

