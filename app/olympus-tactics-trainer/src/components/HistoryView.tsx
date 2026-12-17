import React, { useMemo, useState } from 'react';
import { ExternalLink, Play, Search } from 'lucide-react';
import { HistoryEntry } from '../types/chess';
import { formatThemeLabel } from '../utils/puzzleEngine';

interface HistoryViewProps {
  history: HistoryEntry[];
  bestStreak: number;
  onReplay: (entry: HistoryEntry) => void;
  onBackToPlay: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  bestStreak,
  onReplay,
  onBackToPlay,
}) => {
  const [filter, setFilter] = useState<'all' | 'solved' | 'given_up'>('all');
  const [query, setQuery] = useState('');

  const summary = useMemo(() => {
    const attempted = history.length;
    const solved = history.filter((h) => h.result !== 'given_up').length;
    const pct = attempted > 0 ? Math.round((solved / attempted) * 100) : 0;
    return { attempted, solved, pct };
  }, [history]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...history]
      .sort((a, b) => b.index - a.index)
      .filter((row) => {
        if (filter === 'solved' && row.result === 'given_up') return false;
        if (filter === 'given_up' && row.result !== 'given_up') return false;
        if (!q) return true;
        if (row.id.toLowerCase().includes(q)) return true;
        return row.themes.some((t) => formatThemeLabel(t).toLowerCase().includes(q));
      });
  }, [history, filter, query]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header matching reference screenshot */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            History
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            {summary.solved} solved · {summary.attempted} attempted · {summary.pct}% solved · Best streak {bestStreak}
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToPlay}
          className="self-start sm:self-auto px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          Back to play
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-900 p-1 self-start">
          {([
            ['all', 'All'],
            ['solved', 'Solved'],
            ['given_up', 'Given up'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                filter === key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="relative flex items-center w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by ID or theme..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192b] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </label>
      </div>

      {/* Scrollable History Table */}
      <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] overflow-hidden">
        <div className="overflow-x-auto max-h-[62vh] overflow-y-auto olympus-scroll">
          <table className="w-full text-sm text-left border-collapse">
            <thead className="sticky top-0 bg-slate-100 dark:bg-[#141f35] text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 z-10">
              <tr>
                <th className="py-3 px-4 w-14">#</th>
                <th className="py-3 px-4">Puzzle</th>
                <th className="py-3 px-4">Rating</th>
                <th className="py-3 px-4">Hidden plies</th>
                <th className="py-3 px-4">Themes</th>
                <th className="py-3 px-4">Result</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-14 px-6 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    {history.length === 0
                      ? 'No puzzles recorded yet. Solve or reveal a puzzle on the Play tab to build your history.'
                      : 'No puzzles match your current filter.'}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const isSolved = row.result !== 'given_up';
                  const resultLabel =
                    row.result === 'solved_first'
                      ? 'Solved (1st try)'
                      : row.result === 'solved_retry'
                        ? `Solved (${row.attempts} tries)`
                        : 'Given up';

                  return (
                    <tr
                      key={`${row.index}-${row.id}`}
                      className="hover:bg-slate-50 dark:hover:bg-[#152038] transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {row.index}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs whitespace-nowrap">
                        <a
                          href={`https://lichess.org/training/${encodeURIComponent(row.id)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {row.id}
                          <ExternalLink className="w-3 h-3 opacity-80" />
                        </a>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        <span>{row.rating}</span>
                        {row.ratingDelta !== 0 && (
                          <span
                            className={`ml-2 font-semibold ${
                              row.ratingDelta > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {row.ratingDelta > 0 ? `+${row.ratingDelta}` : row.ratingDelta}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                        {row.hiddenPlies}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-xs truncate">
                        {row.themes.slice(0, 3).map(formatThemeLabel).join(' · ')}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        <span
                          className={
                            isSolved
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }
                        >
                          {resultLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onReplay(row)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 hover:underline cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Replay
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
