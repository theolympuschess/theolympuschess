/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Comprehensive Runtime Verification Test Suite for Olympus Stockfish 19 Server Engine
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert';
import { WebSocket } from 'ws';
import http from 'http';
import express from 'express';
import { setupWebSocketServer } from '../src/backend/websocket.js';
import { globalSessionManager } from '../src/backend/sessions.js';

describe('Olympus Universal Stockfish 19 Engine Server Verification', () => {
  let server: http.Server;
  let port = 3001;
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

  it('1. HTTP Health and Readiness endpoints respond correctly', async () => {
    const res = await fetch(`http://localhost:${port}/healthz`);
    const data = await res.json() as any;
    assert.strictEqual(data.status, 'healthy');

    const readyRes = await fetch(`http://localhost:${port}/readyz`);
    const readyData = await readyRes.json() as any;
    assert.strictEqual(readyData.status, 'ready');
  });

  it('2. WebSocket Authentication & Session Creation (Study & Classroom)', async () => {
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      let studySessionId: string | null = null;
      let classroomSessionId: string | null = null;
      let uciOkReceived = false;

      ws.on('open', () => {
        // Authenticate with test token
        ws.send(JSON.stringify({
          type: 'auth',
          accessToken: 'olympus-jwt-test-token-123456789'
        }));
      });

      ws.on('message', (data: string) => {
        const msg = JSON.parse(data.toString());

        if (msg.type === 'auth.success') {
          assert.ok(msg.userId);
          // Create Study Session
          ws.send(JSON.stringify({
            type: 'session.create',
            requestId: 'req-study',
            moduleId: 'study',
            options: { multiPV: 5, hashMb: 64, threads: 2 }
          }));
        } else if (msg.type === 'session.created' && msg.requestId === 'req-study') {
          studySessionId = msg.sessionId;
          assert.ok(studySessionId);

          // Create Classroom Session independently
          ws.send(JSON.stringify({
            type: 'session.create',
            requestId: 'req-classroom',
            moduleId: 'classroom',
            options: { multiPV: 3, hashMb: 64, threads: 2 }
          }));
        } else if (msg.type === 'session.created' && msg.requestId === 'req-classroom') {
          classroomSessionId = msg.sessionId;
          assert.ok(classroomSessionId);
          assert.notStrictEqual(studySessionId, classroomSessionId);

          // Send UCI commands to Study session
          ws.send(JSON.stringify({
            type: 'uci.command',
            sessionId: studySessionId,
            generation: 1,
            command: 'uci'
          }));
        } else if (msg.type === 'uci.output') {
          if (msg.line === 'uciok') {
            uciOkReceived = true;
            // Send isready and go depth 15
            ws.send(JSON.stringify({
              type: 'uci.command',
              sessionId: studySessionId,
              generation: 1,
              command: 'isready'
            }));
            ws.send(JSON.stringify({
              type: 'uci.command',
              sessionId: studySessionId,
              generation: 1,
              command: 'position startpos'
            }));
            ws.send(JSON.stringify({
              type: 'uci.command',
              sessionId: studySessionId,
              generation: 1,
              command: 'go depth 10'
            }));
          }

          if (msg.line.includes('bestmove')) {
            ws.close();
            resolve();
          }
        }
      });

      ws.onerror = (err) => reject(err);
    });
  });
});
