import React from 'react';
import {
  Anchor,
  ArrowRightLeft,
  ArrowUpRight,
  Award,
  Calendar,
  Castle,
  Clock,
  Compass,
  Crosshair,
  Crown,
  Eye,
  Flag,
  Flame,
  Footprints,
  Gift,
  GitFork,
  Layers,
  Lock,
  Magnet,
  Moon,
  MoveHorizontal,
  Radio,
  RefreshCw,
  Repeat,
  RotateCcw,
  Route,
  Scale,
  Scissors,
  Shield,
  Shuffle,
  Sparkles,
  Sun,
  Swords,
  Target,
  ThumbsUp,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  BOARD_PALETTES,
  DEFAULT_PREFERENCES,
  DIFFICULTY_OPTIONS,
  THEME_MAP,
  THEME_SECTIONS,
} from '../data/catalog';
import { BoardColorKey, DifficultyKey, ThemeKey, UserPreferences } from '../types/chess';

interface ThemesViewProps {
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  bufferCount: number;
  seenCount: number;
  offlineBankSize: number;
  isFetchingBatch: boolean;
  isOnlineBuffer: boolean;
  bufferMessage: string | null;
  onFetchBatch: () => void;
  onPlayDaily: () => void;
  onResetSeenHistory: () => void;
  onBackToPlay: () => void;
}

const getThemeIcon = (category: string) => {
  switch (category) {
    case 'mix':
      return Sparkles;
    case 'phase':
      return Compass;
    case 'motif':
      return Swords;
    case 'advanced':
      return Magnet;
    case 'mate':
      return Trophy;
    case 'mateTheme':
      return Crown;
    case 'special':
      return Castle;
    case 'goal':
      return Target;
    case 'length':
      return Clock;
    case 'origin':
      return Award;
    default:
      return Zap;
  }
};

const getSpecificIcon = (key: ThemeKey, category: string) => {
  switch (key) {
    case 'fork':
      return GitFork;
    case 'pin':
      return Anchor;
    case 'skewer':
      return ArrowUpRight;
    case 'attackingF2F7':
    case 'kingsideAttack':
    case 'queensideAttack':
      return Flame;
    case 'hangingPiece':
      return Gift;
    case 'capturingDefender':
      return Crosshair;
    case 'discoveredAttack':
    case 'discoveredCheck':
      return Radio;
    case 'doubleCheck':
      return Zap;
    case 'exposedKing':
      return Shield;
    case 'trappedPiece':
      return Lock;
    case 'sacrifice':
      return Swords;
    case 'advancedPawn':
      return Footprints;
    case 'collinearMove':
      return MoveHorizontal;
    case 'defensiveMove':
      return Shield;
    case 'deflection':
      return Shuffle;
    case 'interference':
      return Scissors;
    case 'intermezzo':
      return Repeat;
    case 'quietMove':
      return Route;
    case 'xRayAttack':
      return Eye;
    case 'zugzwang':
      return Lock;
    case 'enPassant':
      return ArrowRightLeft;
    case 'equality':
      return Scale;
    case 'advantage':
      return ThumbsUp;
    case 'crushing':
      return Zap;
    case 'promotion':
    case 'underPromotion':
      return Flag;
    case 'clearance':
      return Layers;
    default:
      return getThemeIcon(category);
  }
};

