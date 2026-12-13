import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  ExternalLink,
  Eye,
  Flag,
  HelpCircle,
  History,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import {
  applyUserMove,
  applyUserTextMove,
  createActiveTacticState,
  formatThemeLabel,
  getDisplayedFen,
  getLastDisplayedMove,
  getLegalDestinationsFrom,
  giveUpTactic,
  isPromotionMove,
  prepareTactic,
} from './chess/engine';
import {
  LichessPuzzlePool,
  type PipelineStatus,
} from './chess/lichess';
import {
  playMoveSound,
  playSolvedSound,
  playStepCorrectSound,
  playWrongSound,
} from './chess/sound';
import {
  loadHistory,
  loadSettings,
  loadStats,
  saveHistory,
  saveSettings,
  saveStats,
} from './chess/storage';
import type {
  ActiveTacticState,
  AppSettings,
  Color,
  HistoryEntry,
  RawLichessPuzzle,
  StatsData,
} from './chess/types';
import { ChessBoard } from './components/ChessBoard';
import { HistoryView } from './components/HistoryView';
import { HowItWorks } from './components/HowItWorks';
import { MoveListTable } from './components/MoveListTable';
import { ThemesPanel } from './components/ThemesPanel';

type ViewMode = 'play' | 'help' | 'themes' | 'history';

