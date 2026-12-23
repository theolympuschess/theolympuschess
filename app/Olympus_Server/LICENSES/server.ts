/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Olympus Universal Stockfish 19 Server Engine
 * Main Backend HTTP & WebSocket Server Entry Point
 */

import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import cors from 'cors';
import { fileURLToPath } from 'url';
import { config } from './src/backend/config.js';
import { resolveStockfishPath } from './src/backend/engine.js';
import { setupWebSocketServer } from './src/backend/websocket.js';
import { globalSessionManager } from './src/backend/sessions.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveDistPath(): string {
  // When running bundled dist/server.js, index.html is a sibling inside dist/
  if (fs.existsSync(path.resolve(__dirname, 'index.html'))) {
    return __dirname;
  }
  return path.resolve(process.cwd(), 'dist');
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);

  // Reflect allowed origin properly (browsers reject Access-Control-Allow-Origin: * with credentials: true)
  app.use(
    cors({
      origin: (origin, callback) => {
        if (config.allowedOrigins.length === 0 || !origin) {
          return callback(null, true);
        }
        if (config.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true
    })
  );
  app.use(express.json());

  // 1. Health and Readiness Endpoints
  // Note: Google Front End on Cloud Run reserves /healthz, so also expose /health and /v1/health.
  const healthHandler = (req: express.Request, res: express.Response) => {
    res.status(200).json({
      status: 'healthy',
      service: 'Olympus Universal Stockfish 19 Server',
      timestamp: Date.now(),
      uptime: process.uptime()
    });
  };
  app.get('/healthz', healthHandler);
  app.get('/health', healthHandler);
  app.get('/v1/health', healthHandler);

  app.get('/readyz', (req, res) => {
    const stockfishPath = resolveStockfishPath();
    if (!stockfishPath) {
      return res.status(503).json({
        status: 'not_ready',
        reason: 'Native Stockfish binary not found',
        timestamp: Date.now()
      });
    }
    res.status(200).json({
      status: 'ready',
      engine: 'Stockfish 19 NNUE',
      engineMode: 'native',
      stockfishPath: path.basename(stockfishPath),
      timestamp: Date.now()
    });
  });

  // 2. Version Information Endpoint
  app.get('/v1/version', (req, res) => {
    const stockfishPath = resolveStockfishPath();
    res.status(200).json({
      name: 'Olympus Universal Stockfish 19 Server Engine',
      version: '1.9.0',
      engine: 'Stockfish 19 NNUE',
      engineAvailable: Boolean(stockfishPath),
      engineMode: stockfishPath ? 'native' : 'missing',
      cpuCount: config.detectedCpus,
      totalMemMb: config.totalMemMb,
      defaultInteractiveThreads: config.defaultThreads,
      defaultBatchThreads: config.defaultBatchThreads,
      maxThreadsPerSession: config.maxThreadsPerSession,
      maxMultiPV: config.maxMultiPV,
      maxHashPerSessionMb: config.maxHashPerSessionMb,
      hashBudgetMb: config.safeTotalHashBudgetMb,
      protocol: 'UCI over WebSocket /ws/v1',
      supportedModules: ['study', 'classroom', 'game-review']
    });
  });

  app.get('/api/version', (req, res) => {
    res.redirect('/v1/version');
  });

  // 3. Metrics Endpoint
  app.get('/v1/metrics', (req, res) => {
    res.status(200).json({
      metrics: globalSessionManager.getMetrics(),
      cpu: {
        detectedCpus: config.detectedCpus,
        totalMemMb: config.totalMemMb,
        defaultInteractiveThreads: config.defaultThreads,
        maxThreadsPerSession: config.maxThreadsPerSession,
        maxHashPerSessionMb: config.maxHashPerSessionMb,
        hashBudgetMb: config.safeTotalHashBudgetMb
      },
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      timestamp: Date.now()
    });
  });

  app.get('/api/metrics', (req, res) => {
    res.redirect('/v1/metrics');
  });

  // 4. Attach WebSocket Server to HTTP server at /ws/v1
  setupWebSocketServer(server);

  // 5. Vite middleware in dev only (dynamically imported so production never loads Vite)
  if (config.nodeEnv === 'development' && process.env.DISABLE_VITE_MIDDLEWARE !== 'true') {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false },
        appType: 'spa'
      });
      app.use(vite.middlewares);
    } catch (e) {
      console.warn('[Server] Vite middleware mode skipped:', e);
    }
  } else {
    const distPath = resolveDistPath();
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
    }
    app.get('*', (req, res) => {
      if (
        req.path.startsWith('/ws') ||
        req.path.startsWith('/v1') ||
        req.path.startsWith('/api') ||
        req.path === '/healthz' ||
        req.path === '/readyz'
      ) {
        return res.status(404).json({ error: 'Not found' });
      }
      const indexPath = path.resolve(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        return res.sendFile(indexPath);
      }
      return res.status(200).send('Olympus Universal Stockfish 19 Server Engine is running.');
    });
  }

  // Graceful shutdown for Cloud Run SIGTERM
  const shutdown = () => {
    console.log('[Olympus Engine Server] Shutting down gracefully...');
    for (const sessionId of Array.from(globalSessionManager.sessions.keys())) {
      globalSessionManager.closeSession(sessionId);
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);

  // 6. Listen on process.env.PORT and 0.0.0.0 (Cloud Run, Render, Railway compatible)
  const port = config.port;
  server.listen(port, '0.0.0.0', () => {
    const sf = resolveStockfishPath();
    console.log(`[Olympus Engine Server] Running on http://0.0.0.0:${port}`);
    console.log(`[Olympus Engine Server] WebSocket endpoint active at ws://0.0.0.0:${port}/ws/v1`);
    console.log(`[Olympus Engine Server] Native Stockfish binary: ${sf || 'NOT FOUND'}`);
  });
}

startServer().catch((err) => {
  console.error('[Server Fatal Error]:', err);
  process.exit(1);
});
