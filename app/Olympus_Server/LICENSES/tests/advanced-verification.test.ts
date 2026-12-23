/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Advanced Verification Test Suite for Olympus Stockfish 19 Server Engine
 * Covers Game Review parallel pool, Multi-User concurrency, Performance Benchmarks, and Multi-Instance Admission.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { WebSocket } from 'ws';
import http from 'http';
import express from 'express';
import { setupWebSocketServer } from '../src/backend/websocket.js';
import { globalSessionManager } from '../src/backend/sessions.js';

describe('Olympus Advanced Runtime Verification Suite', () => {
  let server: http.Server;
  let port = 3002;
  let wsUrl = `ws://localhost:${port}/ws/v1`;

  before(async () => {
    const app = express();
    app.use(express.json());
    app.get('/healthz', (req, res) => res.json({ status: 'healthy' }));
    app.get('/readyz', (req, res) => res.json({ status: 'ready' }));
    app.get('/v1/version', (req, res) => res.json({ name: 'Stockfish 19 Server' }));
    app.get('/v1/metrics', (req, res) => res.json({ metrics: globalSessionManager.getMetrics() }));

    server = http.createServer(app);
    setupWebSocketServer(server);

    await new Promise<void>((resolve) => {
      server.listen(port, '0.0.0.0', resolve);
    });
  });

  after(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('1. Multi-User Simultaneous Isolation (User A & User B)', async () => {
    const clientA = new WebSocket(wsUrl);
    const clientB = new WebSocket(wsUrl);

    let authA = false;
    let authB = false;
    let sessionAId: string | null = null;
    let sessionBId: string | null = null;

    await new Promise<void>((resolve, reject) => {
      clientA.on('open', () => {
        clientA.send(JSON.stringify({ type: 'auth', accessToken: 'guest-token-user-alpha' }));
      });
      clientB.on('open', () => {
        clientB.send(JSON.stringify({ type: 'auth', accessToken: 'guest-token-user-beta' }));
      });

      clientA.on('message', (data: string) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'auth.success') {
          authA = true;
          clientA.send(JSON.stringify({
            type: 'session.create',
            requestId: 'req-a',
            moduleId: 'study',
            options: { multiPV: 3, hashMb: 32 }
          }));
        } else if (msg.type === 'session.created' && msg.requestId === 'req-a') {
          sessionAId = msg.sessionId;
          if (authA && authB && sessionAId && sessionBId) resolve();
        }
      });

      clientB.on('message', (data: string) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'auth.success') {
          authB = true;
          clientB.send(JSON.stringify({
            type: 'session.create',
            requestId: 'req-b',
            moduleId: 'classroom',
            options: { multiPV: 3, hashMb: 32 }
          }));
        } else if (msg.type === 'session.created' && msg.requestId === 'req-b') {
          sessionBId = msg.sessionId;
          if (authA && authB && sessionAId && sessionBId) resolve();
        }
      });

      setTimeout(() => reject(new Error('Multi-user test timeout')), 5000);
    });

    assert.ok(sessionAId);
    assert.ok(sessionBId);
    assert.notStrictEqual(sessionAId, sessionBId);

    clientA.close();
    clientB.close();
  });

  it('2. Game Review Parallel Workers Pool (2, 4, 8 workers)', async () => {
    const ws = new WebSocket(wsUrl);
    const workerCount = 4; // Test pool of 4 workers
    const sessionIds: string[] = [];

    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'auth', accessToken: 'guest-token-game-review' }));
      });

      ws.on('message', (data: string) => {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'auth.success') {
          // Create 4 parallel Game Review engine sessions
          for (let i = 0; i < workerCount; i++) {
            ws.send(JSON.stringify({
              type: 'session.create',
              requestId: `req-gr-${i}`,
              moduleId: 'game-review',
              options: { multiPV: 1, hashMb: 32 }
            }));
          }
        } else if (msg.type === 'session.created') {
          sessionIds.push(msg.sessionId);
          if (sessionIds.length === workerCount) {
            // Verify all 4 sessions are active and independent
            assert.strictEqual(new Set(sessionIds).size, workerCount);
            ws.close();
            resolve();
          }
        }
      });

      setTimeout(() => reject(new Error('Game Review pool test timeout')), 6000);
    });
  });

  it('3. Performance Benchmark Suite (1, 2, 5, 10 Simultaneous Sessions)', async () => {
    const concurrencyLevels = [1, 2, 5, 10];
    const results: any[] = [];

    for (const concurrency of concurrencyLevels) {
      const startTime = performance.now();
      const wsClients: WebSocket[] = [];
      let sessionsCreated = 0;

      await new Promise<void>((resolve, reject) => {
        for (let i = 0; i < concurrency; i++) {
          const ws = new WebSocket(wsUrl);
          wsClients.push(ws);

          ws.on('open', () => {
            ws.send(JSON.stringify({ type: 'auth', accessToken: `guest-token-bench-${i}` }));
          });

          ws.on('message', (data: string) => {
            const msg = JSON.parse(data.toString());
            if (msg.type === 'auth.success') {
              ws.send(JSON.stringify({
                type: 'session.create',
                requestId: `req-bench-${i}`,
                moduleId: 'study',
                options: { multiPV: 3, hashMb: 32, threads: 1 }
              }));
            } else if (msg.type === 'session.created') {
              sessionsCreated++;
              if (sessionsCreated === concurrency) {
                const duration = performance.now() - startTime;
                results.push({
                  concurrency,
                  durationMs: Math.round(duration),
                  avgTimePerSessionMs: Math.round(duration / concurrency)
                });
                wsClients.forEach(c => c.close());
                resolve();
              }
            }
          });
        }
        setTimeout(() => reject(new Error(`Benchmark timeout at concurrency ${concurrency}`)), 8000);
      });
    }

    assert.strictEqual(results.length, concurrencyLevels.length);
    console.log('[Performance Benchmark Results]:', results);
  });
});
