import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  BarChart3,
  Calendar,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Infinity as InfinityIcon,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Square,
  Timer,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { BOARD_PALETTES, BOARD_PALETTE_MAP } from '../data/catalog';
import {
  BoardColorKey,
  PreparedPuzzle,
  RawPuzzle,
  RushAttempt,
  RushModeKey,
  RushRunRecord,
  UserPreferences,
} from '../types/chess';
import { preparePuzzle } from '../utils/puzzleEngine';
import {
  RUSH_MODES,
  computeRushStats,
  formatDurationCompact,
  formatRushClock,
  getRushDifficultyForScore,
  getRushMode,
  getRushTargetRating,
  pickNextRushPuzzle,
} from '../utils/puzzleRush';
import {
  getMoveSoundEffectFromMove,
  getMoveSoundEffectFromSan,
  playChessSound,
  warmUpMoveSounds,
} from '../utils/sound';
import { ChessBoard } from './ChessBoard';

type RushPhase = 'setup' | 'playing' | 'finished';
type SetupSubTab = 'play' | 'stats';

interface PuzzleRushViewProps {
  prefs: UserPreferences;
  buffer: RawPuzzle[];
  seenIds: Set<string>;
  unseenCount: number;
  isFetchingBatch: boolean;
  rushHistory: RushRunRecord[];
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onMarkSeen: (puzzleId: string) => void;
  onFetchBatch: (difficulty: UserPreferences['difficulty'], nb?: number) => Promise<RawPuzzle[]>;
  onRecordRun: (run: RushRunRecord) => void;
  onOpenNormalPlay: () => void;
}

const START_FEN = new Chess().fen();

function ModeIcon({ modeKey, className = 'w-4 h-4' }: { modeKey: RushModeKey; className?: string }) {
  if (modeKey === 'survival') return <InfinityIcon className={className} />;
  if (modeKey === '1m' || modeKey === '2m' || modeKey === '3m') return <Zap className={className} />;
  return <Timer className={className} />;
}

