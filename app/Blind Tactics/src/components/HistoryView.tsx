import React from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { formatThemeLabel } from '../chess/engine';
import type { HistoryEntry, RawLichessPuzzle, StatsData } from '../chess/types';

interface HistoryViewProps {
  history: HistoryEntry[];
  stats: StatsData;
  onReplay: (raw: RawLichessPuzzle, hiddenPlies: number) => void;
  onBackToPlay: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  stats,
  onReplay,
  onBackToPlay,
}) => {
  const accuracy =
    stats.totalPlayed > 0 ? Math.round((stats.solved / stats.totalPlayed) * 100) : 0;

  return (
    <div className="mx-auto max-w-[960px] px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-3xl font-medium tracking-tight text-slate-800 dark:text-slate-100">History</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {stats.solved} solved · {stats.totalPlayed} attempted · {accuracy}% solved · Best streak{' '}
            {stats.bestStreak}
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

      {history.length === 0 ? (
        <div className="rounded-[4px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-6 py-12 text-center space-y-3">
          <p className="text-base font-medium text-slate-800 dark:text-slate-100">No completed tactics yet</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Solved and revealed tactics will appear here so you can review or replay them anytime.
          </p>
          <button
            type="button"
            onClick={onBackToPlay}
            className="mt-2 inline-flex items-center justify-center rounded-[4px] bg-[#1D4ED8] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors"
          >
            Solve your first tactic
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-[4px]">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-4">Puzzle</th>
                <th className="py-3 px-4">Rating</th>
                <th className="py-3 px-4">Hidden plies</th>
                <th className="py-3 px-4">Themes</th>
                <th className="py-3 px-4">Result</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {history.map((entry) => (
                <tr key={`${entry.id}-${entry.timestamp}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50">
                  <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {entry.tacticNumber}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-800 dark:text-slate-200">
                    <a
                      href={`https://lichess.org/training/${entry.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#0284C7] dark:text-sky-400 hover:underline"
                    >
                      {entry.id}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    {entry.rating}
                  </td>
                  <td className="py-3 px-4 text-slate-700 dark:text-slate-300 tabular-nums">
                    {entry.hiddenPlies}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 max-w-[200px] truncate">
                    {entry.themes.slice(0, 3).map(formatThemeLabel).join(' · ') || '—'}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium">
                    {entry.result === 'solved' ? (
                      <span className="text-emerald-700 dark:text-emerald-400">
                        Solved{entry.mistakes === 0 ? ' (1st try)' : ` (${entry.mistakes + 1} tries)`}
                      </span>
                    ) : (
                      <span className="text-slate-600 dark:text-slate-400">Given up</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onReplay(entry.raw, entry.hiddenPlies)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      <Play className="w-3 h-3" />
                      Replay
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
