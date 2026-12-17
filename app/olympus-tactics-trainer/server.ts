import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_DIFFICULTIES = new Set(['easiest', 'easier', 'normal', 'harder', 'hardest']);
const ALLOWED_ANGLES = new Set([
  'mix',
  'opening', 'middlegame', 'endgame', 'rookEndgame', 'bishopEndgame',
  'pawnEndgame', 'knightEndgame', 'queenEndgame', 'queenRookEndgame',
  'advancedPawn', 'attackingF2F7', 'capturingDefender', 'removingDefender',
  'discoveredAttack', 'doubleCheck', 'exposedKing', 'fork', 'hangingPiece',
  'kingsideAttack', 'pin', 'queensideAttack', 'sacrifice', 'skewer', 'trappedPiece',
  'attraction', 'clearance', 'collinearMove', 'discoveredCheck', 'defensiveMove',
  'deflection', 'interference', 'intermezzo', 'quietMove', 'xRayAttack', 'zugzwang',
  'mate', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5',
  'anastasiaMate', 'arabianMate', 'backRankMate', 'balestraMate', 'blindSwineMate',
  'bodenMate', 'cornerMate', 'doubleBishopMate', 'dovetailMate', 'epauletteMate',
  'hookMate', 'killBoxMate', 'pillsburysMate', 'morphysMate', 'operaMate',
  'swallowsTailMate', 'triangleMate', 'vukovicMate', 'smotheredMate',
  'castling', 'enPassant', 'promotion', 'underPromotion',
  'equality', 'advantage', 'crushing',
  'oneMove', 'short', 'long', 'veryLong',
  'master', 'masterVsMaster',
]);

let lichessCooldownUntil = 0;
let lichessByIdCooldownUntil = 0;
const themeSearchCursor = new Map<string, number>();
const puzzleByIdCache = new Map<string, string>();

function difficultyBand(diff: string): { min: number; max: number } {
  switch (diff) {
    case 'easiest':
      return { min: 400, max: 1250 };
    case 'easier':
      return { min: 1050, max: 1550 };
    case 'harder':
      return { min: 1750, max: 2250 };
    case 'hardest':
      return { min: 2050, max: 3500 };
    default:
      return { min: 1250, max: 1900 };
  }
}

function hfRowMatchesAngle(themes: string[], angle: string): boolean {
  if (angle === 'mix') return true;
  if (angle === 'mate') {
    return themes.includes('mate') || themes.some((t) => /^mateIn[1-5]$/.test(t));
  }
  if (angle === 'capturingDefender') {
    return themes.includes('capturingDefender') || themes.includes('removingDefender');
  }
  if (angle === 'swallowsTailMate') {
    return themes.some((t) => t.toLowerCase() === 'swallowstailmate');
  }
  return themes.includes(angle);
}

async function fetchFromHfFallback(angle: string, difficulty: string, nb: number) {
  const band = difficultyBand(difficulty);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    let url: string;
    if (angle === 'mix') {
      const randomOffset = Math.floor(Math.random() * 4200000);
      url = `https://datasets-server.huggingface.co/rows?dataset=Lichess%2Fchess-puzzles&config=default&split=train&offset=${randomOffset}&length=100`;
    } else {
      const queryTerm = angle === 'mate' ? 'mateIn2' : angle;
      const prevOffset = themeSearchCursor.get(angle) ?? 0;
      url = `https://datasets-server.huggingface.co/search?dataset=Lichess%2Fchess-puzzles&config=default&split=train&query=${encodeURIComponent(queryTerm)}&offset=${prevOffset}&length=100`;
    }

    const upstream = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!upstream.ok) return null;
    const data = (await upstream.json()) as {
      num_rows_total?: number;
      rows?: Array<{ row?: Record<string, unknown> }>;
    };
    const rows = Array.isArray(data.rows) ? data.rows : [];
    if (angle !== 'mix') {
      const prev = themeSearchCursor.get(angle) ?? 0;
      const total = typeof data.num_rows_total === 'number' && data.num_rows_total > 0
        ? data.num_rows_total
        : 1000;
      const next = prev + 100 >= total ? 0 : prev + 100;
      themeSearchCursor.set(angle, next);
    }

    const candidates: Array<{ inBand: boolean; item: Record<string, unknown> }> = [];
    for (const entry of rows) {
      const row = entry.row;
      if (!row) continue;
      const id = String(row.PuzzleId || '');
      const fen = String(row.FEN || '');
      const movesStr = String(row.Moves || '').trim();
      const rating = Number(row.Rating || 1500);
      const plays = Number(row.NbPlays || 0);
      const themes = Array.isArray(row.Themes) ? row.Themes.map(String) : [];
      const gameIdRaw = String(row.GameId || '');
      const gameId = gameIdRaw.split('#')[0].split('/')[0];
      const moves = movesStr.split(/\s+/).filter(Boolean);
      if (!id || !fen || moves.length < 2) continue;
      if (!hfRowMatchesAngle(themes, angle)) continue;

      candidates.push({
        inBand: rating >= band.min && rating <= band.max,
        item: {
          game: {
            id: gameId,
            pgn: '',
            perf: { name: 'Lichess' },
            players: [
              { color: 'white', name: 'White', rating: 0 },
              { color: 'black', name: 'Black', rating: 0 },
            ],
          },
          puzzle: {
            id,
            rating,
            plays,
            themes,
            solution: moves.slice(1),
            initialPly: 0,
            initialFen: fen,
            triggerUci: moves[0],
          },
        },
      });
    }

    const inBandItems = candidates.filter((c) => c.inBand).map((c) => c.item);
    const outBandItems = candidates.filter((c) => !c.inBand).map((c) => c.item);
    const merged = [...inBandItems, ...outBandItems].slice(0, nb);
    return merged;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function proxyLichess(url: string, res: express.Response) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const upstream = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'OlympusTacticsTrainer/1.0',
      },
    });
    const text = await upstream.text();
    res.status(upstream.status);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.send(text);
  } catch (err) {
    res.status(502).json({ error: 'Lichess upstream unavailable', detail: err instanceof Error ? err.message : 'fetch failed' });
  } finally {
    clearTimeout(timer);
  }
}