const IS_STANDALONE_BUILD =
  typeof window !== 'undefined' &&
  Boolean((window as unknown as { __BLIND_TACTICS_STANDALONE__?: boolean }).__BLIND_TACTICS_STANDALONE__);

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [stats, setStats] = useState<StatsData>(() => loadStats());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [view, setView] = useState<ViewMode>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('view');
      if (p === 'help' || p === 'themes' || p === 'history') return p;
    }
    return 'play';
  });

  // Initialize Lichess puzzle pool once
  const poolRef = useRef<LichessPuzzlePool | null>(null);
  if (!poolRef.current) {
    poolRef.current = new LichessPuzzlePool({
      angle: settings.angle,
      difficulty: settings.difficulty,
      autoRotateAngles: settings.autoRotateAngles,
    });
  }

  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus>(() =>
    poolRef.current!.getStatus(),
  );

  // Instant 0ms starter puzzle (no blank loading spinner!)
  const [tacticState, setTacticState] = useState<ActiveTacticState>(() => {
    const initialRaw = poolRef.current!.getInstantStarterPuzzle();
    const prepared = prepareTactic(initialRaw, settings.hiddenPlies);
    return createActiveTacticState(prepared, stats.totalPlayed + 1);
  });

  const [orientation, setOrientation] = useState<Color>(
    () => (settings.flipByDefault ? (tacticState.tactic.playerColor === 'w' ? 'b' : 'w') : tacticState.tactic.playerColor),
  );
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: Color;
  } | null>(null);
  const [dismissedFeedback, setDismissedFeedback] = useState(false);

  // Hidden plies draft input (matching Listudy "Apply" + Enter workflow)
  const [pliesDraft, setPliesDraft] = useState<string>(String(settings.hiddenPlies));
  const [pliesAppliedNotice, setPliesAppliedNotice] = useState<string | null>(null);

  // Optional SAN / UCI blind move input
  const [textMove, setTextMove] = useState('');
  const [textMoveError, setTextMoveError] = useState<string | null>(null);
  const [isLoadingNext, setIsLoadingNext] = useState(false);
  const autoNextTimerRef = useRef<number | null>(null);
  // true = show frozen/last position; false = show live/current position
  const [showLastPosition, setShowLastPosition] = useState(true);

  // Sync Tailwind v4 class-based dark mode immediately
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  // Subscribe to Lichess pipeline status & silently prefetch a 50-puzzle batch on mount
  useEffect(() => {
    const pool = poolRef.current!;
    const unsub = pool.subscribe(setPipelineStatus);
    const kickoff = window.setTimeout(() => {
      void pool.ensureBuffer();
    }, 350);
    return () => {
      unsub();
      window.clearTimeout(kickoff);
    };
  }, []);

  // Keep orientation synced when a new tactic loads
  useEffect(() => {
    setOrientation(
      settings.flipByDefault
        ? tacticState.tactic.playerColor === 'w'
          ? 'b'
          : 'w'
        : tacticState.tactic.playerColor,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tacticState.tacticNumber, tacticState.tactic.id]);

  // Update body dataset state for accessibility & automated verification
  useEffect(() => {
    document.body.dataset.state =
      view !== 'play' ? view : tacticState.status;
  }, [view, tacticState.status]);

  // Clear auto-advance timer on unmount or tactic change
  useEffect(() => {
    return () => {
      if (autoNextTimerRef.current !== null) {
        window.clearTimeout(autoNextTimerRef.current);
      }
    };
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, ...patch };
      saveSettings(next);
      if (
        patch.angle !== undefined ||
        patch.difficulty !== undefined ||
        patch.autoRotateAngles !== undefined
      ) {
        poolRef.current?.configure({
          angle: next.angle,
          difficulty: next.difficulty,
          autoRotateAngles: next.autoRotateAngles,
        });
      }
      if (patch.hiddenPlies !== undefined) {
        setPliesDraft(String(patch.hiddenPlies));
      }
      return next;
    });
  }, []);

  const recordCompletion = useCallback(
    (finalState: ActiveTacticState) => {
      const isSolved = finalState.status === 'solved';
      setStats((prev) => {
        const nextStreak = isSolved ? prev.currentStreak + 1 : 0;
        const nextPerfect = isSolved && finalState.perfect ? prev.perfectStreak + 1 : 0;
        const next: StatsData = {
          totalPlayed: prev.totalPlayed + 1,
          solved: prev.solved + (isSolved ? 1 : 0),
          currentStreak: nextStreak,
          perfectStreak: nextPerfect,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
        };
        saveStats(next);
        return next;
      });

      const entry: HistoryEntry = {
        id: finalState.tactic.id,
        gameId: finalState.tactic.gameId,
        tacticNumber: finalState.tacticNumber,
        rating: finalState.tactic.rating,
        themes: finalState.tactic.themes,
        hiddenPlies: finalState.tactic.actualHiddenPlies,
        mistakes: finalState.mistakes,
        result: isSolved ? 'solved' : 'given_up',
        timestamp: Date.now(),
        raw: finalState.tactic.raw,
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 150);
        saveHistory(next);
        return next;
      });
    },
    [],
  );

  const loadSpecificPuzzle = useCallback(
    (raw: RawLichessPuzzle, customHiddenPlies?: number, incrementNumber = true) => {
      if (autoNextTimerRef.current !== null) {
        window.clearTimeout(autoNextTimerRef.current);
        autoNextTimerRef.current = null;
      }
      const plies = customHiddenPlies ?? settings.hiddenPlies;
      const prepared = prepareTactic(raw, plies);
      const nextNum = incrementNumber
        ? tacticState.tacticNumber + 1
        : tacticState.tacticNumber;
      setTacticState(createActiveTacticState(prepared, nextNum));
      setSelectedSquare(null);
      setPendingPromotion(null);
      setDismissedFeedback(false);
      setTextMove('');
      setTextMoveError(null);
      setShowLastPosition(true);
      setView('play');
    },
    [settings.hiddenPlies, tacticState.tacticNumber],
  );

  const loadNextTactic = useCallback(async () => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    setIsLoadingNext(true);
    try {
      const nextRaw = await poolRef.current!.getNextPuzzle();
      const prepared = prepareTactic(nextRaw, settings.hiddenPlies);
      setTacticState((prev) => createActiveTacticState(prepared, prev.tacticNumber + 1));
      setSelectedSquare(null);
      setPendingPromotion(null);
      setDismissedFeedback(false);
      setTextMove('');
      setTextMoveError(null);
      setShowLastPosition(true);
      setView('play');
    } finally {
      setIsLoadingNext(false);
    }
  }, [settings.hiddenPlies]);

  const handleToggleLastCurrent = useCallback(() => {
    if (tacticState.status === 'solving') {
      setShowLastPosition((prev) => !prev);
      setSelectedSquare(null);
      return;
    }
    // After solving / giving up, toggle jumps between frozen board (0) and final current position
    const atFrozen = tacticState.replayIndex === 0;
    const nextIdx = atFrozen ? tacticState.movesSinceFrozen.length : 0;
    setTacticState((s) => ({ ...s, replayIndex: nextIdx }));
    setShowLastPosition(!atFrozen);
  }, [tacticState.status, tacticState.replayIndex, tacticState.movesSinceFrozen.length]);

  // Global keyboard shortcuts: Enter (next tactic), F (flip), L (toggle last/current position)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (view !== 'play') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Enter' && tacticState.status !== 'solving') {
        e.preventDefault();
        void loadNextTactic();
      } else if (e.key === 'f' || e.key === 'F') {
        setOrientation((o) => (o === 'w' ? 'b' : 'w'));
      } else if (e.key === 'l' || e.key === 'L') {
        handleToggleLastCurrent();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, tacticState.status, loadNextTactic, handleToggleLastCurrent]);

  const commitMoveResult = useCallback(
    (from: string, to: string, promotion?: string) => {
      const result = applyUserMove(tacticState, from, to, promotion);
      if (result.outcome === 'illegal') return;

      setSelectedSquare(null);
      setPendingPromotion(null);
      setDismissedFeedback(false);
      setTextMoveError(null);
      setTacticState(result.nextState);

      if (result.outcome === 'wrong') {
        if (settings.soundEnabled) playWrongSound();
      } else if (result.outcome === 'correct_more') {
        if (settings.soundEnabled) playStepCorrectSound();
      } else if (result.outcome === 'solved') {
        if (settings.soundEnabled) playSolvedSound();
        setShowLastPosition(false);
        recordCompletion(result.nextState);
        if (settings.autoNextOnSolve) {
          autoNextTimerRef.current = window.setTimeout(() => {
            void loadNextTactic();
          }, 2600);
        }
      }
    },
    [tacticState, settings.soundEnabled, settings.autoNextOnSolve, recordCompletion, loadNextTactic],
  );

  const handleSquareClick = useCallback(
    (square: string) => {
      if (tacticState.status !== 'solving') return;
      if (pendingPromotion) return;

      if (!selectedSquare) {
        setSelectedSquare(square);
        return;
      }

      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }

      // Check if clicking a legal move target from the selected square on the ACTUAL hidden board
      const legalFromSelected = getLegalDestinationsFrom(tacticState.currentFen, selectedSquare);
      if (legalFromSelected.includes(square)) {
        if (isPromotionMove(tacticState.currentFen, selectedSquare, square)) {
          setPendingPromotion({
            from: selectedSquare,
            to: square,
            color: tacticState.tactic.playerColor,
          });
          return;
        }
        commitMoveResult(selectedSquare, square);
        return;
      }

      // Otherwise treat the newly clicked square as the new source square (like Listudy)
      setSelectedSquare(square);
    },
    [tacticState, selectedSquare, pendingPromotion, commitMoveResult],
  );

  const handleTextMoveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textMove.trim() || tacticState.status !== 'solving') return;

    const result = applyUserTextMove(tacticState, textMove);
    if (result.outcome === 'illegal') {
      setTextMoveError(`"${textMove.trim()}" is not a legal move in the current hidden position.`);
      return;
    }

    setTextMove('');
    setTextMoveError(null);
    setSelectedSquare(null);
    setDismissedFeedback(false);
    setTacticState(result.nextState);

    if (result.outcome === 'wrong') {
      if (settings.soundEnabled) playWrongSound();
    } else if (result.outcome === 'correct_more') {
      if (settings.soundEnabled) playStepCorrectSound();
    } else if (result.outcome === 'solved') {
      if (settings.soundEnabled) playSolvedSound();
      setShowLastPosition(false);
      recordCompletion(result.nextState);
      if (settings.autoNextOnSolve) {
        autoNextTimerRef.current = window.setTimeout(() => {
          void loadNextTactic();
        }, 2600);
      }
    }
  };

  const handleGiveUp = () => {
    if (tacticState.status !== 'solving') return;
    const revealed = giveUpTactic(tacticState);
    setTacticState(revealed);
    setSelectedSquare(null);
    setDismissedFeedback(false);
    setShowLastPosition(false);
    if (settings.soundEnabled) playMoveSound(false);
    recordCompletion(revealed);
  };

  const handleRetryCurrent = () => {
    loadSpecificPuzzle(tacticState.tactic.raw, tacticState.tactic.actualHiddenPlies, false);
  };

  const handleApplyPlies = (e?: React.FormEvent, applyImmediately = false) => {
    e?.preventDefault();
    const parsed = Number(pliesDraft);
    const nextPlies = Number.isFinite(parsed)
      ? Math.max(0, Math.min(20, Math.floor(parsed)))
      : settings.hiddenPlies;
    setPliesDraft(String(nextPlies));
    updateSettings({ hiddenPlies: nextPlies });
    if (applyImmediately) {
      loadSpecificPuzzle(tacticState.tactic.raw, nextPlies, false);
      setPliesAppliedNotice(`Applied ${nextPlies} ${nextPlies === 1 ? 'ply' : 'plies'} to this tactic.`);
    } else {
      setPliesAppliedNotice(`Saved: ${nextPlies} ${nextPlies === 1 ? 'ply' : 'plies'} (applies next tactic).`);
    }
    window.setTimeout(() => {
      setPliesAppliedNotice((curr) =>
        curr && curr.includes(String(nextPlies)) ? null : curr,
      );
    }, 3500);
  };

  const handleLoadDaily = async () => {
    setIsLoadingNext(true);
    try {
      const daily = await poolRef.current!.fetchDailyPuzzle();
      if (daily) {
        loadSpecificPuzzle(daily, settings.hiddenPlies, true);
      }
    } finally {
      setIsLoadingNext(false);
    }
  };

  const handleDownloadStandalone = () => {
    if (IS_STANDALONE_BUILD) {
      const blob = new Blob([document.documentElement.outerHTML], {
        type: 'text/html;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'olympus-blind-tactics.html';
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const a = document.createElement('a');
    a.href = '/olympus-blind-tactics.html';
    a.download = 'olympus-blind-tactics.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const boardViewMode: 'last' | 'current' = showLastPosition ? 'last' : 'current';
  const isShowingLastPosition =
    tacticState.status === 'solving'
      ? showLastPosition
      : tacticState.replayIndex === 0;

  const displayedFen = useMemo(
    () => getDisplayedFen(tacticState, boardViewMode),
    [tacticState, boardViewMode],
  );
  const lastMoveHighlight = useMemo(
    () => getLastDisplayedMove(tacticState, boardViewMode),
    [tacticState, boardViewMode],
  );
  const legalTargets = useMemo(() => {
    if (tacticState.status !== 'solving') return [];
    if (!selectedSquare) return [];
    if (settings.hideLegalCircles) return [];
    return getLegalDestinationsFrom(tacticState.currentFen, selectedSquare);
  }, [tacticState.status, tacticState.currentFen, selectedSquare, settings.hideLegalCircles]);

  const playerSideWord = tacticState.tactic.playerColor === 'w' ? 'White' : 'Black';
  const showFeedback = tacticState.feedback.kind !== 'none' && !dismissedFeedback;

  const feedbackClasses =
    tacticState.feedback.kind === 'correct_more'
      ? 'bg-[#D6ECFA] border-[#93C5FD] text-[#1E3A5F] dark:bg-sky-950/70 dark:border-sky-700 dark:text-sky-100'
      : tacticState.feedback.kind === 'solved'
        ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D] dark:bg-emerald-950/70 dark:border-emerald-700 dark:text-emerald-100'
        : tacticState.feedback.kind === 'wrong'
          ? 'bg-[#FFE4E6] border-[#FDA4AF] text-[#881337] dark:bg-rose-950/70 dark:border-rose-700 dark:text-rose-100'
          : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#1E293B] dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100';

  const pliesDraftNum = Math.max(0, Math.min(20, Number(pliesDraft) || 0));
  const fullMovesLabel =
    pliesDraftNum === 0
      ? '0 plies = live position'
      : pliesDraftNum % 2 === 0
        ? `${pliesDraftNum} plies = ${pliesDraftNum / 2} full ${pliesDraftNum / 2 === 1 ? 'move' : 'moves'}`
        : `${pliesDraftNum} plies = ${(pliesDraftNum / 2).toFixed(1)} full moves`;

  const currentReplayLabel =
    tacticState.replayIndex === 0
      ? 'Frozen board'
      : tacticState.replayIndex === tacticState.movesSinceFrozen.length
        ? 'Final position'
        : `After ${tacticState.movesSinceFrozen[tacticState.replayIndex - 1]?.san ?? ''}`;

  const topThemes = tacticState.tactic.themes.slice(0, 3).map(formatThemeLabel);

  return (
    <div className="min-h-screen bg-white dark:bg-slate-900 text-[#1f2933] dark:text-slate-100 flex flex-col transition-colors duration-150">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-2 sm:gap-6 px-3 sm:px-6">
          <button
            type="button"
            onClick={() => setView('play')}
            className="font-mono text-[13px] sm:text-base lg:text-[17px] font-bold tracking-[0.02em] text-[#2f363d] dark:text-slate-100 hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            <span className="md:hidden">Olympus</span>
            <span className="hidden md:inline">Olympus Blind Tactics</span>
          </button>

          <nav
            className="flex items-center gap-2.5 sm:gap-6 text-[11px] sm:text-[13px] font-semibold tracking-[0.02em] sm:tracking-[0.04em] uppercase text-slate-600 dark:text-slate-300"
            aria-label="Main navigation"
          >
            {([
              ['play', 'Play', 'Play'],
              ['help', 'Guide', 'How it works'],
              ['themes', 'Themes', 'Themes'],
              ['history', 'History', 'History'],
            ] as const).map(([key, mobileLabel, desktopLabel]) => (
              <button
                key={key}
                type="button"
                onClick={() => setView(key)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  view === key
                    ? 'border-[#1D4ED8] dark:border-blue-400 text-slate-900 dark:text-white'
                    : 'border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="sm:hidden">{mobileLabel}</span>
                <span className="hidden sm:inline">{desktopLabel}</span>
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
              }
              aria-label={
                settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              title={
                settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadStandalone}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-[4px] bg-[#1D4ED8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              title="Download a single self-contained HTML file with embedded SVG pieces"
            >
              <Download className="w-3.5 h-3.5" />
              Download HTML
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {view === 'help' && <HowItWorks onPlayNow={() => setView('play')} />}

        {view === 'themes' && (
          <ThemesPanel
            settings={settings}
            status={pipelineStatus}
            onUpdateSettings={updateSettings}
            onFetchFreshBatch={() => {
              void poolRef.current!.forceRefreshNow();
            }}
            onLoadDaily={() => {
              void handleLoadDaily();
            }}
            onResetSeen={() => {
              poolRef.current!.resetSeenHistory();
            }}
            onBackToPlay={() => setView('play')}
          />
        )}

        {view === 'history' && (
          <HistoryView
            history={history}
            stats={stats}
            onReplay={(raw, hiddenPlies) => loadSpecificPuzzle(raw, hiddenPlies, true)}
            onBackToPlay={() => setView('play')}
          />
        )}

        {view === 'play' && (
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-5 sm:py-8">
            <div className="flex flex-col lg:flex-row items-start justify-center gap-8 lg:gap-12">
              {/* LEFT: Big Resizable Chessboard + Replay / Resize Strip */}
              <div className="w-full lg:w-auto flex flex-col items-center lg:items-start gap-3">
                <ChessBoard
                  fen={displayedFen}
                  orientation={orientation}
                  sizePx={settings.boardSize}
                  selectedSquare={selectedSquare}
                  legalTargets={legalTargets}
                  lastMove={lastMoveHighlight}
                  showCoordinates={settings.showCoordinates}
                  interactive={tacticState.status === 'solving'}
                  resizable={tacticState.status === 'solving'}
                  onResize={(nextSize) => updateSettings({ boardSize: nextSize })}
                  onSquareClick={handleSquareClick}
                  pendingPromotion={pendingPromotion}
                  onPromotionChoice={(piece) => {
                    if (pendingPromotion) {
                      commitMoveResult(pendingPromotion.from, pendingPromotion.to, piece);
                    }
                  }}
                  onCancelPromotion={() => setPendingPromotion(null)}
                  ariaLabel={
                    isShowingLastPosition
                      ? 'Last (frozen) blind tactics chessboard'
                      : 'Current position chessboard'
                  }
                />

                {/* Replay scrubber shown once solved or given up */}
                {tacticState.status !== 'solving' && tacticState.movesSinceFrozen.length > 0 && (
                  <div
                    className="w-full rounded-[4px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                    style={{ maxWidth: `${settings.boardSize}px` }}
                  >
                    <div className="flex items-center gap-1 text-slate-700 dark:text-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          setTacticState((s) => ({ ...s, replayIndex: 0 }));
                          setShowLastPosition(true);
                        }}
                        disabled={tacticState.replayIndex === 0}
                        aria-label="Jump to frozen board"
                        className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35"
                      >
                        <ChevronsLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTacticState((s) => {
                            const nextIdx = Math.max(0, s.replayIndex - 1);
                            setShowLastPosition(nextIdx === 0);
                            return { ...s, replayIndex: nextIdx };
                          })
                        }
                        disabled={tacticState.replayIndex === 0}
                        aria-label="Previous move"
                        className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setTacticState((s) => {
                            const nextIdx = Math.min(s.movesSinceFrozen.length, s.replayIndex + 1);
                            setShowLastPosition(nextIdx === 0);
                            return { ...s, replayIndex: nextIdx };
                          })
                        }
                        disabled={tacticState.replayIndex === tacticState.movesSinceFrozen.length}
                        aria-label="Next move"
                        className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTacticState((s) => ({
                            ...s,
                            replayIndex: s.movesSinceFrozen.length,
                          }));
                          setShowLastPosition(false);
                        }}
                        disabled={tacticState.replayIndex === tacticState.movesSinceFrozen.length}
                        aria-label="Jump to final position"
                        className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35"
                      >
                        <ChevronsRight className="w-4 h-4" />
                      </button>
                    </div>

                    <input
                      type="range"
                      min={0}
                      max={tacticState.movesSinceFrozen.length}
                      value={tacticState.replayIndex}
                      onChange={(e) => {
                        const nextIdx = Number(e.target.value);
                        setTacticState((s) => ({ ...s, replayIndex: nextIdx }));
                        setShowLastPosition(nextIdx === 0);
                      }}
                      aria-label="Replay moves from frozen board to final position"
                      className="board-slider flex-1 min-w-[100px]"
                    />

                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      {currentReplayLabel} ({tacticState.replayIndex}/{tacticState.movesSinceFrozen.length})
                    </span>
                  </div>
                )}

                {/* Compact Board Size Control */}
                <div
                  className="w-full flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 pt-0.5 sm:pr-7"
                  style={{ maxWidth: `${settings.boardSize}px` }}
                >
                  <label htmlFor="board-size-slider" className="whitespace-nowrap font-medium">
                    Board size
                  </label>
                  <input
                    id="board-size-slider"
                    type="range"
                    min={320}
                    max={820}
                    step={10}
                    value={settings.boardSize}
                    onChange={(e) => updateSettings({ boardSize: Number(e.target.value) })}
                    className="board-slider flex-1"
                  />
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 w-[44px] text-right">
                    {settings.boardSize}px
                  </span>
                </div>
              </div>

              {/* RIGHT: Tactic Panel */}
              <aside className="w-full lg:w-[340px] xl:w-[380px] shrink-0 space-y-5">
                <div className="space-y-1.5">
                  <h1 className="text-4xl sm:text-[42px] font-normal leading-[1.08] tracking-tight text-[#333c44] dark:text-slate-100 tabular-nums">
                    Blind Tactic
                    <br />
                    {tacticState.tacticNumber}
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="tabular-nums">Rating {tacticState.tactic.rating}</span>
                    {topThemes.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{topThemes.join(' · ')}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <a
                      href={`https://lichess.org/training/${tacticState.tactic.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-0.5 font-mono text-[#0284C7] dark:text-sky-400 hover:underline"
                    >
                      #{tacticState.tactic.id}
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </div>
                </div>

                {/* Status / Feedback banner */}
                {showFeedback && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`relative rounded-[2px] border px-3.5 py-3 pr-8 text-[14px] leading-snug ${feedbackClasses}`}
                  >
                    <button
                      type="button"
                      onClick={() => setDismissedFeedback(true)}
                      aria-label="Dismiss message"
                      className="absolute top-2 right-2 p-0.5 opacity-60 hover:opacity-100"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <p>{tacticState.feedback.message}</p>
                  </div>
                )}

                {/* Hidden Moves Played Table (two-column figurine notation) */}
                <div className="space-y-2.5 text-[15px] leading-relaxed text-[#374151] dark:text-slate-300">
                  {tacticState.movesSinceFrozen.length > 0 ? (
                    <>
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        In this position the following moves were played:
                      </p>
                      <MoveListTable
                        moves={tacticState.movesSinceFrozen}
                        activePlyIndex={
                          tacticState.status !== 'solving' ? tacticState.replayIndex : undefined
                        }
                        onSelectPly={
                          tacticState.status !== 'solving'
                            ? (plyIdx) => {
                                setTacticState((s) => ({ ...s, replayIndex: plyIdx }));
                                setShowLastPosition(plyIdx === 0);
                              }
                            : undefined
                        }
                      />
                    </>
                  ) : (
                    <p className="text-slate-600 dark:text-slate-400">
                      No moves are hidden — the starting position is shown directly.
                    </p>
                  )}

                  <p className="font-medium text-[#1f2933] dark:text-slate-100">
                    {tacticState.status === 'solving'
                      ? `${playerSideWord} to play and win.`
                      : tacticState.status === 'solved'
                        ? `Solved (${playerSideWord} wins).`
                        : `Solution revealed (${playerSideWord} to win).`}
                  </p>
                </div>

                {/* Last Position / Current Position Toggle Button */}
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={handleToggleLastCurrent}
                    aria-pressed={isShowingLastPosition}
                    data-testid="toggle-position-view"
                    className={`w-full flex items-center justify-between gap-3 rounded-[4px] border px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      isShowingLastPosition
                        ? 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700'
                        : 'border-[#1D4ED8] dark:border-blue-500 bg-[#EFF6FF] dark:bg-blue-950/60 text-[#1E3A8A] dark:text-blue-100 hover:bg-[#DBEAFE] dark:hover:bg-blue-900/60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      {isShowingLastPosition ? (
                        <History className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                      {isShowingLastPosition ? 'Last position (ON)' : 'Current position'}
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isShowingLastPosition
                          ? 'text-slate-500 dark:text-slate-400'
                          : 'text-[#1D4ED8] dark:text-blue-300'
                      }`}
                    >
                      {isShowingLastPosition ? 'Switch to current' : 'Switch to last'}
                    </span>
                  </button>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isShowingLastPosition
                      ? 'Showing frozen last position. Toggle off to view the current position (L).'
                      : 'Showing live current position with latest move highlighted. Toggle on for last position (L).'}
                  </p>
                </div>

                {/* Primary Next CTA once solved or given up */}
                {tacticState.status !== 'solving' && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void loadNextTactic()}
                      disabled={isLoadingNext}
                      className="inline-flex items-center gap-2 rounded-[4px] bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-60 transition-colors whitespace-nowrap"
                    >
                      {isLoadingNext ? 'Loading...' : 'Next tactic'}
                    </button>
                    <button
                      type="button"
                      onClick={handleRetryCurrent}
                      className="inline-flex items-center gap-1.5 rounded-[4px] border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Replay
                    </button>
                  </div>
                )}

                {/* Optional blindfold algebraic move input */}
                {tacticState.status === 'solving' && (
                  <form onSubmit={handleTextMoveSubmit} className="space-y-1.5">
                    <label
                      htmlFor="blind-move-input"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                    >
                      Click squares on the board or type a move (SAN/UCI)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="blind-move-input"
                        type="text"
                        value={textMove}
                        onChange={(e) => {
                          setTextMove(e.target.value);
                          if (textMoveError) setTextMoveError(null);
                        }}
                        placeholder="e.g. Nf3 or e2e4"
                        autoComplete="off"
                        spellCheck={false}
                        className="flex-1 rounded-[3px] border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#1D4ED8] dark:focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-[#1D4ED8] dark:focus:ring-blue-400"
                      />
                      <button
                        type="submit"
                        className="rounded-[3px] border border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
                      >
                        Play
                      </button>
                    </div>
                    {textMoveError && (
                      <p className="text-xs text-rose-700 dark:text-rose-400">{textMoveError}</p>
                    )}
                  </form>
                )}

                {/* Action links */}
                <div className="flex flex-col items-start gap-2 text-[14px]">
                  <button
                    type="button"
                    onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                    className="inline-flex items-center gap-2 text-[#0284C7] dark:text-sky-400 hover:underline"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Flip board
                  </button>

                  {tacticState.status === 'solving' && (
                    <>
                      <button
                        type="button"
                        onClick={handleGiveUp}
                        className="inline-flex items-center gap-2 text-[#0284C7] dark:text-sky-400 hover:underline"
                      >
                        <Flag className="w-3.5 h-3.5" />
                        Give up
                      </button>
                      <button
                        type="button"
                        onClick={() => void loadNextTactic()}
                        className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:underline text-xs pt-0.5"
                      >
                        Skip to next tactic
                      </button>
                    </>
                  )}
                </div>

                {/* Divider + Hidden plies selector */}
                <div className="border-t border-slate-200 dark:border-slate-800 pt-5 space-y-2.5">
                  <form onSubmit={(e) => handleApplyPlies(e, false)} className="space-y-2">
                    <label
                      htmlFor="hidden-plies-input"
                      className="block text-[14px] font-bold leading-snug text-[#2f363d] dark:text-slate-100"
                    >
                      How many plies should be hidden? (Updates next Tactic)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="hidden-plies-input"
                        type="number"
                        min={0}
                        max={20}
                        step={1}
                        value={pliesDraft}
                        onChange={(e) => setPliesDraft(e.target.value)}
                        className="w-28 rounded-[3px] border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:border-[#1D4ED8] dark:focus:border-blue-400 focus:outline-none focus:ring-1 focus:ring-[#1D4ED8] dark:focus:ring-blue-400"
                      />
                      <button
                        type="submit"
                        className="rounded-[3px] bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
                      >
                        Apply
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="tabular-nums">{fullMovesLabel}</span>
                      <button
                        type="button"
                        onClick={() => handleApplyPlies(undefined, true)}
                        className="text-[#0284C7] dark:text-sky-400 hover:underline"
                      >
                        Apply to this tactic now
                      </button>
                    </div>
                    {pliesAppliedNotice && (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400" role="status">
                        {pliesAppliedNotice}
                      </p>
                    )}
                  </form>

                  <div className="pt-1 flex flex-col items-start gap-2">
                    <button
                      type="button"
                      onClick={() => setView('help')}
                      className="inline-flex items-center gap-1.5 text-[14px] text-[#0284C7] dark:text-sky-400 underline decoration-[#0284C7]/60 dark:decoration-sky-400/60 hover:decoration-[#0284C7] dark:hover:decoration-sky-400"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      [Help] How blind tactics work.
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadStandalone}
                      className="sm:hidden inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline pt-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download standalone HTML file
                    </button>
                  </div>
                </div>

                {/* Quiet unboxed session & buffer summary */}
                <div className="border-t border-slate-100 dark:border-slate-800 pt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>Solved {stats.solved}</span>
                  <span aria-hidden="true">·</span>
                  <span>Streak {stats.currentStreak}</span>
                  <span aria-hidden="true">·</span>
                  <span>{pipelineStatus.queueSize} ready in buffer</span>
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
