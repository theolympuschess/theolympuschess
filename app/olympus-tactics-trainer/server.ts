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
    const url = `https://lichess.org/api/puzzle/batch/${encodeURIComponent(angle)}?nb=${nb}&difficulty=${encodeURIComponent(difficulty)}`;
    await proxyLichess(url, res);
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
    await proxyLichess(`https://lichess.org/api/puzzle/${encodeURIComponent(id)}`, res);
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
