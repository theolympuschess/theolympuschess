/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * WebSocket Server Manager for Olympus Universal Engine Server
 */

import { WebSocketServer, WebSocket } from 'ws';
import { verifyAccessToken } from './auth.js';
import { config } from './config.js';
import { globalSessionManager } from './sessions.js';

interface ExtendedWebSocket extends WebSocket {
  isAlive?: boolean;
  missedPings?: number;
}

export function setupWebSocketServer(server: any) {
  const wss = new WebSocketServer({
    server,
    path: '/ws/v1',
    verifyClient: ({ origin }: { origin: string }) => {
      if (config.allowedOrigins.length === 0) return true;
      if (!origin) return true;
      return config.allowedOrigins.includes(origin);
    }
  });

  wss.on('connection', (ws: ExtendedWebSocket) => {
    ws.isAlive = true;
    ws.missedPings = 0;
    let authenticatedUser: { userId: string; email?: string; role?: string } | null = null;
    const clientSessions: Set<string> = new Set();

    ws.on('pong', () => {
      ws.isAlive = true;
      ws.missedPings = 0;
    });

    ws.on('error', (err) => {
      console.warn('[WebSocket] Socket error:', err?.message || err);
    });

    const send = (data: any) => {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(JSON.stringify(data));
        } catch (err: any) {
          console.warn('[WebSocket] Failed to send frame:', err?.message || err);
        }
      }
    };

    ws.on('message', async (messageData: string) => {
      ws.isAlive = true;
      ws.missedPings = 0;
      try {
        const msg = JSON.parse(messageData.toString());

        switch (msg.type) {
          case 'auth': {
            try {
              authenticatedUser = await verifyAccessToken(msg.accessToken);
              send({
                type: 'auth.success',
                userId: authenticatedUser.userId,
                role: authenticatedUser.role
              });
            } catch (err: any) {
              send({
                type: 'auth.error',
                message: err.message || 'Authentication failed'
              });
              ws.close(4001, 'Authentication failed');
            }
            break;
          }

          case 'ping':
          case 'connection.ping': {
            send({ type: 'connection.pong', timestamp: Date.now() });
            break;
          }

          case 'session.create': {
            if (!authenticatedUser) {
              send({ type: 'session.error', requestId: msg.requestId, message: 'Unauthenticated' });
              return;
            }

            try {
              const session = await globalSessionManager.createSession(
                authenticatedUser.userId,
                msg.moduleId || 'study',
                msg.mode || 'interactive',
                msg.options || {},
                (outputMsg) => {
                  if (outputMsg.type === 'session.error') {
                    clientSessions.delete(outputMsg.sessionId);
                  }
                  send(outputMsg);
                }
              );

              clientSessions.add(session.sessionId);

              send({
                type: 'session.created',
                requestId: msg.requestId,
                sessionId: session.sessionId,
                moduleId: session.moduleId,
                engineVersion: session.process.engineName || 'Stockfish 19 NNUE',
                effectiveOptions: session.options
              });
            } catch (e: any) {
              send({
                type: 'session.error',
                requestId: msg.requestId,
                message: e.message || 'Failed to create engine session'
              });
            }
            break;
          }

          case 'session.configure': {
            if (!authenticatedUser) return;
            const session = globalSessionManager.getSession(msg.sessionId);
            if (!session || session.userId !== authenticatedUser.userId) {
              send({ type: 'session.error', sessionId: msg.sessionId, message: 'Invalid session or unauthorized' });
              return;
            }
            const effectiveOptions = globalSessionManager.configureSession(msg.sessionId, msg.options || {});
            send({
              type: 'session.configured',
              requestId: msg.requestId,
              sessionId: session.sessionId,
              effectiveOptions
            });
            break;
          }

          case 'session.status': {
            if (!authenticatedUser) return;
            const session = globalSessionManager.getSession(msg.sessionId);
            if (!session || session.userId !== authenticatedUser.userId) {
              send({
                type: 'session.status',
                requestId: msg.requestId,
                sessionId: msg.sessionId,
                exists: false
              });
              return;
            }
            send({
              type: 'session.status',
              requestId: msg.requestId,
              sessionId: session.sessionId,
              exists: true,
              moduleId: session.moduleId,
              generation: session.generation,
              isRunning: session.process.isRunning,
              effectiveOptions: session.options
            });
            break;
          }

          case 'session.resume': {
            if (!authenticatedUser) {
              send({ type: 'session.error', requestId: msg.requestId, message: 'Unauthenticated' });
              return;
            }
            const existing = msg.sessionId ? globalSessionManager.getSession(msg.sessionId) : undefined;
            if (existing && existing.userId === authenticatedUser.userId && existing.process.isRunning) {
              clientSessions.add(existing.sessionId);
              send({
                type: 'session.created',
                requestId: msg.requestId,
                sessionId: existing.sessionId,
                moduleId: existing.moduleId,
                engineVersion: existing.process.engineName || 'Stockfish 19 NNUE',
                effectiveOptions: existing.options,
                resumed: true
              });
            } else {
              send({
                type: 'session.error',
                requestId: msg.requestId,
                sessionId: msg.sessionId,
                message: 'Session no longer exists; please create a new session'
              });
            }
            break;
          }

          case 'uci.command': {
            if (!authenticatedUser) return;
            const session = globalSessionManager.getSession(msg.sessionId);
            if (!session || session.userId !== authenticatedUser.userId) {
              send({
                type: 'session.error',
                sessionId: msg.sessionId,
                message: 'Session closed or unavailable'
              });
              return;
            }

            if (msg.generation !== undefined) {
              session.generation = msg.generation;
            }

            globalSessionManager.sendUciCommand(msg.sessionId, msg.command);
            break;
          }

          case 'session.stop': {
            if (!authenticatedUser) return;
            const session = globalSessionManager.getSession(msg.sessionId);
            if (session && session.userId === authenticatedUser.userId) {
              session.process.stopSearch();
            }
            break;
          }

          case 'session.close': {
            if (!authenticatedUser) return;
            const session = globalSessionManager.getSession(msg.sessionId);
            if (session && session.userId === authenticatedUser.userId) {
              globalSessionManager.closeSession(msg.sessionId);
              clientSessions.delete(msg.sessionId);
              send({ type: 'session.closed', sessionId: msg.sessionId });
            }
            break;
          }

          default:
            console.warn('[WebSocket] Ignoring unknown message type:', msg.type);
            break;
        }
      } catch (e: any) {
        console.error('[WebSocket] Error handling message:', e?.message || e);
        send({ type: 'error', message: 'Malformed message or internal error' });
      }
    });

    ws.on('close', () => {
      for (const sessionId of clientSessions) {
        globalSessionManager.closeSession(sessionId);
      }
      clientSessions.clear();
    });
  });

  // Resilient heartbeat: allow up to 3 missed pongs (~90-120s) before terminating
  // so brief browser throttling or proxy latency during deep searches never kills live analysis
  const interval = setInterval(() => {
    wss.clients.forEach((ws: ExtendedWebSocket) => {
      if (ws.isAlive === false) {
        ws.missedPings = (ws.missedPings || 0) + 1;
        if (ws.missedPings >= 3) {
          return ws.terminate();
        }
      } else {
        ws.missedPings = 0;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {
        // ignore closed socket race
      }
    });
  }, 30000);
  interval.unref?.();

  const cleanup = () => {
    clearInterval(interval);
    wss.clients.forEach((client) => {
      try {
        client.terminate();
      } catch {
        // ignore
      }
    });
    wss.close();
  };

  wss.on('close', () => clearInterval(interval));
  server.on('close', cleanup);

  return wss;
}