async function createApp() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/puzzle/batch', async (req, res) => {
    const rawAngle = String(req.query.angle || 'mix');
    const angle = rawAngle === 'removingDefender' ? 'capturingDefender' : rawAngle;
    if (!ALLOWED_ANGLES.has(angle)) {
      res.status(400).json({ error: 'Unsupported puzzle theme angle' });
      return;
    }
    const rawDiff = String(req.query.difficulty || 'normal');
    const difficulty = ALLOWED_DIFFICULTIES.has(rawDiff) ? rawDiff : 'normal';
    const nb = Math.max(1, Math.min(50, Number(req.query.nb) || 30));

    // Try Lichess directly unless currently in 429 cooldown
    if (Date.now() >= lichessCooldownUntil) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const url = `https://lichess.org/api/puzzle/batch/${encodeURIComponent(angle)}?nb=${nb}&difficulty=${encodeURIComponent(difficulty)}`;
        const upstream = await fetch(url, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'User-Agent': 'OlympusTacticsTrainer/1.0',
          },
        });
        if (upstream.ok) {
          const text = await upstream.text();
          res.status(200);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.send(text);
          return;
        }
        if (upstream.status === 429) {
          lichessCooldownUntil = Date.now() + 90_000;
        }
      } catch {
        // Fall through to HuggingFace 4.5M dataset fallback
      } finally {
        clearTimeout(timer);
      }
    }

    const hfPuzzles = await fetchFromHfFallback(angle, difficulty, nb);
    if (hfPuzzles && hfPuzzles.length > 0) {
      res.status(200).json({ puzzles: hfPuzzles, source: 'huggingface' });
      return;
    }

    res.status(200).json({ puzzles: [], rateLimited: true });
  });

  app.get('/api/puzzle/daily', async (_req, res) => {
    await proxyLichess('https://lichess.org/api/puzzle/daily', res);
  });

  app.get('/api/puzzle/:id', async (req, res) => {
    const id = String(req.params.id || '').replace(/[^a-zA-Z0-9]/g, '');
    if (!id || id.length > 16) {
      res.status(400).json({ error: 'Invalid puzzle id' });
      return;
    }

    const cached = puzzleByIdCache.get(id);
    if (cached) {
      res.status(200);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.send(cached);
      return;
    }

    if (Date.now() < lichessByIdCooldownUntil) {
      res.status(429).json({ error: 'Lichess puzzle lookup cooling down' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    try {
      const upstream = await fetch(`https://lichess.org/api/puzzle/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'OlympusTacticsTrainer/1.0',
        },
      });
      const text = await upstream.text();
      if (upstream.status === 429) {
        lichessByIdCooldownUntil = Date.now() + 60_000;
      }
      if (upstream.ok) {
        if (puzzleByIdCache.size >= 500) {
          const oldestKey = puzzleByIdCache.keys().next().value;
          if (oldestKey) puzzleByIdCache.delete(oldestKey);
        }
        puzzleByIdCache.set(id, text);
      }
      res.status(upstream.status);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.send(text);
    } catch (err) {
      res.status(502).json({
        error: 'Lichess upstream unavailable',
        detail: err instanceof Error ? err.message : 'fetch failed',
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // Downloadable single-file offline HTML exports
  app.get('/api/export/standalone', (_req, res) => {
    const standalonePath = path.resolve(__dirname, 'dist-standalone', 'index.html');
    if (fs.existsSync(standalonePath)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="olympus-tactics-trainer.html"');
      res.sendFile(standalonePath);
      return;
    }
    res.status(404).json({ error: 'Standalone build not generated yet. Run npm run build:standalone.' });
  });

  app.get('/api/export/puzzle-rush', (_req, res) => {
    const rushPath = path.resolve(__dirname, 'dist-standalone', 'puzzle-rush.html');
    if (fs.existsSync(rushPath)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="olympus-puzzle-rush.html"');
      res.sendFile(rushPath);
      return;
    }
    res.status(404).json({ error: 'Standalone Puzzle Rush build not generated yet. Run npm run build:rush.' });
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(__dirname, 'dist', 'index.html'));
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.get('/puzzle-rush.html', (_req, res) => {
      const rushPath = path.resolve(__dirname, 'dist-standalone', 'puzzle-rush.html');
      if (fs.existsSync(rushPath)) {
        res.sendFile(rushPath);
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Olympus Tactics Trainer listening on http://localhost:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
