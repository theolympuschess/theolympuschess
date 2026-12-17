import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Crosshair,
  ExternalLink,
  Eye,
  Flame,
  Lightbulb,
  Maximize2,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { BOARD_PALETTES, BOARD_PALETTE_MAP, DIFFICULTY_OPTIONS, THEME_MAP } from '../data/catalog';
import {
  BoardColorKey,
  DifficultyKey,
  PreparedPuzzle,
  PuzzleMoveNode,
  PuzzleStatus,
  UserPreferences,
} from '../types/chess';
import { buildFullPgn, formatThemeLabel } from '../utils/puzzleEngine';
import {
  AnalysisTree,
  buildTreePgn,
  findNodeById,
  getActiveLineLength,
  getLineTipId,
  getMainlineNodeIds,
  getMainlineNodes,
  getNextNodeId,
  getPrevNodeId,
} from '../utils/moveTree';
import { ChessBoard } from './ChessBoard';
import { NotationPanel } from './NotationPanel';

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for iframe / permission-restricted contexts
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

interface PlayViewProps {
  puzzle: PreparedPuzzle | null;
  status: PuzzleStatus;
  isReplay: boolean;
  isLoading: boolean;
  currentFen: string;
  lastMove: { from: string; to: string } | null;
  hintMove: { from: string; to: string } | null;
  wrongSquare: string | null;
  correctSquare: string | null;
  orientation: 'w' | 'b';
  displayedMoves: PuzzleMoveNode[];
  activeMoveIndex: number; // -1 = initial position, 0..len-1 = after displayedMoves[idx]
  analysisTree: AnalysisTree | null;
  activeAnalysisNodeId: string | null;
  isAtLiveTip: boolean;
  lastRatingDelta: number | null;
  lastPlayerRatingDelta: number | null;
  playerRating: number;
  prefs: UserPreferences;
  bufferNotice: string | null;
  hasSolutionHint: boolean;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onBoardMove: (from: string, to: string, promotion?: string) => void;
  onHint: () => void;
  onShowSolution: () => void;
  onNextPuzzle: () => void;
  onRetryPuzzle: () => void;
  onFlipBoard: () => void;
  onNavigateMove: (targetIndex: number) => void;
  onNavigateNode: (nodeId: string) => void;
  onDeleteVariation: (branchNodeId: string) => void;
  onOpenThemes: () => void;
  onResetToMix: () => void;
}

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  id: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ checked, onChange, label, id }) => (
  <button
    id={id}
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="inline-flex items-center gap-2.5 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded text-left"
  >
    <span
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
      }`}
    >
      <span
        className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
        }`}
      />
    </span>
    <span className="text-xs sm:text-[13px] font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors leading-snug">
      {label}
    </span>
  </button>
);

