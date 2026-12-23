/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Engine Session Manager for Olympus Universal Engine Server
 */

import { StockfishProcess } from './engine.js';
import { config } from './config.js';

export interface EngineOptions {
  multiPV: number;
  hashMb: number;
  threads: number;
}

export interface EngineSession {
  sessionId: string;
  userId: string;
  moduleId: string;
  mode: string;
  options: EngineOptions;
  generation: number;
  process: StockfishProcess;
  createdAt: number;
  lastActiveAt: number;
  sequenceCounter: number;
}

export class SessionManager {
  sessions: Map<string, EngineSession> = new Map();
  userSessionCounts: Map<string, number> = new Map();

  getAllocatedHashMb(excludeSessionId?: string): number {
    let total = 0;
    for (const [id, session] of this.sessions.entries()) {
      if (id === excludeSessionId) continue;
      total += session.options.hashMb || 0;
    }
    return total;
  }

  clampOptions(
    requested: any,
    isBatch: boolean,
    current?: EngineOptions,
    excludeSessionId?: string
  ): { effective: EngineOptions; adjusted: boolean } {
    const reqMultiPV = requested?.multiPV !== undefined ? Number(requested.multiPV) : current?.multiPV ?? 5;
    const reqHashMb = requested?.hashMb !== undefined ? Number(requested.hashMb) : current?.hashMb ?? config.defaultHashMb;
    const fallbackThreads = isBatch ? config.defaultBatchThreads : config.defaultThreads;
    const reqThreads =
      requested?.threads !== undefined ? Number(requested.threads) : current?.threads ?? fallbackThreads;

    const multiPV = Math.min(Math.max(Number.isFinite(reqMultiPV) ? Math.round(reqMultiPV) : 5, 1), config.maxMultiPV);

    // Ensure aggregate Hash stays inside container memory budget (prevents SIGKILL OOM)
    const allocatedOther = this.getAllocatedHashMb(excludeSessionId);
    const remainingBudget = Math.max(16, config.safeTotalHashBudgetMb - allocatedOther);
    const maxHashForThis = Math.min(config.maxHashPerSessionMb, remainingBudget);
    const hashMb = Math.min(
      Math.max(Number.isFinite(reqHashMb) ? Math.round(reqHashMb) : config.defaultHashMb, 16),
      maxHashForThis
    );

    const threads = Math.min(
      Math.max(Number.isFinite(reqThreads) && reqThreads > 0 ? Math.round(reqThreads) : fallbackThreads, 1),
      config.maxThreadsPerSession
    );

    const adjusted =
      (requested?.multiPV !== undefined && multiPV !== Math.round(reqMultiPV)) ||
      (requested?.hashMb !== undefined && hashMb !== Math.round(reqHashMb)) ||
      (requested?.threads !== undefined && threads !== Math.round(reqThreads));

    return {
      effective: { multiPV, hashMb, threads },
      adjusted
    };
  }

  async createSession(
    userId: string,
    moduleId: string,
    mode: string,
    options: any,
    sendToClient: (msg: any) => void
  ): Promise<EngineSession> {
    const sessionId = 'ses-' + Math.random().toString(36).substring(2, 11);

    const currentCount = this.userSessionCounts.get(userId) || 0;
    if (currentCount >= config.maxConcurrentSessionsPerUser) {
      throw new Error('Maximum concurrent engine sessions reached for user.');
    }

    const stockfish = new StockfishProcess(
      sessionId,
      (line) => {
        const session = this.sessions.get(sessionId);
        if (session) {
          session.sequenceCounter++;
          sendToClient({
            type: 'uci.output',
            sessionId,
            generation: session.generation,
            sequence: session.sequenceCounter,
            line
          });
        }
      },
      (code, signal, unexpected) => {
        console.log(
          `[SessionManager] Stockfish process exited for session ${sessionId} (code=${code}, signal=${signal}, unexpected=${unexpected})`
        );
        if (unexpected && this.sessions.has(sessionId)) {
          this.removeSessionRecord(sessionId);
          sendToClient({
            type: 'session.error',
            sessionId,
            code,
            signal,
            message:
              signal === 'SIGKILL'
                ? 'Stockfish engine ran out of memory (SIGKILL). Lower Hash or close unused sessions.'
                : `Stockfish engine exited unexpectedly (code=${code}, signal=${signal}).`
          });
        }
      }
    );

    await stockfish.start();

    const isBatch = mode === 'batch' || moduleId === 'game-review';
    const { effective } = this.clampOptions(options, isBatch);

    // Apply NumaPolicy & Threads before Hash so Stockfish allocates Hash in parallel across threads
    stockfish.send('setoption name NumaPolicy value auto');
    stockfish.send(`setoption name Threads value ${effective.threads}`);
    stockfish.send(`setoption name Hash value ${effective.hashMb}`);
    stockfish.send(`setoption name MultiPV value ${effective.multiPV}`);
    stockfish.send('setoption name UCI_LimitStrength value false');
    stockfish.send('setoption name Skill Level value 20');
    stockfish.send('setoption name Move Overhead value 0');
    stockfish.send('isready');

    const session: EngineSession = {
      sessionId,
      userId,
      moduleId,
      mode: mode || 'interactive',
      options: effective,
      generation: 0,
      process: stockfish,
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
      sequenceCounter: 0
    };

    this.sessions.set(sessionId, session);
    this.userSessionCounts.set(userId, currentCount + 1);

    return session;
  }