export const ThemesView: React.FC<ThemesViewProps> = ({
  prefs,
  onUpdatePrefs,
  bufferCount,
  seenCount,
  offlineBankSize,
  isFetchingBatch,
  isOnlineBuffer,
  bufferMessage,
  onFetchBatch,
  onPlayDaily,
  onResetSeenHistory,
  onBackToPlay,
}) => {
  const selectTheme = (key: ThemeKey) => {
    onUpdatePrefs({ activeTheme: key });
  };

  const selectDifficulty = (key: DifficultyKey) => {
    onUpdatePrefs({ difficulty: key });
  };

  const selectBoardColor = (key: BoardColorKey) => {
    onUpdatePrefs({ boardColor: key });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Themes & Settings
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Choose appearance, board style, difficulty, all Lichess puzzle themes, and offline buffer controls.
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

      {/* Appearance & Board Customization */}
      <section className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Appearance
            </h2>
            <div className="inline-flex rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-1">
              <button
                type="button"
                onClick={() => onUpdatePrefs({ darkMode: false })}
                aria-pressed={!prefs.darkMode}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  !prefs.darkMode
                    ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Sun className="w-4 h-4" />
                Light mode
              </button>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ darkMode: true })}
                aria-pressed={prefs.darkMode}
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  prefs.darkMode
                    ? 'bg-slate-800 text-white shadow-sm ring-1 ring-slate-600'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Moon className="w-4 h-4" />
                Dark mode
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <label
                htmlFor="board-size-slider"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Board Size
              </label>
              <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {prefs.boardSize}px
                </span>
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ boardSize: DEFAULT_PREFERENCES.boardSize })}
                  className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>
            <input
              id="board-size-slider"
              type="range"
              min={380}
              max={900}
              step={10}
              value={prefs.boardSize}
              onChange={(e) => onUpdatePrefs({ boardSize: Number(e.target.value) })}
              className="w-full accent-blue-600 cursor-pointer"
            />
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              <span>Compact (380px)</span>
              <span>Large (660px)</span>
              <span>Huge (900px)</span>
            </div>
          </div>
        </div>

        {/* Board Color Palettes */}
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
            Board Color
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {BOARD_PALETTES.map((pal) => {
              const active = prefs.boardColor === pal.key;
              return (
                <button
                  key={pal.key}
                  type="button"
                  onClick={() => selectBoardColor(pal.key)}
                  aria-pressed={active}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-md border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    active
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192b] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="grid grid-cols-2 grid-rows-2 w-7 h-7 rounded-[2px] overflow-hidden shrink-0 ring-1 ring-black/20">
                    <span style={{ backgroundColor: pal.light }} />
                    <span style={{ backgroundColor: pal.dark }} />
                    <span style={{ backgroundColor: pal.dark }} />
                    <span style={{ backgroundColor: pal.light }} />
                  </div>
                  <span className="text-xs font-medium leading-tight whitespace-nowrap">{pal.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 pt-1">
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={prefs.showCoordinates}
              onChange={(e) => onUpdatePrefs({ showCoordinates: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600"
            />
            Show board coordinates
          </label>
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={prefs.soundEnabled}
              onChange={(e) => onUpdatePrefs({ soundEnabled: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600"
            />
            Move & feedback sounds
          </label>
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={prefs.hideRatingDuringSolve}
              onChange={(e) => onUpdatePrefs({ hideRatingDuringSolve: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600"
            />
            Hide puzzle rating while solving
          </label>
        </div>
      </section>

      <hr className="border-slate-200 dark:border-slate-800" />

      {/* Difficulty Cards */}
      <section>
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
          Difficulty
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {DIFFICULTY_OPTIONS.map((diff) => {
            const active = prefs.difficulty === diff.key;
            return (
              <button
                key={diff.key}
                type="button"
                onClick={() => selectDifficulty(diff.key)}
                aria-pressed={active}
                className={`px-4 py-3.5 rounded-md border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  active
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/35 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192b] text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="text-sm font-semibold">{diff.label}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums font-mono">
                  {diff.rangeLabel}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Categorized Lichess Puzzle Themes */}
      <section className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Puzzle Themes (Lichess Angle)
          </h2>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={prefs.autoRotateThemes}
              onChange={(e) => onUpdatePrefs({ autoRotateThemes: e.target.checked })}
              className="w-4 h-4 rounded accent-blue-600"
            />
            Prefer varied themes inside All Themes (Mix)
          </label>
        </div>

        {THEME_SECTIONS.map((section) => (
          <div key={section.title} className="space-y-3">
            <h3 className="text-xl font-normal tracking-tight text-slate-800 dark:text-slate-200">
              {section.title}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {section.keys.map((themeKey) => {
                const theme = THEME_MAP[themeKey];
                if (!theme) return null;
                const active = prefs.activeTheme === theme.key;
                const Icon = getSpecificIcon(theme.key, theme.category);
                return (
                  <button
                    key={`${section.title}-${theme.key}`}
                    type="button"
                    onClick={() => selectTheme(theme.key)}
                    aria-pressed={active}
                    className={`flex items-start gap-4 px-4 py-3.5 rounded-md border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      active
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40'
                        : 'border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#0f1729] hover:bg-slate-50 dark:hover:bg-[#162138] hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <Icon
                      className={`w-7 h-7 mt-0.5 shrink-0 ${
                        active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span
                          className={`text-base font-medium leading-tight ${
                            active
                              ? 'text-blue-700 dark:text-blue-300'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {theme.label}
                        </span>
                        {theme.countLabel && (
                          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {theme.countLabel}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {theme.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <hr className="border-slate-200 dark:border-slate-800" />

      {/* Lichess Puzzle Buffer */}
      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Lichess Puzzle Buffer
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Ready in buffer: <strong className="text-slate-900 dark:text-slate-100">{bufferCount}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Unique puzzles seen: <strong className="text-slate-900 dark:text-slate-100">{seenCount}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Source:{' '}
              <strong className="text-slate-900 dark:text-slate-100">
                {isOnlineBuffer ? 'Lichess Open DB (2.97M)' : `Built-in Offline Bank (${offlineBankSize})`}
              </strong>
            </span>
          </p>
          {bufferMessage && (
            <p className="mt-1.5 text-xs text-blue-600 dark:text-blue-400">{bufferMessage}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={isFetchingBatch}
            onClick={onFetchBatch}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192b] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18233b] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isFetchingBatch ? 'animate-spin' : ''}`} />
            {isFetchingBatch ? 'Fetching batch...' : 'Fetch fresh batch'}
          </button>

          <button
            type="button"
            onClick={onPlayDaily}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11192b] text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#18233b] transition-colors cursor-pointer"
          >
            <Calendar className="w-4 h-4" />
            Play today's Lichess daily
          </button>

          <button
            type="button"
            onClick={onResetSeenHistory}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-md border border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset seen history
          </button>
        </div>
      </section>
    </div>
  );
};
