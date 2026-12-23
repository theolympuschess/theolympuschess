/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Backend configuration for Olympus Stockfish 19 Server Engine
 */

import os from 'os';

const detectedCpus = Math.max(1, os.cpus()?.length || 1);
const totalMemMb = Math.max(256, Math.round(os.totalmem() / (1024 * 1024)));

// Reserve memory for OS, Node.js runtime, and Stockfish NNUE (~110MB per process).
// On 4GB containers this permits full 512MB–1024MB Hash; on 512MB/1GB containers it prevents OOM SIGKILL.
const safeTotalHashBudgetMb = process.env.MAX_TOTAL_HASH_MB
  ? Math.max(64, parseInt(process.env.MAX_TOTAL_HASH_MB, 10))
  : Math.max(128, Math.floor(totalMemMb * 0.6) - 180);

const maxHashPerSessionMb = process.env.MAX_HASH_PER_SESSION_MB
  ? Math.max(16, parseInt(process.env.MAX_HASH_PER_SESSION_MB, 10))
  : Math.min(1024, Math.max(128, Math.min(512, safeTotalHashBudgetMb)));

// Match thread ceiling to actual server CPUs so dragging a slider to 16 never causes 4x thrashing on 4 vCPU.
// Set MAX_THREADS_PER_SESSION explicitly (e.g., 16) when deploying on a 16-vCPU host.
const maxThreadsPerSession = process.env.MAX_THREADS_PER_SESSION
  ? Math.min(16, Math.max(1, parseInt(process.env.MAX_THREADS_PER_SESSION, 10)))
  : Math.min(16, detectedCpus);

export const config = {
  port: process.env.PORT ? parseInt(process.env.PORT, 10) : 3000,
  nodeEnv: process.env.NODE_ENV || 'development',
  supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
  supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
  stockfishPath: process.env.STOCKFISH_PATH || '',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  detectedCpus,
  totalMemMb,
  safeTotalHashBudgetMb,
  maxHashPerSessionMb,
  maxMultiPV: 10,
  maxConcurrentSessionsPerUser: process.env.MAX_SESSIONS_PER_USER
    ? Math.max(1, parseInt(process.env.MAX_SESSIONS_PER_USER, 10))
    : 10,
  defaultHashMb: Math.min(
    maxHashPerSessionMb,
    process.env.DEFAULT_HASH_MB ? Math.max(16, parseInt(process.env.DEFAULT_HASH_MB, 10)) : 128
  ),
  defaultThreads: process.env.DEFAULT_THREADS
    ? Math.min(maxThreadsPerSession, Math.max(1, parseInt(process.env.DEFAULT_THREADS, 10)))
    : Math.min(maxThreadsPerSession, detectedCpus),
  defaultBatchThreads: process.env.DEFAULT_BATCH_THREADS
    ? Math.max(1, parseInt(process.env.DEFAULT_BATCH_THREADS, 10))
    : 1,
  maxThreadsPerSession,
  maxThreadsTotal: process.env.MAX_THREADS_TOTAL
    ? Math.max(1, parseInt(process.env.MAX_THREADS_TOTAL, 10))
    : Math.max(16, detectedCpus * 2)
};