  configureSession(sessionId: string, options: any) {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    const isBatch = session.mode === 'batch' || session.moduleId === 'game-review';
    const { effective } = this.clampOptions(options, isBatch, session.options, sessionId);

    if (effective.threads !== session.options.threads) {
      session.process.send(`setoption name Threads value ${effective.threads}`);
    }
    if (effective.hashMb !== session.options.hashMb) {
      session.process.send(`setoption name Hash value ${effective.hashMb}`);
    }
    if (effective.multiPV !== session.options.multiPV) {
      session.process.send(`setoption name MultiPV value ${effective.multiPV}`);
    }

    session.options = effective;
    session.lastActiveAt = Date.now();
    session.process.send('isready');
    return session.options;
  }

  /**
   * Safely forward raw UCI commands while clamping MultiPV (1-10), Hash (RAM budget),
   * and Threads (host CPU ceiling) so direct setoption commands can never OOM or thrash.
   */
  sendUciCommand(sessionId: string, rawCommand: string) {
    const session = this.sessions.get(sessionId);
    if (!session || typeof rawCommand !== 'string') return;
    const cmd = rawCommand.trim();
    if (!cmd) return;

    session.lastActiveAt = Date.now();

    // Stockfish 19 removed UCI_AnalyseMode; skip gracefully to avoid harmless unknown-option warnings
    if (/^setoption\s+name\s+UCI_AnalyseMode\b/i.test(cmd)) {
      return;
    }

    const optMatch = cmd.match(/^setoption\s+name\s+(Threads|Hash|MultiPV)\s+value\s+(-?\d+)/i);
    if (optMatch) {
      const name = optMatch[1].toLowerCase();
      const val = parseInt(optMatch[2], 10);
      const isBatch = session.mode === 'batch' || session.moduleId === 'game-review';
      const prev = session.options;
      const patch = name === 'threads' ? { threads: val } : name === 'hash' ? { hashMb: val } : { multiPV: val };
      const { effective } = this.clampOptions(patch, isBatch, prev, sessionId);
      session.options = effective;

      if (name === 'threads' && effective.threads !== prev.threads) {
        session.process.send(`setoption name Threads value ${effective.threads}`);
      } else if (name === 'hash' && effective.hashMb !== prev.hashMb) {
        session.process.send(`setoption name Hash value ${effective.hashMb}`);
      } else if (name === 'multipv' && effective.multiPV !== prev.multiPV) {
        session.process.send(`setoption name MultiPV value ${effective.multiPV}`);
      }
      return;
    }

    session.process.send(cmd);
  }

  getSession(sessionId: string): EngineSession | undefined {
    return this.sessions.get(sessionId);
  }

  stopSessionSearch(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.lastActiveAt = Date.now();
      session.process.stopSearch();
    }
  }

  removeSessionRecord(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);
    const count = this.userSessionCounts.get(session.userId) || 1;
    if (count <= 1) {
      this.userSessionCounts.delete(session.userId);
    } else {
      this.userSessionCounts.set(session.userId, count - 1);
    }
  }

  closeSession(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.process.terminate();
      this.removeSessionRecord(sessionId);
    }
  }

  closeAllForUser(userId: string) {
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.userId === userId) {
        this.closeSession(sessionId);
      }
    }
  }

  getMetrics() {
    const modulesCount: Record<string, number> = {};
    let totalThreads = 0;
    let totalHashMb = 0;
    for (const session of this.sessions.values()) {
      modulesCount[session.moduleId] = (modulesCount[session.moduleId] || 0) + 1;
      totalThreads += session.options.threads || 0;
      totalHashMb += session.options.hashMb || 0;
    }
    return {
      totalSessions: this.sessions.size,
      activeUsers: this.userSessionCounts.size,
      modules: modulesCount,
      allocatedThreads: totalThreads,
      allocatedHashMb: totalHashMb,
      hashBudgetMb: config.safeTotalHashBudgetMb,
      maxMultiPV: config.maxMultiPV,
      maxHashPerSessionMb: config.maxHashPerSessionMb,
      maxThreadsPerSession: config.maxThreadsPerSession
    };
  }
}

export const globalSessionManager = new SessionManager();