export const PuzzleRushView: React.FC<PuzzleRushViewProps> = ({
  prefs,
  buffer,
  seenIds,
  unseenCount,
  isFetchingBatch,
  rushHistory,
  onUpdatePrefs,
  onMarkSeen,
  onFetchBatch,
  onRecordRun,
  onOpenNormalPlay,
}) => {
  const [phase, setPhase] = useState<RushPhase>('setup');
  const [setupSubTab, setSetupSubTab] = useState<SetupSubTab>('play');
  const [selectedMode, setSelectedMode] = useState<RushModeKey>('3m');
  const [showSizePopover, setShowSizePopover] = useState(false);

  // Live run state
  const [puzzle, setPuzzle] = useState<PreparedPuzzle | null>(null);
  const [currentFen, setCurrentFen] = useState<string>(START_FEN);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [solutionStep, setSolutionStep] = useState<number>(0);
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const [wrongSquare, setWrongSquare] = useState<string | null>(null);
  const [correctSquare, setCorrectSquare] = useState<string | null>(null);
  const [hintMove, setHintMove] = useState<{ from: string; to: string } | null>(null);

  const [score, setScore] = useState<number>(0);
  const [wrongCount, setWrongCount] = useState<number>(0);
  const [attempts, setAttempts] = useState<RushAttempt[]>([]);
  const [timeLeftSec, setTimeLeftSec] = useState<number | null>(180);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [endReason, setEndReason] = useState<'strikes' | 'time' | 'quit'>('time');
  const [outOfPuzzlesNotice, setOutOfPuzzlesNotice] = useState<string | null>(null);

  // Review state on finished screen
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);
  const [reviewShowSolution, setReviewShowSolution] = useState<boolean>(false);
  const [reviewPly, setReviewPly] = useState<number>(-1);
  const [isPlayingSolution, setIsPlayingSolution] = useState<boolean>(false);

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Refs for timer/timeout safety without stale closures
  const phaseRef = useRef<RushPhase>(phase);
  const modeRef = useRef<RushModeKey>(selectedMode);
  const scoreRef = useRef<number>(0);
  const wrongCountRef = useRef<number>(0);
  const attemptsRef = useRef<RushAttempt[]>([]);
  const elapsedRef = useRef<number>(0);
  const timeLeftRef = useRef<number | null>(180);
  const finishedOnceRef = useRef<boolean>(false);
  const bufferRef = useRef<RawPuzzle[]>(buffer);
  const seenRef = useRef<Set<string>>(seenIds);
  const actionTimerRef = useRef<number | null>(null);
  const prefetchInFlightRef = useRef<boolean>(false);
  const prefetchedDiffsRef = useRef<Set<string>>(new Set());
  const lastPuzzleRatingRef = useRef<number | undefined>(undefined);
  const lastOutcomeCorrectRef = useRef<boolean>(true);
  const tilesScrollRef = useRef<HTMLDivElement>(null);
  const reviewPlaybackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  useEffect(() => {
    bufferRef.current = buffer;
  }, [buffer]);
  useEffect(() => {
    seenRef.current = seenIds;
  }, [seenIds]);

  const clearActionTimer = useCallback(() => {
    if (actionTimerRef.current !== null) {
      window.clearTimeout(actionTimerRef.current);
      actionTimerRef.current = null;
    }
  }, []);

  const stopReviewPlayback = useCallback(() => {
    if (reviewPlaybackTimerRef.current !== null) {
      window.clearTimeout(reviewPlaybackTimerRef.current);
      reviewPlaybackTimerRef.current = null;
    }
    setIsPlayingSolution(false);
  }, []);

  useEffect(() => () => {
    clearActionTimer();
    stopReviewPlayback();
  }, [clearActionTimer, stopReviewPlayback]);

  const rushStats = useMemo(() => computeRushStats(rushHistory), [rushHistory]);
  const modeConfig = useMemo(() => getRushMode(selectedMode), [selectedMode]);
  const palette = BOARD_PALETTE_MAP[prefs.boardColor] || BOARD_PALETTES[0];

  const effectiveBoardSize = useMemo(() => {
    if (viewport.w < 1024) {
      const maxMobileW = Math.max(280, viewport.w - 24);
      const maxMobileH = Math.max(280, viewport.h - 170);
      return Math.round(Math.min(prefs.boardSize, maxMobileW, maxMobileH));
    }
    // 2-column layout: board + right panel (360-400px) + padding/gaps
    const sideAllowance = viewport.w >= 1280 ? 480 : 420;
    const maxDesktopW = Math.max(380, Math.min(920, viewport.w - sideAllowance));
    const maxDesktopH = Math.max(380, viewport.h - 134);
    return Math.round(Math.min(prefs.boardSize, maxDesktopW, maxDesktopH));
  }, [prefs.boardSize, viewport.h, viewport.w]);

  const maybePrefetchMore = useCallback(
    async (currentScore: number, force = false): Promise<RawPuzzle[]> => {
      const diff = getRushDifficultyForScore(currentScore);
      const target = getRushTargetRating(currentScore);
      const unseenInBand = bufferRef.current.filter(
        (p) => !seenRef.current.has(p.id) && Math.abs(p.rating - target) <= 350
      ).length;
      if (!force && (unseenInBand >= 8 || prefetchInFlightRef.current || prefetchedDiffsRef.current.has(diff))) {
        return [];
      }
      prefetchInFlightRef.current = true;
      prefetchedDiffsRef.current.add(diff);
      try {
        return await onFetchBatch(diff, 50);
      } finally {
        prefetchInFlightRef.current = false;
      }
    },
    [onFetchBatch]
  );

  // Warm up MP3 move sounds and ensure opening 'easiest' Rush puzzles are pre-fetched on mount
  useEffect(() => {
    warmUpMoveSounds();
    void maybePrefetchMore(0);
  }, [maybePrefetchMore]);

  const finishRun = useCallback(
    (reason: 'strikes' | 'time' | 'quit') => {
      if (finishedOnceRef.current) return;
      finishedOnceRef.current = true;
      clearActionTimer();

      const activeMode = getRushMode(modeRef.current);
      const runRecord: RushRunRecord = {
        id: `rush_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        mode: activeMode.key,
        score: scoreRef.current,
        wrongCount: wrongCountRef.current,
        totalAttempted: attemptsRef.current.length,
        durationUsedSec: elapsedRef.current,
        timeRemainingSec: activeMode.durationSec === null ? null : Math.max(0, timeLeftRef.current ?? 0),
        endReason: reason,
        attempts: [...attemptsRef.current],
        timestamp: Date.now(),
      };

      setEndReason(reason);
      setIsTransitioning(false);
      setPhase('finished');
      phaseRef.current = 'finished';
      setReviewIndex(runRecord.attempts.length > 0 ? runRecord.attempts.length - 1 : null);
      setReviewShowSolution(false);
      setReviewPly(-1);
      stopReviewPlayback();

      if (reason === 'time') {
        playChessSound('wrong', prefs.soundEnabled);
      }
      onRecordRun(runRecord);
    },
    [clearActionTimer, onRecordRun, prefs.soundEnabled, stopReviewPlayback]
  );

  const loadNextRushPuzzle = useCallback(
    async (nextScore: number) => {
      if (phaseRef.current !== 'playing') return;

      // Try unseen buffer first using monotonic progressive rating selection (never repeats!)
      let raw = pickNextRushPuzzle(
        bufferRef.current,
        seenRef.current,
        nextScore,
        lastPuzzleRatingRef.current,
        lastOutcomeCorrectRef.current
      );
      let prep = raw ? preparePuzzle(raw) : null;

      // Discard unparseable raw puzzles cleanly without repeating
      let guard = 0;
      while (raw && !prep && guard < 10) {
        onMarkSeen(raw.id);
        seenRef.current.add(raw.id);
        raw = pickNextRushPuzzle(
          bufferRef.current,
          seenRef.current,
          nextScore,
          lastPuzzleRatingRef.current,
          lastOutcomeCorrectRef.current
        );
        prep = raw ? preparePuzzle(raw) : null;
        guard++;
      }

      // If dry, fetch a fresh batch directly from Lichess Open DB
      if (!prep) {
        setOutOfPuzzlesNotice('Fetching fresh non-repeating puzzles...');
        const fetched = await maybePrefetchMore(nextScore, true);
        if (phaseRef.current !== 'playing') return;
        const combined = [...fetched, ...bufferRef.current];
        raw = pickNextRushPuzzle(
          combined,
          seenRef.current,
          nextScore,
          lastPuzzleRatingRef.current,
          lastOutcomeCorrectRef.current
        );
        prep = raw ? preparePuzzle(raw) : null;
      }

      if (phaseRef.current !== 'playing') return;

      if (!prep || !raw) {
        setOutOfPuzzlesNotice('No unseen puzzles available right now (offline or rate-limited).');
        setPuzzle(null);
        return;
      }

      // Immediately mark seen in shared set so neither Play nor future Rush runs ever repeat it
      onMarkSeen(raw.id);
      seenRef.current.add(raw.id);
      lastPuzzleRatingRef.current = prep.rating;

      setOutOfPuzzlesNotice(null);
      setPuzzle(prep);
      setCurrentFen(prep.puzzleFen);
      setLastMove(prep.triggerMove ? { from: prep.triggerMove.from, to: prep.triggerMove.to } : null);
      setOrientation(prep.playerColor);
      setSolutionStep(0);
      setWrongSquare(null);
      setCorrectSquare(null);
      setHintMove(null);
      setIsTransitioning(false);

      // Keep upcoming difficulty bands topped up smoothly in background
      void maybePrefetchMore(nextScore + 4);
    },
    [maybePrefetchMore, onMarkSeen]
  );

  const startRush = useCallback(
    (modeKey: RushModeKey) => {
      clearActionTimer();
      stopReviewPlayback();
      warmUpMoveSounds();
      const cfg = getRushMode(modeKey);
      setSelectedMode(modeKey);
      modeRef.current = modeKey;

      finishedOnceRef.current = false;
      scoreRef.current = 0;
      wrongCountRef.current = 0;
      attemptsRef.current = [];
      elapsedRef.current = 0;
      timeLeftRef.current = cfg.durationSec;
      lastPuzzleRatingRef.current = undefined;
      lastOutcomeCorrectRef.current = true;
      prefetchedDiffsRef.current.clear();

      setScore(0);
      setWrongCount(0);
      setAttempts([]);
      setElapsedSec(0);
      setTimeLeftSec(cfg.durationSec);
      setReviewIndex(null);
      setReviewShowSolution(false);
      setReviewPly(-1);
      setPhase('playing');
      phaseRef.current = 'playing';

      void loadNextRushPuzzle(0);
    },
    [clearActionTimer, loadNextRushPuzzle, stopReviewPlayback]
  );

  // Countdown / elapsed clock
  useEffect(() => {
    if (phase !== 'playing') return;
    const cfg = getRushMode(modeRef.current);

    const interval = window.setInterval(() => {
      if (phaseRef.current !== 'playing') return;
      elapsedRef.current += 1;
      setElapsedSec(elapsedRef.current);

      if (cfg.durationSec !== null) {
        const nextLeft = Math.max(0, (timeLeftRef.current ?? cfg.durationSec) - 1);
        timeLeftRef.current = nextLeft;
        setTimeLeftSec(nextLeft);
        if (nextLeft <= 0) {
          finishRun('time');
        }
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [finishRun, phase]);

  // Keep latest result tile scrolled into view
  useEffect(() => {
    const el = tilesScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [attempts.length]);

  const recordPuzzleAttempt = useCallback((activePuzzle: PreparedPuzzle, correct: boolean) => {
    const entry: RushAttempt = {
      puzzleId: activePuzzle.id,
      rating: activePuzzle.rating,
      correct,
      themes: activePuzzle.themes,
      puzzleData: {
        id: activePuzzle.id,
        rating: activePuzzle.rating,
        plays: activePuzzle.plays,
        themes: activePuzzle.themes,
        solution: activePuzzle.solution,
        initialPly: activePuzzle.initialPly,
        gameId: activePuzzle.gameId,
        clock: activePuzzle.clock,
        perf: activePuzzle.perf,
        white: activePuzzle.white,
        whiteRating: activePuzzle.whiteRating,
        black: activePuzzle.black,
        blackRating: activePuzzle.blackRating,
        pgn: activePuzzle.pgn,
        ...(activePuzzle.initialFen ? { initialFen: activePuzzle.initialFen } : {}),
        ...(activePuzzle.triggerUci ? { triggerUci: activePuzzle.triggerUci } : {}),
        source: activePuzzle.source,
      },
    };
    attemptsRef.current = [...attemptsRef.current, entry];
    setAttempts(attemptsRef.current);
  }, []);

  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (phaseRef.current !== 'playing' || !puzzle || isTransitioning) return;
      const expected = puzzle.solutionMoves[solutionStep];
      if (!expected) return;

      const playedUci = `${from}${to}${promotion || ''}`.toLowerCase();
      const expectedUci = expected.uci.toLowerCase();

      // Verify legality via chess.js
      const check = new Chess(currentFen);
      let mv = null;
      try {
        mv = check.move({ from, to, promotion: promotion as 'q' | 'r' | 'b' | 'n' | undefined });
      } catch {
        return;
      }
      if (!mv) return;

      if (playedUci === expectedUci) {
        setHintMove(null);
        setWrongSquare(null);
        playChessSound(getMoveSoundEffectFromMove(mv, check.inCheck()), prefs.soundEnabled);

        const nextStep = solutionStep + 1;
        if (nextStep >= puzzle.solutionMoves.length) {
          // Puzzle solved! Bump score & advance IMMEDIATELY (0ms delay)
          const nextScore = scoreRef.current + 1;
          scoreRef.current = nextScore;
          lastOutcomeCorrectRef.current = true;
          setScore(nextScore);
          recordPuzzleAttempt(puzzle, true);
          playChessSound('solved', prefs.soundEnabled);
          void loadNextRushPuzzle(nextScore);
        } else {
          // Opponent forced auto-reply IMMEDIATELY (0ms delay)
          const reply = puzzle.solutionMoves[nextStep];
          setCurrentFen(reply.fen);
          setLastMove({ from: reply.from, to: reply.to });
          setCorrectSquare(null);
          setSolutionStep(nextStep + 1);
          setIsTransitioning(false);
          // Slight audio schedule offset keeps both MP3s crisp while board updates instantly
          playChessSound(getMoveSoundEffectFromSan(reply.san), prefs.soundEnabled, { delayMs: 65 });
        }
      } else {
        // Mistake! In Puzzle Rush a wrong move counts as a strike and advances IMMEDIATELY (0ms delay).
        const cfg = getRushMode(modeRef.current);
        const nextWrong = wrongCountRef.current + 1;
        wrongCountRef.current = nextWrong;
        lastOutcomeCorrectRef.current = false;
        setWrongCount(nextWrong);
        recordPuzzleAttempt(puzzle, false);
        playChessSound('wrong', prefs.soundEnabled);

        if (nextWrong >= cfg.maxStrikes) {
          finishRun('strikes');
        } else {
          void loadNextRushPuzzle(scoreRef.current);
        }
      }
    },
    [currentFen, finishRun, isTransitioning, loadNextRushPuzzle, prefs.soundEnabled, puzzle, recordPuzzleAttempt, solutionStep]
  );

  // Review board position when inspecting finished run tiles
  const reviewedAttempt =
    phase === 'finished' && reviewIndex !== null ? attempts[reviewIndex] ?? null : null;

  const reviewedPuzzle = useMemo(() => {
    if (!reviewedAttempt) return null;
    return preparePuzzle(reviewedAttempt.puzzleData);
  }, [reviewedAttempt]);

  // Auto-play full solution sequence step-by-step from start to finish when playing
  useEffect(() => {
    if (phase !== 'finished' || !reviewShowSolution || !isPlayingSolution || !reviewedPuzzle) {
      return;
    }
    const total = reviewedPuzzle.solutionMoves.length;
    if (total === 0 || reviewPly >= total - 1) {
      setIsPlayingSolution(false);
      return;
    }
    const delay = reviewPly < 0 ? 300 : 680;
    reviewPlaybackTimerRef.current = window.setTimeout(() => {
      const nextPly = reviewPly + 1;
      const mv = reviewedPuzzle.solutionMoves[nextPly];
      setReviewPly(nextPly);
      if (mv) {
        playChessSound(getMoveSoundEffectFromSan(mv.san), prefs.soundEnabled);
      }
      if (nextPly >= total - 1) {
        setIsPlayingSolution(false);
      }
    }, delay);

    return () => {
      if (reviewPlaybackTimerRef.current !== null) {
        window.clearTimeout(reviewPlaybackTimerRef.current);
        reviewPlaybackTimerRef.current = null;
      }
    };
  }, [isPlayingSolution, phase, prefs.soundEnabled, reviewPly, reviewShowSolution, reviewedPuzzle]);

  const startSolutionPlayback = useCallback(() => {
    if (!reviewedPuzzle || reviewedPuzzle.solutionMoves.length === 0) return;
    stopReviewPlayback();
    setReviewShowSolution(true);
    setReviewPly(-1);
    setIsPlayingSolution(true);
  }, [reviewedPuzzle, stopReviewPlayback]);

  const stepReviewPly = useCallback(
    (nextPly: number, playAudio = true) => {
      if (!reviewedPuzzle) return;
      stopReviewPlayback();
      const clamped = Math.max(-1, Math.min(reviewedPuzzle.solutionMoves.length - 1, nextPly));
      setReviewShowSolution(true);
      setReviewPly(clamped);
      if (playAudio && clamped >= 0) {
        const mv = reviewedPuzzle.solutionMoves[clamped];
        if (mv) playChessSound(getMoveSoundEffectFromSan(mv.san), prefs.soundEnabled);
      }
    },
    [prefs.soundEnabled, reviewedPuzzle, stopReviewPlayback]
  );

  const activeReviewMove =
    phase === 'finished' &&
    reviewShowSolution &&
    reviewedPuzzle &&
    reviewPly >= 0 &&
    reviewPly < reviewedPuzzle.solutionMoves.length
      ? reviewedPuzzle.solutionMoves[reviewPly]
      : null;

  const boardFen = useMemo(() => {
    if (phase === 'setup') return START_FEN;
    if (phase === 'finished') {
      if (reviewedPuzzle) {
        if (activeReviewMove) return activeReviewMove.fen;
        return reviewedPuzzle.puzzleFen;
      }
      return currentFen;
    }
    return currentFen;
  }, [activeReviewMove, currentFen, phase, reviewedPuzzle]);

  const boardLastMove = useMemo(() => {
    if (phase === 'setup') return null;
    if (phase === 'finished' && reviewedPuzzle) {
      if (activeReviewMove) {
        return { from: activeReviewMove.from, to: activeReviewMove.to };
      }
      return reviewedPuzzle.triggerMove
        ? { from: reviewedPuzzle.triggerMove.from, to: reviewedPuzzle.triggerMove.to }
        : null;
    }
    return lastMove;
  }, [activeReviewMove, lastMove, phase, reviewedPuzzle]);

  const boardOrientation =
    phase === 'finished' && reviewedPuzzle
      ? reviewedPuzzle.playerColor
      : phase === 'setup'
        ? 'w'
        : orientation;

  const activeClockLabel =
    modeConfig.durationSec === null
      ? '∞'
      : formatRushClock(phase === 'setup' ? modeConfig.durationSec : timeLeftSec);
  const isLowTime =
    phase === 'playing' && modeConfig.durationSec !== null && (timeLeftSec ?? 999) <= 15;

  const renderAttemptGrid = (clickable: boolean) => {
    if (attempts.length === 0) {
      return (
        <div className="h-full flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 text-center px-4">
          {phase === 'playing'
            ? 'Solved and missed puzzles appear here as you go.'
            : 'No puzzles attempted in this run.'}
        </div>
      );
    }
    return (
      <div className="grid grid-cols-6 sm:grid-cols-8 lg:grid-cols-6 gap-x-1.5 gap-y-2.5 p-2">
        {attempts.map((item, idx) => {
          const isSelected = clickable && reviewIndex === idx;
          const content = (
            <>
              <span
                className={`w-6 h-6 rounded-[4px] flex items-center justify-center shadow-sm ${
                  item.correct
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-600 text-white'
                } ${isSelected ? 'ring-2 ring-blue-500 ring-offset-1 ring-offset-white dark:ring-offset-[#10182a]' : ''}`}
              >
                {item.correct ? (
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                ) : (
                  <X className="w-3.5 h-3.5 stroke-[3]" />
                )}
              </span>
              <span
                className={`font-mono text-[10px] font-semibold tabular-nums leading-none mt-1 ${
                  item.correct
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {item.rating}
              </span>
            </>
          );

          if (!clickable) {
            return (
              <div
                key={`${item.puzzleId}-${idx}`}
                data-rush-tile={item.correct ? 'correct' : 'wrong'}
                className="flex flex-col items-center"
              >
                {content}
              </div>
            );
          }

          return (
            <button
              key={`${item.puzzleId}-${idx}`}
              type="button"
              data-rush-tile={item.correct ? 'correct' : 'wrong'}
              onClick={() => {
                stopReviewPlayback();
                setReviewIndex(idx);
                setReviewPly(-1);
                setReviewShowSolution(false);
              }}
              title={`Puzzle #${item.puzzleId} (${item.rating}) — ${item.correct ? 'Solved' : 'Missed'}`}
              className="flex flex-col items-center rounded p-0.5 hover:bg-slate-100 dark:hover:bg-[#1a2742] transition-colors cursor-pointer"
            >
              {content}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-3 overflow-x-clip">
      <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-4 xl:gap-6">
        {/* LEFT / CENTER: Large Chessboard matching app style */}
        <div
          className="flex flex-col items-center min-w-0 shrink-0"
          style={{ width: `${effectiveBoardSize}px`, maxWidth: '100%' }}
        >
          <ChessBoard
            fen={boardFen}
            orientation={boardOrientation}
            palette={palette}
            boardSize={effectiveBoardSize}
            onBoardSizeChange={(next) => onUpdatePrefs({ boardSize: next })}
            showCoordinates={prefs.showCoordinates}
            interactive={phase === 'playing' && Boolean(puzzle) && !isTransitioning}
            lastMove={boardLastMove}
            hintMove={phase === 'playing' ? hintMove : null}
            wrongSquare={phase === 'playing' ? wrongSquare : null}
            correctSquare={
              phase === 'playing'
                ? correctSquare
                : activeReviewMove && reviewedPuzzle && activeReviewMove.color === reviewedPuzzle.playerColor
                  ? activeReviewMove.to
                  : null
            }
            onMove={handleBoardMove}
            activeTurnOnly={phase === 'playing' ? puzzle?.playerColor : undefined}
          />

          {/* Compact utility strip below board */}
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
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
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
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT PANEL: Puzzle Rush Setup / Active Run / Results & Stats */}
        <aside
          aria-label="Puzzle Rush panel"
          className="w-full max-w-[520px] lg:max-w-none lg:w-[360px] xl:w-[390px] shrink-0 flex flex-col rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] overflow-hidden"
          style={viewport.w >= 1024 ? { height: `${effectiveBoardSize}px` } : undefined}
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141f35] flex items-center justify-between shrink-0">
            <button
              type="button"
              onClick={() => {
                stopReviewPlayback();
                if (phase === 'playing') {
                  finishRun('quit');
                }
                setPhase('setup');
                phaseRef.current = 'setup';
                setSetupSubTab('play');
              }}
              aria-label="Back to Puzzle Rush mode selection"
              title="Back to mode selection"
              className="p-1.5 -ml-1.5 rounded text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-[#1c2a46] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-base font-bold tracking-tight text-slate-900 dark:text-white">
              <Flame className="w-5 h-5 text-amber-500" />
              <span>Puzzle Rush</span>
            </div>
            <span className="w-7" aria-hidden="true" />
          </div>

          {/* PHASE: SETUP */}
          {phase === 'setup' && (
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Top 2 stat cards: BEST TODAY & TOP SCORE */}
              <div className="grid grid-cols-2 gap-2.5 p-3.5 pb-2.5 shrink-0">
                <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1525] px-3 py-2.5 text-center">
                  <div className="flex items-center justify-center gap-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    <Calendar className="w-4 h-4 text-emerald-500" />
                    <span data-testid="rush-best-today">
                      {rushStats.bestToday > 0 ? rushStats.bestToday : '--'}
                    </span>
                  </div>
                  <div className="text-[10px] font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400 mt-0.5">
                    Best today
                  </div>
                </div>

                <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1525] px-3 py-2.5 text-center">
                  <div className="flex items-center justify-center gap-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                    <BarChart3 className="w-4 h-4 text-sky-500" />
                    <span data-testid="rush-top-score">
                      {rushStats.topScore > 0 ? rushStats.topScore : '--'}
                    </span>
                  </div>
                  <div className="text-[10px] font-semibold tracking-wider uppercase text-slate-500 dark:text-slate-400 mt-0.5">
                    Top score
                  </div>
                </div>
              </div>

              {/* Sub-tabs: Play | Stats */}
              <div
                role="tablist"
                aria-label="Puzzle Rush sections"
                className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 shrink-0 text-xs font-semibold"
              >
                {(['play', 'stats'] as const).map((sub) => {
                  const active = setupSubTab === sub;
                  return (
                    <button
                      key={sub}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSetupSubTab(sub)}
                      className={`py-2.5 relative transition-colors cursor-pointer ${
                        active
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {sub === 'play' ? 'Play' : `Stats (${rushStats.totalRuns})`}
                      {active && (
                        <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-emerald-500" />
                      )}
                    </button>
                  );
                })}
              </div>

              {setupSubTab === 'play' ? (
                <div className="flex-1 min-h-0 flex flex-col p-3.5 gap-3 overflow-y-auto olympus-scroll">
                  {/* 6 Mode selector buttons */}
                  <div className="grid grid-cols-2 gap-2" role="group" aria-label="Puzzle Rush modes">
                    {RUSH_MODES.map((m) => {
                      const active = selectedMode === m.key;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedMode(m.key)}
                          className={`rounded-md border px-3 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                            active
                              ? 'border-emerald-500 bg-emerald-500/12 dark:bg-emerald-500/15 text-slate-900 dark:text-white ring-1 ring-emerald-500/60'
                              : 'border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#141f35] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-semibold text-sm">
                            <ModeIcon
                              modeKey={m.key}
                              className={`w-4 h-4 shrink-0 ${
                                active ? 'text-emerald-500' : 'text-slate-400'
                              }`}
                            />
                            <span>{m.label}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-tight">
                            {m.durationSec === null ? 'No time · 1 mistake' : `${m.durationSec / 60}m · 3 strikes`}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected mode summary */}
                  <div className="rounded-md border border-slate-200 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0d1525] px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <div className="font-semibold text-slate-800 dark:text-slate-100">
                      {modeConfig.label} — {modeConfig.description}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      Mixed themes, escalating difficulty, never repeats puzzles across modes.
                      {' '}Ready: <strong className="font-mono text-slate-700 dark:text-slate-200">{unseenCount}</strong>
                      {isFetchingBatch ? ' (loading more...)' : ''}
                    </p>
                  </div>

                  <div className="mt-auto pt-1">
                    <button
                      type="button"
                      data-testid="rush-start-btn"
                      onClick={() => startRush(selectedMode)}
                      className="w-full py-3.5 px-4 rounded-md bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-bold text-base shadow-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Play className="w-5 h-5 fill-current" />
                      Play
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto olympus-scroll p-3.5 space-y-3.5 text-xs">
                  {/* KPI strip */}
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    {[
                      { label: 'Runs', value: rushStats.totalRuns },
                      { label: 'Solved', value: rushStats.totalSolved },
                      { label: 'Acc', value: `${rushStats.accuracy}%` },
                      { label: 'Avg', value: rushStats.avgScore },
                    ].map((k) => (
                      <div
                        key={k.label}
                        className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1525] py-2 px-1"
                      >
                        <div className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          {k.value}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">{k.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Per-mode breakdown */}
                  <div className="rounded-md border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="grid grid-cols-[1.2fr_0.7fr_0.8fr_0.8fr_0.8fr] px-2.5 py-1.5 bg-slate-100 dark:bg-[#141f35] text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <span>Mode</span>
                      <span className="text-right">Runs</span>
                      <span className="text-right">Best</span>
                      <span className="text-right">Avg</span>
                      <span className="text-right">Acc</span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800/70 font-mono tabular-nums">
                      {rushStats.byMode.map((row) => (
                        <div
                          key={row.mode}
                          className="grid grid-cols-[1.2fr_0.7fr_0.8fr_0.8fr_0.8fr] px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-200"
                        >
                          <span className="font-sans font-medium">{row.label}</span>
                          <span className="text-right text-slate-500">{row.runs}</span>
                          <span className="text-right font-semibold text-emerald-600 dark:text-emerald-400">
                            {row.runs > 0 ? row.bestScore : '--'}
                          </span>
                          <span className="text-right">{row.runs > 0 ? row.avgScore : '--'}</span>
                          <span className="text-right">{row.runs > 0 ? `${row.accuracy}%` : '--'}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Recent runs list */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                      Recent runs
                    </div>
                    {rushHistory.length === 0 ? (
                      <div className="py-6 text-center text-slate-400 dark:text-slate-500">
                        Play a Puzzle Rush run to see your history and stats here.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {[...rushHistory]
                          .sort((a, b) => b.timestamp - a.timestamp)
                          .slice(0, 20)
                          .map((run) => {
                            const cfg = getRushMode(run.mode);
                            return (
                              <div
                                key={run.id}
                                className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1525] px-2.5 py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                                    <span>{cfg.label}</span>
                                    <span className="font-mono text-[10px] font-normal text-slate-500">
                                      {formatDurationCompact(run.durationUsedSec)}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                    {new Date(run.timestamp).toLocaleString([], {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                    {' · '}
                                    {run.endReason === 'time'
                                      ? "Time's up"
                                      : run.endReason === 'strikes'
                                        ? `${run.wrongCount} ${run.wrongCount === 1 ? 'mistake' : 'mistakes'}`
                                        : 'Ended'}
                                  </div>
                                </div>
                                <div className="text-right shrink-0 font-mono tabular-nums">
                                  <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 leading-none">
                                    {run.score}
                                  </div>
                                  <div className="text-[10px] text-rose-500 mt-0.5">
                                    {run.wrongCount} ×
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PHASE: PLAYING */}
          {phase === 'playing' && (
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Big prominent Timer + Score + Strikes */}
              <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1525] shrink-0 text-center space-y-2">
                <div
                  data-testid="rush-timer"
                  className={`font-mono text-5xl font-bold tracking-tight tabular-nums leading-none flex items-center justify-center gap-2 ${
                    isLowTime
                      ? 'text-rose-500 animate-pulse'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {modeConfig.durationSec !== null ? (
                    <Zap className={`w-7 h-7 shrink-0 ${isLowTime ? 'text-rose-500' : 'text-amber-500'}`} />
                  ) : (
                    <InfinityIcon className="w-8 h-8 text-sky-500 shrink-0" />
                  )}
                  <span>{activeClockLabel}</span>
                </div>

                {modeConfig.durationSec === null && (
                  <div className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    Elapsed {formatRushClock(elapsedSec)}
                  </div>
                )}

                <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                  <div className="text-left shrink-0">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                      Score
                    </div>
                    <div
                      data-testid="rush-score"
                      className="font-mono text-3xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight"
                    >
                      {score}
                    </div>
                  </div>

                  {/* Center: Prominent Turn Indicator between Score and Strikes */}
                  <div className="flex justify-center min-w-0">
                    {puzzle && (
                      <div
                        data-testid="rush-turn-indicator"
                        className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#141f35] shadow-sm max-w-full"
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 ${
                            puzzle.playerColor === 'w'
                              ? 'bg-white border-slate-300'
                              : 'bg-slate-950 border-slate-400'
                          }`}
                        />
                        <span className="text-sm xl:text-[15px] font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
                          {puzzle.playerColor === 'w' ? 'White to move' : 'Black to move'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Strikes / Lives */}
                  <div className="text-right shrink-0">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 mb-1">
                      {modeConfig.maxStrikes === 1 ? 'Survival' : 'Strikes'}
                    </div>
                    {modeConfig.maxStrikes === 1 ? (
                      <div
                        data-testid="rush-strikes"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-[11px] font-semibold whitespace-nowrap"
                      >
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        1 mistake out
                      </div>
                    ) : (
                      <div data-testid="rush-strikes" className="flex items-center gap-1.5">
                        {Array.from({ length: modeConfig.maxStrikes }).map((_, i) => {
                          const used = i < wrongCount;
                          return (
                            <span
                              key={i}
                              aria-label={used ? 'Strike used' : 'Life remaining'}
                              className={`w-7 h-7 rounded-[4px] flex items-center justify-center border transition-colors ${
                                used
                                  ? 'bg-rose-600 border-rose-500 text-white'
                                  : 'bg-white dark:bg-[#141f35] border-slate-300 dark:border-slate-700 text-slate-300 dark:text-slate-600'
                              }`}
                            >
                              <X className="w-4 h-4 stroke-[3]" />
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Scrollable tile grid of solved / wrong puzzles */}
              <div
                ref={tilesScrollRef}
                className="flex-1 min-h-[140px] overflow-y-auto olympus-scroll"
              >
                {outOfPuzzlesNotice ? (
                  <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    {outOfPuzzlesNotice}
                  </div>
                ) : (
                  renderAttemptGrid(false)
                )}
              </div>

              {/* Bottom action strip */}
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1525] flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                  {modeConfig.label} · {attempts.length} played{puzzle ? ` · #${puzzle.id}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => finishRun('quit')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141f35] hover:bg-rose-50 dark:hover:bg-rose-950/35 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  End run
                </button>
              </div>
            </div>
          )}

          {/* PHASE: FINISHED */}
          {phase === 'finished' && (
            <div className="flex-1 min-h-0 flex flex-col">
              {/* Big score & remaining/elapsed time */}
              <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1525] text-center shrink-0">
                <div
                  data-testid="rush-final-score"
                  className="font-mono text-5xl font-bold text-slate-900 dark:text-white tabular-nums leading-none"
                >
                  {score}
                </div>
                <div className="mt-2 flex items-center justify-center gap-1.5 font-mono text-lg font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  {modeConfig.durationSec !== null ? (
                    <>
                      <Zap className="w-4 h-4 text-amber-500" />
                      <span>{formatRushClock(timeLeftSec)}</span>
                    </>
                  ) : (
                    <>
                      <InfinityIcon className="w-4 h-4 text-sky-500" />
                      <span>{formatRushClock(elapsedSec)}</span>
                    </>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {modeConfig.label} ·{' '}
                  {endReason === 'time'
                    ? "Time's up"
                    : endReason === 'strikes'
                      ? `${wrongCount} ${wrongCount === 1 ? 'mistake' : 'mistakes'} — run over`
                      : 'Run ended'}
                </div>
              </div>

              {/* Clickable tile review grid */}
              <div className="flex-1 min-h-[140px] overflow-y-auto olympus-scroll">
                {renderAttemptGrid(true)}
              </div>

              {/* Selected puzzle quick review + full solution sequence playback */}
              {reviewedPuzzle && reviewedAttempt && (
                <div
                  data-testid="rush-review-panel"
                  className="px-3 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0f1729] space-y-2 text-xs shrink-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                          reviewedAttempt.correct
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {reviewedAttempt.correct ? (
                          <Check className="w-3 h-3 stroke-[3]" />
                        ) : (
                          <X className="w-3 h-3 stroke-[3]" />
                        )}
                        {reviewedAttempt.correct ? 'Solved' : 'Missed'}
                      </span>
                      <span className="font-mono text-[11px] text-slate-700 dark:text-slate-200 truncate">
                        #{reviewedPuzzle.id} · {reviewedPuzzle.rating}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                        ({reviewedPuzzle.playerColor === 'w' ? 'White' : 'Black'})
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!reviewShowSolution ? (
                        <button
                          type="button"
                          data-testid="rush-solution-btn"
                          onClick={startSolutionPlayback}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-emerald-500/50 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer transition-colors"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Solution
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            data-testid="rush-solution-play-toggle"
                            onClick={() => {
                              if (isPlayingSolution) {
                                stopReviewPlayback();
                              } else {
                                if (reviewPly >= reviewedPuzzle.solutionMoves.length - 1) {
                                  startSolutionPlayback();
                                } else {
                                  setIsPlayingSolution(true);
                                }
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-500/40 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer transition-colors"
                          >
                            {isPlayingSolution ? (
                              <>
                                <Pause className="w-3 h-3" />
                                Pause
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3 fill-current" />
                                {reviewPly >= reviewedPuzzle.solutionMoves.length - 1 ? 'Replay' : 'Play'}
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              stopReviewPlayback();
                              setReviewShowSolution(false);
                              setReviewPly(-1);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141f35] hover:bg-slate-100 dark:hover:bg-[#1a2742] text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            Hide
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {reviewShowSolution && (
                    <div className="space-y-1.5">
                      <div
                        data-testid="rush-solution-moves"
                        className="flex flex-wrap items-center gap-1 max-h-20 overflow-y-auto olympus-scroll pr-0.5"
                      >
                        {reviewedPuzzle.solutionMoves.map((mv, idx) => {
                          const isCurrent = idx === reviewPly;
                          const isSolverMove = mv.color === reviewedPuzzle.playerColor;
                          const moveNum = Math.floor(idx / 2) + 1;
                          const showNum = idx % 2 === 0;
                          return (
                            <button
                              key={`${mv.uci}-${idx}`}
                              type="button"
                              data-rush-sol-step={idx}
                              onClick={() => stepReviewPly(idx)}
                              className={`px-1.5 py-0.5 rounded font-mono text-[11px] transition-colors cursor-pointer ${
                                isCurrent
                                  ? 'bg-emerald-600 text-white font-bold shadow-sm'
                                  : isSolverMove
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/25'
                                    : 'bg-slate-200/70 dark:bg-[#18243d] text-slate-700 dark:text-slate-300 hover:bg-slate-300/70 dark:hover:bg-[#223254]'
                              }`}
                            >
                              {showNum ? `${moveNum}. ` : ''}
                              {mv.san}
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-4 border border-slate-200 dark:border-slate-800 rounded overflow-hidden bg-white dark:bg-[#11192b]">
                        <button
                          type="button"
                          aria-label="Start of puzzle solution"
                          disabled={reviewPly < 0}
                          onClick={() => stepReviewPly(-1, false)}
                          className="py-1 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2742] disabled:opacity-35 cursor-pointer"
                        >
                          <ChevronFirst className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Previous solution move"
                          disabled={reviewPly < 0}
                          onClick={() => stepReviewPly(reviewPly - 1, reviewPly - 1 >= 0)}
                          className="py-1 flex items-center justify-center border-l border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2742] disabled:opacity-35 cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Next solution move"
                          disabled={reviewPly >= reviewedPuzzle.solutionMoves.length - 1}
                          onClick={() => stepReviewPly(reviewPly + 1)}
                          className="py-1 flex items-center justify-center border-l border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2742] disabled:opacity-35 cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="End of puzzle solution"
                          disabled={reviewPly >= reviewedPuzzle.solutionMoves.length - 1}
                          onClick={() => stepReviewPly(reviewedPuzzle.solutionMoves.length - 1)}
                          className="py-1 flex items-center justify-center border-l border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1a2742] disabled:opacity-35 cursor-pointer"
                        >
                          <ChevronLast className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Play Again + New Rush buttons (matching screenshot) */}
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#10182a] grid grid-cols-2 gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startRush(selectedMode)}
                  className="py-2.5 px-3 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Play Again
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopReviewPlayback();
                    setPhase('setup');
                  }}
                  className="py-2.5 px-3 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#17233b] hover:bg-slate-200 dark:hover:bg-[#1f2f4d] text-slate-800 dark:text-slate-100 font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  New Rush
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
