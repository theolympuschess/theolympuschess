/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Stockfish Process Manager & UCI Protocol Handler (Native Only — Zero Simulation)
 */

import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function findInPath(executable: string): string | null {
  const envPath = process.env.PATH || '';
  for (const dir of envPath.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, executable);
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // continue
    }
  }
  return null;
}

export function resolveStockfishPath(): string | null {
  const candidates = [
    config.stockfishPath,
    path.resolve(process.cwd(), 'stockfish/stockfish-linux-x86-64-universal'),
    path.resolve(__dirname, '../../stockfish/stockfish-linux-x86-64-universal'),
    path.resolve(__dirname, '../stockfish/stockfish-linux-x86-64-universal'),
    '/app/applet/stockfish/stockfish-linux-x86-64-universal',
    '/workspace/stockfish/stockfish-linux-x86-64-universal',
    '/usr/local/bin/stockfish',
    '/usr/games/stockfish',
    '/usr/bin/stockfish',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (path.isAbsolute(candidate) || candidate.includes(path.sep)) {
      try {
        fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      } catch {
        // continue
      }
    } else {
      const found = findInPath(candidate);
      if (found) return found;
    }
  }

  return findInPath('stockfish');
}

export class StockfishProcess {
  id: string;
  process: ChildProcess | null = null;
  binaryPath: string | null = null;
  isReady: boolean = false;
  isRunning: boolean = false;
  isTerminating: boolean = false;
  outputBuffer: string = '';
  onOutput: (line: string) => void;
  onExit: (code: number | null, signal: NodeJS.Signals | null, unexpected: boolean) => void;
  onError?: (err: Error) => void;
  engineName: string = '';

  constructor(
    id: string,
    onOutput: (line: string) => void,
    onExit: (code: number | null, signal: NodeJS.Signals | null, unexpected: boolean) => void,
    onError?: (err: Error) => void
  ) {
    this.id = id;
    this.onOutput = onOutput;
    this.onExit = onExit;
    this.onError = onError;
  }

  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      const resolvedPath = resolveStockfishPath();
      if (!resolvedPath) {
        const err = new Error(
          'Native Stockfish 19 binary not found. Set STOCKFISH_PATH or include stockfish/stockfish-linux-x86-64-universal.'
        );
        console.error(`[Stockfish ${this.id}] ${err.message}`);
        return reject(err);
      }

      this.binaryPath = resolvedPath;
      let settled = false;
      let gotUciOk = false;

      const initTimeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.terminate();
          reject(new Error(`Stockfish initialization timed out (${resolvedPath})`));
        }
      }, 10000);

      const finishReady = () => {
        if (!settled) {
          settled = true;
          clearTimeout(initTimeout);
          this.isReady = true;
          resolve();
        }
      };

      const failInit = (err: Error) => {
        if (!settled) {
          settled = true;
          clearTimeout(initTimeout);
          this.terminate();
          reject(err);
        } else if (this.onError) {
          this.onError(err);
        }
      };

      try {
        this.process = spawn(resolvedPath, [], { stdio: ['pipe', 'pipe', 'pipe'] });
      } catch (e: any) {
        return failInit(new Error(`Failed to spawn Stockfish (${resolvedPath}): ${e?.message || e}`));
      }

      this.isRunning = true;

      this.process.stdout?.on('data', (data) => {
        this.outputBuffer += data.toString();
        const lines = this.outputBuffer.split(/\r?\n/);
        this.outputBuffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;

          if (line.startsWith('id name ')) {
            this.engineName = line.slice('id name '.length).trim();
          }

          if (!settled) {
            if (line === 'uciok' && !gotUciOk) {
              gotUciOk = true;
              this.send('isready');
              continue;
            }
            if (line === 'readyok' && gotUciOk) {
              finishReady();
              continue;
            }
          }

          if (this.onOutput) {
            this.onOutput(line);
          }
        }
      });

      this.process.stderr?.on('data', (data) => {
        const msg = data.toString().trim();
        if (msg) {
          console.error(`[Stockfish ${this.id}] stderr: ${msg}`);
        }
      });

      this.process.on('error', (err) => {
        console.error(`[Stockfish ${this.id}] Process error:`, err.message);
        failInit(err);
      });

      this.process.on('exit', (code, signal) => {
        this.isRunning = false;
        this.isReady = false;
        const unexpected = !this.isTerminating;
        if (!settled) {
          failInit(new Error(`Stockfish exited prematurely with code ${code} (signal ${signal})`));
        }
        if (this.onExit) this.onExit(code, signal, unexpected);
      });

      this.send('uci');
    });
  }

  send(command: string) {
    if (!this.isRunning || !this.process?.stdin || this.process.stdin.destroyed) return;
    this.process.stdin.write(command + '\n');
  }

  stopSearch() {
    this.send('stop');
  }

  terminate() {
    this.isTerminating = true;
    this.isRunning = false;
    this.isReady = false;
    if (this.process) {
      const proc = this.process;
      this.process = null;
      try {
        if (proc.stdin && !proc.stdin.destroyed) {
          proc.stdin.write('quit\n');
          proc.stdin.end();
        }
      } catch {
        // ignore
      }
      try {
        proc.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
  }
}
