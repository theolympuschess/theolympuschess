import React, { useEffect, useState } from 'react';
import { RefreshCw, Calendar, RotateCcw, Sun, Moon } from 'lucide-react';
import {
  DIFFICULTY_OPTIONS,
  PUZZLE_ANGLES,
  type PipelineStatus,
} from '../chess/lichess';
import type { AppSettings, DifficultyKey } from '../chess/types';

interface ThemesPanelProps {
  settings: AppSettings;
  status: PipelineStatus;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onFetchFreshBatch: () => void;
  onLoadDaily: () => void;
  onResetSeen: () => void;
  onBackToPlay: () => void;
}

export const ThemesPanel: React.FC<ThemesPanelProps> = ({
  settings,
  status,
  onUpdateSettings,
  onFetchFreshBatch,
  onLoadDaily,
  onResetSeen,
  onBackToPlay,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const rateLimitWaitSec = Math.max(
    0,
    Math.ceil((status.rateLimitedUntil - nowMs) / 1000),
  );

  useEffect(() => {
    if (status.rateLimitedUntil <= Date.now()) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [status.rateLimitedUntil]);

  return (
    <div className="mx-auto max-w-[960px] px-4 sm:px-6 py-8 sm:py-12 space-y-10">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-3xl font-medium tracking-tight text-slate-800 dark:text-slate-100">
            Themes &amp; Settings
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Choose appearance, Lichess puzzle difficulty, tactical motifs, board display, and blindfold rules.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToPlay}
          className="rounded-[4px] bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
        >
          Back to play
        </button>
      </div>

      {/* Appearance (Light / Dark) */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Appearance</h2>
        <div className="inline-flex rounded-[4px] border border-slate-200 dark:border-slate-700 p-1 bg-slate-50 dark:bg-slate-900 gap-1">
          <button
            type="button"
            onClick={() => onUpdateSettings({ theme: 'light' })}
            aria-pressed={settings.theme === 'light'}
            className={`inline-flex items-center gap-2 rounded-[3px] px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
              settings.theme === 'light'
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sun className="w-4 h-4" />
            Light mode
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ theme: 'dark' })}
            aria-pressed={settings.theme === 'dark'}
            className={`inline-flex items-center gap-2 rounded-[3px] px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
              settings.theme === 'dark'
                ? 'bg-slate-800 text-slate-100 shadow-xs border border-slate-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Moon className="w-4 h-4" />
            Dark mode
          </button>
        </div>
      </section>

      {/* Difficulty */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Difficulty</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {DIFFICULTY_OPTIONS.map((opt) => {
            const active = settings.difficulty === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onUpdateSettings({ difficulty: opt.key as DifficultyKey })}
                className={`rounded-[4px] border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1E3A8A] dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <div className="text-sm font-semibold">{opt.label}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{opt.approx}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Themes / Angles */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Tactical Theme (Lichess Angle)</h2>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoRotateAngles}
              onChange={(e) => onUpdateSettings({ autoRotateAngles: e.target.checked })}
              className="accent-[#1D4ED8]"
            />
            Auto-rotate themes when a batch runs dry (unlimited variety)
          </label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {PUZZLE_ANGLES.map((ang) => {
            const active = settings.angle === ang.key;
            return (
              <button
                key={ang.key}
                type="button"
                onClick={() => onUpdateSettings({ angle: ang.key })}
                className={`rounded-[4px] border px-3 py-2 text-sm text-left transition-colors truncate ${
                  active
                    ? 'border-[#1D4ED8] bg-[#EFF6FF] font-semibold text-[#1E3A8A] dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {ang.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Gameplay & Board Preferences */}
      <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-8">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Board &amp; Blindfold Options</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex items-start gap-3 rounded-[4px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 p-3.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/80">
            <input
              type="checkbox"
              checked={settings.hideLegalCircles}
              onChange={(e) => onUpdateSettings({ hideLegalCircles: e.target.checked })}
              className="mt-0.5 accent-[#1D4ED8]"
            />
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">Pure blindfold mode</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Hide hollow green legal-move rings when clicking squares so nothing hints at hidden piece locations.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-[4px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 p-3.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/80">
            <input
              type="checkbox"
              checked={settings.showCoordinates}
              onChange={(e) => onUpdateSettings({ showCoordinates: e.target.checked })}
              className="mt-0.5 accent-[#1D4ED8]"
            />
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">Show board coordinates</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Display file (a–h) and rank (1–8) labels along board edges.</div>
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-[4px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 p-3.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/80">
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
              className="mt-0.5 accent-[#1D4ED8]"
            />
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">Sound effects</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Play subtle wood/chime cues on moves, wrong tries, and solves.</div>
            </div>
          </label>

          <label className="flex items-start gap-3 rounded-[4px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 p-3.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/80">
            <input
              type="checkbox"
              checked={settings.autoNextOnSolve}
              onChange={(e) => onUpdateSettings({ autoNextOnSolve: e.target.checked })}
              className="mt-0.5 accent-[#1D4ED8]"
            />
            <div>
              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">Auto-advance on solve</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Wait briefly after showing the revealed final position, then load the next tactic automatically.
              </div>
            </div>
          </label>
        </div>

        <div className="pt-2 max-w-md space-y-2">
          <div className="flex items-center justify-between text-sm">
            <label htmlFor="settings-board-size" className="font-medium text-slate-700 dark:text-slate-300">
              Default board size
            </label>
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              {settings.boardSize}px
            </span>
          </div>
          <input
            id="settings-board-size"
            type="range"
            min={320}
            max={820}
            step={10}
            value={settings.boardSize}
            onChange={(e) => onUpdateSettings({ boardSize: Number(e.target.value) })}
            className="board-slider w-full"
          />
        </div>
      </section>

      {/* Lichess Queue & Deduplication */}
      <section className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-8">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Lichess Puzzle Buffer</h2>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-400">
          <span>
            Ready in buffer:{' '}
            <strong className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{status.queueSize}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span>
            Unique puzzles seen:{' '}
            <strong className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">{status.seenCount}</strong>
          </span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
          <span>
            Source: <strong className="font-medium text-slate-800 dark:text-slate-200">{status.lastSource}</strong>
          </span>
        </div>

        {status.lastError && (
          <p className="text-sm text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-[4px] px-3.5 py-2.5">
            {status.lastError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onFetchFreshBatch}
            disabled={status.isFetching}
            className="inline-flex items-center gap-2 rounded-[4px] border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${status.isFetching ? 'animate-spin' : ''}`} />
            {status.isFetching ? 'Fetching batch...' : 'Fetch fresh batch'}
          </button>

          <button
            type="button"
            onClick={onLoadDaily}
            disabled={rateLimitWaitSec > 0}
            className="inline-flex items-center gap-2 rounded-[4px] border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
          >
            <Calendar className="w-4 h-4" />
            Play today&apos;s Lichess daily
          </button>

          <button
            type="button"
            onClick={onResetSeen}
            className="inline-flex items-center gap-2 rounded-[4px] border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            Reset seen history
          </button>
        </div>
      </section>
    </div>
  );
};