export const PlayView: React.FC<PlayViewProps> = ({
  puzzle,
  status,
  isReplay,
  isLoading,
  currentFen,
  lastMove,
  hintMove,
  wrongSquare,
  correctSquare,
  orientation,
  displayedMoves,
  activeMoveIndex,
  analysisTree,
  activeAnalysisNodeId,
  isAtLiveTip,
  lastRatingDelta,
  lastPlayerRatingDelta,
  playerRating,
  prefs,
  bufferNotice,
  hasSolutionHint,
  onUpdatePrefs,
  onBoardMove,
  onHint,
  onShowSolution,
  onNextPuzzle,
  onRetryPuzzle,
  onFlipBoard,
  onNavigateMove,
  onNavigateNode,
  onDeleteVariation,
  onOpenThemes,
  onResetToMix,
}) => {
  const [showSizePopover, setShowSizePopover] = useState(false);
  const [copiedKind, setCopiedKind] = useState<'pgn' | 'fen' | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));
  const notationScrollRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const flashCopied = (kind: 'pgn' | 'fen') => {
    setCopiedKind(kind);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedKind(null), 1600);
  };

  const handleCopyPgn = async () => {
    if (!puzzle) return;
    const pgn = analysisTree ? buildTreePgn(puzzle, analysisTree) : buildFullPgn(puzzle, displayedMoves);
    if (await copyTextToClipboard(pgn)) {
      flashCopied('pgn');
    }
  };

  const handleCopyFen = async () => {
    if (await copyTextToClipboard(currentFen)) {
      flashCopied('fen');
    }
  };

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const palette = BOARD_PALETTE_MAP[prefs.boardColor] || BOARD_PALETTES[0];
  const activeThemeDef = THEME_MAP[prefs.activeTheme] || THEME_MAP.mix;
  const isSolvedOrFailed = status === 'solved' || status === 'failed';
  const showActualRating = !prefs.hideRatingDuringSolve || isSolvedOrFailed || isReplay;

  // Compute safe board pixel size so the board + top bar + utility strip NEVER clip on screen
  const effectiveBoardSize = useMemo(() => {
    if (viewport.w < 1024) {
      // Mobile / tablet stacked layout: full width minus padding, bounded by comfortable height
      const maxMobileW = Math.max(280, viewport.w - 24);
      const maxMobileH = Math.max(280, viewport.h - 160);
      return Math.round(Math.min(prefs.boardSize, maxMobileW, maxMobileH));
    }
    // Desktop 3-column layout: leave generous room for left (260px) + right (310px) + gaps/padding (~96px)
    const sideAllowance = viewport.w >= 1280 ? 640 : 570;
    const maxDesktopW = Math.max(380, Math.min(1440 - sideAllowance, viewport.w - sideAllowance));
    // Header (56px) + vertical padding (28px) + bottom utility strip (46px) = ~130px
    const maxDesktopH = Math.max(380, viewport.h - 134);
    return Math.round(Math.min(prefs.boardSize, maxDesktopW, maxDesktopH));
  }, [prefs.boardSize, viewport.h, viewport.w]);

  const isAnalysisMode = Boolean(isSolvedOrFailed && analysisTree && activeAnalysisNodeId);

  const activeAnalysisNode = useMemo(() => {
    if (!analysisTree || !activeAnalysisNodeId) return null;
    return findNodeById(analysisTree.root, activeAnalysisNodeId);
  }, [analysisTree, activeAnalysisNodeId]);

  const activeLineLength = useMemo(() => {
    if (!analysisTree || !activeAnalysisNodeId) return displayedMoves.length;
    return getActiveLineLength(analysisTree, activeAnalysisNodeId);
  }, [analysisTree, activeAnalysisNodeId, displayedMoves.length]);

  const mainlineIds = useMemo(() => {
    if (!analysisTree) return null;
    return getMainlineNodeIds(analysisTree);
  }, [analysisTree]);

  const isInVariation = Boolean(
    isAnalysisMode && activeAnalysisNodeId && mainlineIds && !mainlineIds.has(activeAnalysisNodeId)
  );

  // Keep current move visible inside notation scroller without scrolling the browser window
  useEffect(() => {
    const container = notationScrollRef.current;
    if (!container) return;
    const activeEl = container.querySelector('[data-active-ply="true"]') as HTMLElement | null;
    if (activeEl) {
      const top = activeEl.offsetTop;
      const bottom = top + activeEl.offsetHeight;
      if (top < container.scrollTop) {
        container.scrollTop = top;
      } else if (bottom > container.scrollTop + container.clientHeight) {
        container.scrollTop = bottom - container.clientHeight;
      }
    }
  }, [activeMoveIndex, activeAnalysisNodeId, displayedMoves.length, effectiveBoardSize]);

  const canGoBack = isAnalysisMode && analysisTree && activeAnalysisNodeId
    ? activeAnalysisNodeId !== analysisTree.root.id
    : activeMoveIndex >= 0;
  const canGoForward = isAnalysisMode && activeAnalysisNode
    ? activeAnalysisNode.children.length > 0
    : activeMoveIndex < displayedMoves.length - 1;

  const interactiveBoard =
    Boolean(puzzle) &&
    (isAnalysisMode ||
      (isAtLiveTip && (status === 'playing' || status === 'correct_step' || status === 'wrong')));

  const currentTurnColor = useMemo<'w' | 'b' | undefined>(() => {
    const turn = currentFen.split(' ')[1];
    return turn === 'w' || turn === 'b' ? turn : undefined;
  }, [currentFen]);

  const statusConfig = useMemo(() => {
    if (isLoading) {
      return {
        tone: 'neutral',
        title: 'Loading puzzle...',
        subtitle: `Fetching ${formatThemeLabel(prefs.activeTheme)} tactic.`,
      };
    }
    if (!puzzle) {
      return {
        tone: 'failed',
        title: `No ${formatThemeLabel(prefs.activeTheme)} puzzle ready`,
        subtitle: 'Lichess is cooling down or offline. Retry online or switch to All Themes.',
      };
    }
    if (status === 'wrong') {
      return {
        tone: 'wrong',
        title: 'Incorrect move',
        subtitle:
          lastRatingDelta && lastRatingDelta < 0
            ? `Rating ${lastRatingDelta}. Try another move or get a hint.`
            : 'Try another move or get a hint.',
      };
    }
    if (status === 'correct_step') {
      return {
        tone: 'correct',
        title: 'Best move!',
        subtitle: 'Keep going...',
      };
    }
    if (status === 'solved') {
      return {
        tone: 'solved',
        title: isReplay ? 'Replay solved' : 'Puzzle solved',
        subtitle:
          lastRatingDelta && lastRatingDelta !== 0
            ? `Rating ${lastRatingDelta > 0 ? `+${lastRatingDelta}` : lastRatingDelta}. Move pieces freely to analyze.`
            : 'Exact sequence found! Move pieces freely to analyze.',
      };
    }
    if (status === 'failed') {
      return {
        tone: 'failed',
        title: 'Solution revealed',
        subtitle: 'Move pieces freely on the board to analyze lines.',
      };
    }
    return {
      tone: 'turn',
      title: `${puzzle.playerColor === 'w' ? 'White' : 'Black'} to move`,
      subtitle: 'Find the best tactical move.',
    };
  }, [isLoading, puzzle, status, isReplay, lastRatingDelta]);

  const statusClasses: Record<string, string> = {
    neutral: 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131d32] text-slate-800 dark:text-slate-100',
    turn: 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#131d32] text-slate-900 dark:text-slate-100',
    wrong: 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/45 text-rose-900 dark:text-rose-100',
    correct: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-100',
    solved: 'border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-100',
    failed: 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100',
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-3 overflow-x-clip">
      {/* Lichess-style 3-column grid: Left Meta/Settings — Center Big Board — Right Notation/Feedback/Actions */}
      <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4 xl:gap-5">
        {/* LEFT COLUMN (ordered 3rd on narrow mobile so board stays first) */}
        <aside
          aria-label="Puzzle details and controls"
          className="order-3 lg:order-1 w-full max-w-[520px] lg:max-w-none lg:w-[248px] xl:w-[268px] shrink-0 space-y-2.5"
        >
          {/* Puzzle Info Card */}
          {puzzle && (
            <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] px-3.5 py-3 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5">
                <Crosshair className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-slate-300">
                      Puzzle{' '}
                      <a
                        href={`https://lichess.org/training/${encodeURIComponent(puzzle.id)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                      >
                        #{puzzle.id}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </span>
                  </div>
                  <div className="text-slate-700 dark:text-slate-200 tabular-nums">
                    Rating:{' '}
                    <strong className="font-mono">
                      {showActualRating ? puzzle.rating : 'hidden'}
                    </strong>
                    {lastRatingDelta !== null && isSolvedOrFailed && lastRatingDelta !== 0 && (
                      <span
                        className={`ml-1.5 font-mono font-semibold ${
                          lastRatingDelta > 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        ({lastRatingDelta > 0 ? `+${lastRatingDelta}` : lastRatingDelta})
                      </span>
                    )}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                    Played {puzzle.plays.toLocaleString()} times
                  </div>
                  <div className="text-slate-400 dark:text-slate-500">
                    {puzzle.source === 'offline' ? 'Offline bank' : 'Lichess live'}
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800/80 pt-2.5 flex items-start gap-2.5">
                <Flame className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                <div className="space-y-1 min-w-0">
                  <div className="font-medium text-slate-800 dark:text-slate-200 leading-tight">
                    From game {puzzle.clock ? `${puzzle.clock} · ` : ''}
                    {puzzle.perf}
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                    <span className="w-2.5 h-2.5 rounded-full bg-white border border-slate-400 shrink-0" />
                    <span className="truncate">{puzzle.white}</span>
                    {puzzle.whiteRating > 0 && (
                      <span className="font-mono text-slate-400 tabular-nums">
                        ({puzzle.whiteRating})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                    <span className="w-2.5 h-2.5 rounded-full bg-slate-900 border border-slate-500 shrink-0" />
                    <span className="truncate">{puzzle.black}</span>
                    {puzzle.blackRating > 0 && (
                      <span className="font-mono text-slate-400 tabular-nums">
                        ({puzzle.blackRating})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {isSolvedOrFailed && puzzle.themes.length > 0 && (
                <div className="border-t border-slate-100 dark:border-slate-800/80 pt-2 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  Themes: {puzzle.themes.slice(0, 5).map(formatThemeLabel).join(' · ')}
                </div>
              )}
            </div>
          )}

          {/* Rated Toggle & Live Rating Card */}
          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <ToggleSwitch
                id="toggle-rated"
                checked={prefs.rated}
                onChange={(rated) => onUpdatePrefs({ rated })}
                label="Rated"
              />
              <div className="flex items-baseline gap-1.5 shrink-0 tabular-nums">
                <span
                  data-testid="player-rating"
                  title="Your puzzle rating"
                  className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100"
                >
                  {playerRating}
                </span>
                {lastPlayerRatingDelta !== null && lastPlayerRatingDelta !== 0 && (
                  <span
                    data-testid="player-rating-delta"
                    title="Last rating change"
                    className={`font-mono text-xs font-semibold ${
                      lastPlayerRatingDelta > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {lastPlayerRatingDelta > 0 ? `+${lastPlayerRatingDelta}` : lastPlayerRatingDelta}
                  </span>
                )}
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {prefs.rated
                ? 'Your puzzle rating updates when you solve or reveal puzzles, matching future tactics to your skill level.'
                : 'Your puzzle rating will not change. Note that puzzles are not a competition.'}
            </p>
          </div>

          {/* Active Theme Card */}
          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] px-3.5 py-2.5 space-y-1">
            <button
              type="button"
              onClick={onOpenThemes}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer text-left leading-tight"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Puzzle Themes</span>
            </button>
            <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {activeThemeDef.label}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-3">
              {activeThemeDef.description}
            </p>
          </div>

          {/* Jump Toggle + Difficulty Dropdown Card */}
          <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] px-3.5 py-2.5 space-y-2.5">
            <ToggleSwitch
              id="toggle-autojump"
              checked={prefs.autoJumpNext}
              onChange={(autoJumpNext) => onUpdatePrefs({ autoJumpNext })}
              label="Jump to next puzzle immediately"
            />

            <div className="space-y-1">
              <label
                htmlFor="difficulty-select"
                className="block text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                Difficulty level
              </label>
              <select
                id="difficulty-select"
                value={prefs.difficulty}
                onChange={(e) => onUpdatePrefs({ difficulty: e.target.value as DifficultyKey })}
                className="w-full px-2.5 py-1.5 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141f35] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                {DIFFICULTY_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.offsetLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {bufferNotice && (
            <p className="text-[11px] px-1 text-slate-500 dark:text-slate-400 leading-snug">
              {bufferNotice}
            </p>
          )}
        </aside>

        {/* CENTER COLUMN: Giant Interactive Chessboard (Viewport-fitted so nothing clips!) */}
        <div
          className="order-1 lg:order-2 flex flex-col items-center min-w-0 shrink-0"
          style={{ width: `${effectiveBoardSize}px`, maxWidth: '100%' }}
        >
          <ChessBoard
            fen={currentFen}
            orientation={orientation}
            palette={palette}
            boardSize={effectiveBoardSize}
            onBoardSizeChange={(next) => onUpdatePrefs({ boardSize: next })}
            showCoordinates={prefs.showCoordinates}
            interactive={interactiveBoard}
            lastMove={lastMove}
            hintMove={hintMove}
            wrongSquare={wrongSquare}
            correctSquare={correctSquare}
            onMove={onBoardMove}
            activeTurnOnly={isAnalysisMode ? currentTurnColor : puzzle?.playerColor}
          />

          {/* Compact board utility strip below the board */}
          <div className="mt-2.5 w-full flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-1.5" role="group" aria-label="Board color themes">
              {BOARD_PALETTES.map((pal) => {
                const active = prefs.boardColor === pal.key;
                return (
                  <button
                    key={pal.key}
                    type="button"
                    title={`Board color: ${pal.name}`}
                    aria-label={`Set board color to ${pal.name}`}
                    aria-pressed={active}
                    onClick={() => onUpdatePrefs({ boardColor: pal.key as BoardColorKey })}
                    className={`grid grid-cols-2 grid-rows-2 w-5 h-5 rounded-[2px] overflow-hidden transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      active ? 'ring-2 ring-blue-500 scale-110' : 'ring-1 ring-black/25 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <span style={{ backgroundColor: pal.light }} />
                    <span style={{ backgroundColor: pal.dark }} />
                    <span style={{ backgroundColor: pal.dark }} />
                    <span style={{ backgroundColor: pal.light }} />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 relative">
              <button
                type="button"
                onClick={onFlipBoard}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192b] hover:bg-slate-100 dark:hover:bg-[#18233b] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                title="Flip board orientation"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Flip
              </button>

              <button
                type="button"
                onClick={() => onUpdatePrefs({ soundEnabled: !prefs.soundEnabled })}
                aria-label={prefs.soundEnabled ? 'Mute sounds' : 'Unmute sounds'}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192b] hover:bg-slate-100 dark:hover:bg-[#18233b] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                {prefs.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                {prefs.soundEnabled ? 'Sound' : 'Muted'}
              </button>

              <button
                type="button"
                onClick={() => setShowSizePopover((v) => !v)}
                aria-expanded={showSizePopover}
                title={effectiveBoardSize < prefs.boardSize ? `Fitted to ${effectiveBoardSize}px (preferred ${prefs.boardSize}px)` : 'Adjust board size'}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192b] hover:bg-slate-100 dark:hover:bg-[#18233b] text-slate-700 dark:text-slate-200 transition-colors cursor-pointer tabular-nums"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                {effectiveBoardSize}px
              </button>

              {showSizePopover && (
                <div className="absolute right-0 bottom-9 z-30 w-56 p-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] shadow-xl">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-800 dark:text-slate-100 mb-2 tabular-nums">
                    <span>Board size</span>
                    <span className="font-mono">{prefs.boardSize}px</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Adjust board size"
                    min={380}
                    max={900}
                    step={10}
                    value={prefs.boardSize}
                    onChange={(e) => onUpdatePrefs({ boardSize: Number(e.target.value) })}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Auto-fits screen height so the full board stays visible.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Lichess-style Move Notation + Arrows + Feedback + Actions */}
        <aside
          aria-label="Move notation and puzzle actions"
          className="order-2 lg:order-3 w-full max-w-[520px] lg:max-w-none lg:w-[290px] xl:w-[320px] shrink-0 flex flex-col rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] overflow-hidden"
          style={viewport.w >= 1024 ? { height: `${effectiveBoardSize}px` } : undefined}
        >
          {/* Compact header bar */}
          <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#141f35] shrink-0">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-100">Move notation</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {isAnalysisMode && activeAnalysisNode
                  ? `${activeAnalysisNode.ply}/${activeLineLength} plies`
                  : `${activeMoveIndex + 1}/${displayedMoves.length} plies`}
              </span>
              {isAnalysisMode && (
                <span
                  data-testid="analysis-mode-label"
                  className="text-[11px] font-medium text-blue-600 dark:text-blue-400"
                >
                  Analysis
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenThemes}
              aria-label="Open themes and settings"
              title="Themes & Settings"
              className="p-1 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          {/* Scrollable Move Notation Table (with mainline + sublines during analysis) */}
          <div
            ref={notationScrollRef}
            className="flex-1 min-h-[180px] max-h-[320px] lg:max-h-none overflow-y-auto olympus-scroll"
          >
            <NotationPanel
              displayedMoves={displayedMoves}
              activeMoveIndex={activeMoveIndex}
              analysisTree={isAnalysisMode ? analysisTree : null}
              activeAnalysisNodeId={isAnalysisMode ? activeAnalysisNodeId : null}
              onNavigateMove={onNavigateMove}
              onNavigateNode={onNavigateNode}
              onDeleteVariation={onDeleteVariation}
            />
          </div>

          {/* Navigation Arrow Buttons (wired to keyboard Left/Right/Up/Down too) */}
          <div className="grid grid-cols-4 border-y border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1525] shrink-0">
            <button
              type="button"
              aria-label="First move"
              disabled={!canGoBack}
              onClick={() => {
                if (isAnalysisMode && analysisTree) onNavigateNode(analysisTree.root.id);
                else onNavigateMove(-1);
              }}
              className="py-2 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1a2742] disabled:opacity-35 transition-colors cursor-pointer"
            >
              <ChevronFirst className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Previous move"
              disabled={!canGoBack}
              onClick={() => {
                if (isAnalysisMode && analysisTree && activeAnalysisNodeId) {
                  onNavigateNode(getPrevNodeId(analysisTree, activeAnalysisNodeId));
                } else {
                  onNavigateMove(activeMoveIndex - 1);
                }
              }}
              className="py-2 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1a2742] disabled:opacity-35 border-l border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next move"
              disabled={!canGoForward}
              onClick={() => {
                if (isAnalysisMode && analysisTree && activeAnalysisNodeId) {
                  onNavigateNode(getNextNodeId(analysisTree, activeAnalysisNodeId));
                } else {
                  onNavigateMove(activeMoveIndex + 1);
                }
              }}
              className="py-2 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1a2742] disabled:opacity-35 border-l border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Last move"
              disabled={!canGoForward}
              onClick={() => {
                if (isAnalysisMode && analysisTree && activeAnalysisNodeId) {
                  onNavigateNode(getLineTipId(analysisTree, activeAnalysisNodeId));
                } else {
                  onNavigateMove(displayedMoves.length - 1);
                }
              }}
              className="py-2 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1a2742] disabled:opacity-35 border-l border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
            >
              <ChevronLast className="w-4 h-4" />
            </button>
          </div>

          {/* Copy PGN (entire game) & Copy FEN (exact current viewed position) */}
          <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0f1729] shrink-0 text-[11px] font-medium">
            <button
              type="button"
              disabled={!puzzle}
              onClick={() => void handleCopyPgn()}
              title="Copy full game PGN"
              className="py-1.5 px-2.5 flex items-center justify-center gap-1.5 text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#1a2742] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedKind === 'pgn' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">PGN copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy PGN</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyFen()}
              title={`Copy current FEN: ${currentFen}`}
              className="py-1.5 px-2.5 flex items-center justify-center gap-1.5 border-l border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#1a2742] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedKind === 'fen' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">FEN copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy FEN</span>
                </>
              )}
            </button>
          </div>

          {/* Feedback Status + Action Buttons pinned cleanly at bottom of right panel */}
          <div className="p-3.5 space-y-3 shrink-0 bg-white dark:bg-[#10182a]">
            {!isAnalysisMode && !isAtLiveTip && puzzle && (
              <button
                type="button"
                onClick={() => onNavigateMove(displayedMoves.length - 1)}
                className="w-full py-1.5 px-2.5 text-[11px] font-medium rounded border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/35 text-blue-700 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950/55 transition-colors cursor-pointer"
              >
                Viewing earlier move — return to current position
              </button>
            )}
            {isInVariation && analysisTree && (
              <button
                type="button"
                onClick={() => {
                  const main = getMainlineNodes(analysisTree);
                  if (main.length > 0) onNavigateNode(main[main.length - 1].id);
                }}
                className="w-full py-1.5 px-2.5 text-[11px] font-medium rounded border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/35 text-blue-700 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950/55 transition-colors cursor-pointer"
              >
                In subline — return to mainline
              </button>
            )}

            <div
              data-testid="puzzle-status"
              className={`rounded-md border px-3 py-2.5 flex items-start gap-2.5 transition-colors ${statusClasses[statusConfig.tone]}`}
            >
              <div className="mt-0.5 shrink-0">
                {statusConfig.tone === 'wrong' && <XCircle className="w-5 h-5 text-rose-500" />}
                {(statusConfig.tone === 'correct' || statusConfig.tone === 'solved') && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                )}
                {statusConfig.tone === 'failed' && <Eye className="w-5 h-5 text-amber-500" />}
                {(statusConfig.tone === 'turn' || statusConfig.tone === 'neutral') && (
                  <span
                    className={`block w-4 h-4 rounded-full border-2 mt-0.5 ${
                      puzzle?.playerColor === 'w'
                        ? 'bg-white border-slate-400'
                        : 'bg-slate-900 border-slate-400'
                    }`}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold flex items-center justify-between gap-2">
                  <span>{statusConfig.title}</span>
                  {isReplay && (
                    <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                      Replay
                    </span>
                  )}
                </div>
                <p className="text-xs mt-0.5 opacity-85 leading-snug">{statusConfig.subtitle}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!puzzle || isSolvedOrFailed || !hasSolutionHint}
                onClick={onHint}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#141f35] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1a2742] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
                Hint
              </button>
              <button
                type="button"
                disabled={!puzzle || isSolvedOrFailed}
                onClick={onShowSolution}
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-md border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#141f35] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1a2742] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
              >
                <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                Solution
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={onNextPuzzle}
                className={`inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  isSolvedOrFailed || !puzzle
                    ? 'bg-blue-600 hover:bg-blue-500 text-white border border-blue-500'
                    : 'border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#141f35] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1a2742]'
                }`}
              >
                {!puzzle && !isLoading ? 'Retry' : 'Next'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {!puzzle && !isLoading && prefs.activeTheme !== 'mix' && (
              <button
                type="button"
                onClick={onResetToMix}
                className="w-full py-1.5 px-2.5 text-[11px] font-medium rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#141f35] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1a2742] transition-colors cursor-pointer"
              >
                Switch to All Themes (Mix)
              </button>
            )}

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              {(status === 'wrong' || status === 'solved' || status === 'failed') ? (
                <button
                  type="button"
                  onClick={onRetryPuzzle}
                  className="hover:text-blue-600 dark:hover:text-blue-400 underline underline-offset-2 cursor-pointer"
                >
                  Retry puzzle
                </button>
              ) : (
                <span>Use ← / → arrow keys</span>
              )}
              <span>Home / End jump</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
