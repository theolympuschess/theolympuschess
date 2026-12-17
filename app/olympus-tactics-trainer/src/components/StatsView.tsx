import React, { useMemo } from 'react';
import { ArrowRight, TrendingDown, TrendingUp } from 'lucide-react';
import { HistoryEntry, RatingPoint, ThemeKey } from '../types/chess';
import { computeStats } from '../utils/puzzleEngine';
import { THEME_MAP } from '../data/catalog';

interface StatsViewProps {
  history: HistoryEntry[];
  currentRating: number;
  peakRating: number;
  ratingCurve: RatingPoint[];
  onPracticeTheme: (theme: ThemeKey) => void;
  onBackToPlay: () => void;
}

const RatingChart: React.FC<{ curve: RatingPoint[] }> = ({ curve }) => {
  const width = 760;
  const height = 210;
  const padL = 48;
  const padR = 18;
  const padT = 18;
  const padB = 28;

  const { pathD, areaD, points, minY, maxY, yTicks } = useMemo(() => {
    const pts = curve.length >= 2 ? curve : [
      { step: 0, rating: curve[0]?.rating ?? 1500, timestamp: Date.now() },
      { step: 1, rating: curve[0]?.rating ?? 1500, timestamp: Date.now() },
    ];
    const ratings = pts.map((p) => p.rating);
    const lo = Math.min(...ratings);
    const hi = Math.max(...ratings);
    const span = Math.max(80, hi - lo);
    const min = Math.floor((lo - span * 0.15) / 25) * 25;
    const max = Math.ceil((hi + span * 0.15) / 25) * 25;

    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const mapped = pts.map((p, i) => ({
      x: padL + (i / Math.max(1, pts.length - 1)) * plotW,
      y: padT + (1 - (p.rating - min) / Math.max(1, max - min)) * plotH,
      rating: p.rating,
      step: p.step,
    }));

    const line = mapped
      .map((m, idx) => `${idx === 0 ? 'M' : 'L'} ${m.x.toFixed(1)} ${m.y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L ${mapped[mapped.length - 1].x.toFixed(1)} ${(height - padB).toFixed(1)} L ${mapped[0].x.toFixed(1)} ${(height - padB).toFixed(1)} Z`;

    const ticks = [min, Math.round((min + max) / 2), max];
    return { pathD: line, areaD: area, points: mapped, minY: min, maxY: max, yTicks: ticks };
  }, [curve]);

  const last = points[points.length - 1];

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-52 min-w-[360px]"
        role="img"
        aria-label={`Puzzle rating progression from ${minY} to ${maxY}`}
      >
        <defs>
          <linearGradient id="olympus-rating-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {yTicks.map((t) => {
          const y = padT + (1 - (t - minY) / Math.max(1, maxY - minY)) * (height - padT - padB);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 dark:fill-slate-400 text-[11px] font-mono tabular-nums"
              >
                {t}
              </text>
            </g>
          );
        })}
        <path d={areaD} fill="url(#olympus-rating-grad)" />
        <path
          d={pathD}
          fill="none"
          stroke="#3b82f6"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.length <= 40 &&
          points.map((pt, i) => (
            <circle
              key={i}
              cx={pt.x}
              cy={pt.y}
              r={i === points.length - 1 ? 4.5 : 2.5}
              className="fill-blue-500 stroke-white dark:stroke-[#10182a]"
              strokeWidth="1.5"
            />
          ))}
        {last && (
          <text
            x={Math.min(width - 14, last.x)}
            y={Math.max(14, last.y - 10)}
            textAnchor="end"
            className="fill-slate-900 dark:fill-slate-100 text-[11px] font-mono font-semibold tabular-nums"
          >
            {last.rating}
          </text>
        )}
      </svg>
    </div>
  );
};

export const StatsView: React.FC<StatsViewProps> = ({
  history,
  currentRating,
  peakRating,
  ratingCurve,
  onPracticeTheme,
  onBackToPlay,
}) => {
  const stats = useMemo(() => computeStats(history), [history]);

  const toPracticeKey = (rawKey: string): ThemeKey => {
    if (THEME_MAP[rawKey]) return rawKey as ThemeKey;
    if (rawKey === 'removingDefender') return 'capturingDefender';
    return 'mix';
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Puzzle Statistics
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Track rating progression, tactical strengths, and themes to drill next.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToPlay}
          className="self-start sm:self-auto px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Back to play
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Current Rating', value: String(currentRating) },
          { label: 'Peak Rating', value: String(peakRating) },
          { label: 'Puzzles Solved', value: `${stats.solved}/${stats.attempted}` },
          { label: 'Solve Accuracy', value: `${stats.accuracy}%` },
          { label: 'Current Streak', value: String(stats.currentStreak) },
          { label: 'Best Streak', value: String(stats.bestStreak) },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] px-4 py-3.5"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Rating Curve */}
      <section className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Rating Progression
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {ratingCurve.length > 1
              ? `${ratingCurve.length - 1} rated events recorded`
              : 'Play rated puzzles to chart your rating curve'}
          </span>
        </div>
        <RatingChart curve={ratingCurve} />
      </section>

      {/* Strengths & Weaknesses */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Your Strengths
            </h2>
          </div>

          {stats.strengths.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              Solve a few puzzles across themes to reveal your highest-accuracy motifs.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {stats.strengths.map((t) => (
                <div key={t.key} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {t.label}
                      </span>
                      <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {t.accuracy}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{ width: `${t.accuracy}%` }}
                      />
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {t.solved}/{t.attempts} solved · Avg {t.avgRating}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPracticeTheme(toPracticeKey(t.key))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer shrink-0"
                  >
                    Drill
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Weaknesses to Work On
            </h2>
          </div>

          {stats.weaknesses.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              {stats.attempted === 0
                ? 'Once you attempt puzzles, themes with lower accuracy will appear here for targeted practice.'
                : 'No weak themes flagged right now — keep solving harder tiers to uncover blind spots.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {stats.weaknesses.map((t) => (
                <div key={t.key} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {t.label}
                      </span>
                      <span className="text-xs font-mono font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                        {t.accuracy}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-rose-500 rounded-full"
                        style={{ width: `${Math.max(4, t.accuracy)}%` }}
                      />
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {t.solved}/{t.attempts} solved · {t.givenUp} given up · Avg {t.avgRating}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPracticeTheme(toPracticeKey(t.key))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-blue-500/70 bg-blue-50 dark:bg-blue-950/35 text-blue-700 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950/55 transition-colors cursor-pointer shrink-0"
                  >
                    Practice
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Difficulty Tier Performance */}
      <section className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Performance by Difficulty Tier
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {stats.difficultyStats.map((d) => (
            <div
              key={d.key}
              className="rounded border border-slate-200 dark:border-slate-800/80 px-3.5 py-3 bg-slate-50/70 dark:bg-[#0d1525]"
            >
              <div className="text-xs font-medium text-slate-700 dark:text-slate-200">{d.label}</div>
              <div className="mt-2 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {d.attempts > 0 ? `${d.accuracy}%` : '—'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {d.solved}/{d.attempts}
                </span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all"
                  style={{ width: `${d.accuracy}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Full Theme Breakdown Table */}
      {stats.themeStats.length > 0 && (
        <section className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              All Attempted Themes
            </h2>
          </div>
          <div className="overflow-x-auto max-h-80 overflow-y-auto olympus-scroll">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="sticky top-0 bg-slate-100 dark:bg-[#141f35] text-xs font-semibold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-5">Theme</th>
                  <th className="py-2.5 px-4">Attempts</th>
                  <th className="py-2.5 px-4">Solved</th>
                  <th className="py-2.5 px-4">Accuracy</th>
                  <th className="py-2.5 px-4">Avg Rating</th>
                  <th className="py-2.5 px-4">Rating Δ</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {stats.themeStats.map((t) => (
                  <tr key={t.key} className="hover:bg-slate-50 dark:hover:bg-[#152038]">
                    <td className="py-2.5 px-5 font-medium text-slate-900 dark:text-slate-100">{t.label}</td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">{t.attempts}</td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">{t.solved}</td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums font-semibold">
                      <span
                        className={
                          t.accuracy >= 70
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : t.accuracy >= 45
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-rose-600 dark:text-rose-400'
                        }
                      >
                        {t.accuracy}%
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">{t.avgRating}</td>
                    <td className="py-2.5 px-4 font-mono text-xs tabular-nums font-semibold">
                      <span
                        className={
                          t.ratingDelta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : t.ratingDelta < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500'
                        }
                      >
                        {t.ratingDelta > 0 ? `+${t.ratingDelta}` : t.ratingDelta}
                      </span>
                    </td>
                    <td className="py-2.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onPracticeTheme(toPracticeKey(t.key))}
                        className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        Drill
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
