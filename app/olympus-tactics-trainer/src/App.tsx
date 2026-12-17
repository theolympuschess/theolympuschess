import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { OFFLINE_PUZZLES } from './data/offlineBank';
import { HistoryView } from './components/HistoryView';
import { PlayView } from './components/PlayView';
import { PuzzleRushView } from './components/PuzzleRushView';
import { StatsView } from './components/StatsView';
import { ThemesView } from './components/ThemesView';
import {
  AppTab,
  HistoryEntry,
  PreparedPuzzle,
  PuzzleMoveNode,
  PuzzleStatus,
  RawPuzzle,
  RatingPoint,
  RushRunRecord,
  ThemeKey,
  UserPreferences,
} from './types/chess';
import {
  calculateRatingChange,
  computeStats,
  formatThemeLabel,
  pickNextPuzzleFromPool,
  preparePuzzle,
  puzzleMatchesTheme,
} from './utils/puzzleEngine';
import {
  AnalysisTree,
  addMoveToTree,
  createAnalysisTree,
  deleteVariationBranch,
  findNodeById,
  getLineTipId,
  getMainlineNodeIds,
  getNextNodeId,
  getNodeIdAtPly,
  getPrevNodeId,
} from './utils/moveTree';
import {
  fetchDailyPuzzle,
  fetchPuzzleBatch,
  fetchPuzzleById,
} from './utils/puzzleService';
import {
  getMoveSoundEffectFromMove,
  getMoveSoundEffectFromSan,
  playChessSound,
} from './utils/sound';
import {
  loadCachedBuffer,
  loadHistory,
  loadPreferences,
  loadRating,
  loadRushHistory,
  loadSeenIds,
  saveCachedBuffer,
  saveHistory,
  savePreferences,
  saveRating,
  saveRushHistory,
  saveSeenIds,
} from './utils/storage';

const INITIAL_OFFLINE_SEED: RawPuzzle[] = OFFLINE_PUZZLES;

function resolveInitialTab(propTab?: AppTab): AppTab {
  if (propTab) return propTab;
  if (typeof window !== 'undefined') {
    const hash = window.location.hash.replace('#', '').toLowerCase();
    const q = new URLSearchParams(window.location.search).get('tab')?.toLowerCase();
    const candidate = q || hash;
    if (candidate === 'rush' || candidate === 'puzzle-rush') return 'rush';
    if (candidate === 'themes' || candidate === 'history' || candidate === 'stats') {
      return candidate;
    }
  }
  return 'play';
}

export default function App({ initialTab }: { initialTab?: AppTab } = {}) {
  const [tab, setTab] = useState<AppTab>(() => resolveInitialTab(initialTab));
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());

  const initialRatingData = useMemo(() => loadRating(), []);
  const [playerRating, setPlayerRating] = useState<number>(initialRatingData.rating);
  const [peakRating, setPeakRating] = useState<number>(initialRatingData.peakRating);
  const [ratingCurve, setRatingCurve] = useState<RatingPoint[]>(initialRatingData.curve);

  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [rushHistory, setRushHistory] = useState<RushRunRecord[]>(() => loadRushHistory());
  const seenIdsRef = useRef<Set<string>>(loadSeenIds());
  const [seenCount, setSeenCount] = useState<number>(() => seenIdsRef.current.size);

  const [buffer, setBuffer] = useState<RawPuzzle[]>(() => {
    const cached = loadCachedBuffer();
    const byId = new Map<string, RawPuzzle>();
    for (const p of cached) byId.set(p.id, p);
    for (const p of INITIAL_OFFLINE_SEED) {
      if (!byId.has(p.id)) byId.set(p.id, p);
    }
    return [...byId.values()];
  });

  const [isOnlineBuffer, setIsOnlineBuffer] = useState<boolean>(() =>
    buffer.some((p) => p.source === 'lichess')
  );
  const [isFetchingBatch, setIsFetchingBatch] = useState<boolean>(false);
  const [bufferMessage, setBufferMessage] = useState<string | null>(null);

  // Active puzzle state
  const [puzzle, setPuzzle] = useState<PreparedPuzzle | null>(null);
  const [isLoadingPuzzle, setIsLoadingPuzzle] = useState<boolean>(true);
  const [isReplay, setIsReplay] = useState<boolean>(false);
  const [status, setStatus] = useState<PuzzleStatus>('playing');
  const [solutionStep, setSolutionStep] = useState<number>(0); // next expected index in puzzle.solutionMoves
  const [wrongCount, setWrongCount] = useState<number>(0);
  const [recordedCurrent, setRecordedCurrent] = useState<boolean>(false);
  const [lastRatingDelta, setLastRatingDelta] = useState<number | null>(null);
  const [persistentRatingDelta, setPersistentRatingDelta] = useState<number | null>(() => {
    for (let i = initialRatingData.curve.length - 1; i >= 0; i--) {
      const d = initialRatingData.curve[i].delta;
      if (typeof d === 'number' && d !== 0) return d;
    }
    return null;
  });

  const [displayedMoves, setDisplayedMoves] = useState<PuzzleMoveNode[]>([]);
  const [activeMoveIndex, setActiveMoveIndex] = useState<number>(-1);
  const [analysisTree, setAnalysisTree] = useState<AnalysisTree | null>(null);
  const [activeAnalysisNodeId, setActiveAnalysisNodeId] = useState<string | null>(null);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [hintMove, setHintMove] = useState<{ from: string; to: string } | null>(null);
  const [wrongSquare, setWrongSquare] = useState<string | null>(null);
  const [wrongSquarePly, setWrongSquarePly] = useState<number | null>(null);
  const [correctSquare, setCorrectSquare] = useState<string | null>(null);
  const [correctSquarePly, setCorrectSquarePly] = useState<number | null>(null);

  const autoJumpTimerRef = useRef<number | null>(null);
  const opponentReplyTimerRef = useRef<number | null>(null);
  const loadRequestIdRef = useRef<number>(0);

  // Apply light / dark class to <html> root cleanly
  useEffect(() => {
    const root = document.documentElement;
    if (prefs.darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    savePreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    saveRating(playerRating, peakRating, ratingCurve);
  }, [playerRating, peakRating, ratingCurve]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    saveRushHistory(rushHistory);
  }, [rushHistory]);

  useEffect(() => {
    saveCachedBuffer(buffer.filter((p) => p.source === 'lichess'));
  }, [buffer]);

  const updatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const clearTimers = () => {
    if (autoJumpTimerRef.current !== null) {
      window.clearTimeout(autoJumpTimerRef.current);
      autoJumpTimerRef.current = null;
    }
    if (opponentReplyTimerRef.current !== null) {
      window.clearTimeout(opponentReplyTimerRef.current);
      opponentReplyTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const loadPreparedIntoBoard = useCallback((prep: PreparedPuzzle, replayMode: boolean) => {
    clearTimers();
    setPuzzle(prep);
    setIsReplay(replayMode);
    setStatus('playing');
    setSolutionStep(0);
    setWrongCount(0);
    setRecordedCurrent(false);
    setLastRatingDelta(null);
    setHintMove(null);
    setWrongSquare(null);
    setWrongSquarePly(null);
    setCorrectSquare(null);
    setCorrectSquarePly(null);
    setOrientation(prep.playerColor);
    setDisplayedMoves(prep.gameMoves);
    setActiveMoveIndex(prep.gameMoves.length - 1);
    setAnalysisTree(null);
    setActiveAnalysisNodeId(null);
    setIsLoadingPuzzle(false);

    if (!replayMode) {
      seenIdsRef.current.add(prep.id);
      saveSeenIds(seenIdsRef.current);
      setSeenCount(seenIdsRef.current.size);
    }
  }, []);

  const puzzleRef = useRef<PreparedPuzzle | null>(null);
  puzzleRef.current = puzzle;
  const activeAnalysisNodeIdRef = useRef<string | null>(null);
  activeAnalysisNodeIdRef.current = activeAnalysisNodeId;
  const analysisTreeRef = useRef<AnalysisTree | null>(null);
  analysisTreeRef.current = analysisTree;
  const hydratedGameIdsRef = useRef<Set<string>>(new Set());

  // Automatically hydrate full preceding game PGN & metadata whenever a FEN-only puzzle opens in Play
  useEffect(() => {
    if (tab !== 'play' || !puzzle || puzzle.pgn) return;
    if (hydratedGameIdsRef.current.has(puzzle.id)) return;
    hydratedGameIdsRef.current.add(puzzle.id);

    const targetId = puzzle.id;
    void fetchPuzzleById(targetId).then((fullRaw) => {
      if (!fullRaw || !fullRaw.pgn) return;
      const enriched = preparePuzzle(fullRaw);
      if (!enriched || enriched.id !== targetId) return;

      // Save full-game puzzle into buffer and localStorage cache
      setBuffer((prev) => {
        const filtered = prev.filter((item) => item.id !== fullRaw.id);
        return [fullRaw, ...filtered];
      });
      setIsOnlineBuffer(true);

      const cur = puzzleRef.current;
      if (!cur || cur.id !== targetId || cur.pgn) return;
      if (enriched.gameMoves.length <= cur.gameMoves.length) return;
      if (enriched.puzzleFen.split(' ')[0] !== cur.puzzleFen.split(' ')[0]) return;

      const prefixDelta = enriched.gameMoves.length - cur.gameMoves.length;
      const preservedPuzzle: PreparedPuzzle = {
        ...enriched,
        solutionMoves: enriched.solutionMoves.length > 0 ? enriched.solutionMoves : cur.solutionMoves,
      };

      setPuzzle(preservedPuzzle);
      setDisplayedMoves((prev) => [
        ...preservedPuzzle.gameMoves,
        ...prev.slice(cur.gameMoves.length),
      ]);
      setActiveMoveIndex((idx) => Math.max(-1, idx + prefixDelta));
      setWrongSquarePly((ply) => (ply === null ? null : ply + prefixDelta));
      setCorrectSquarePly((ply) => (ply === null ? null : ply + prefixDelta));

      const curTree = analysisTreeRef.current;
      if (curTree) {
        const fullLine = [...preservedPuzzle.gameMoves, ...preservedPuzzle.solutionMoves];
        const rebuilt = createAnalysisTree(fullLine);
        const curNode = activeAnalysisNodeIdRef.current
          ? findNodeById(curTree.root, activeAnalysisNodeIdRef.current)
          : null;
        const targetPlyIdx = curNode
          ? Math.max(0, curNode.ply - 1 + prefixDelta)
          : preservedPuzzle.gameMoves.length - 1;
        setAnalysisTree(rebuilt);
        setActiveAnalysisNodeId(getNodeIdAtPly(rebuilt, targetPlyIdx));
      }

      setHistory((prev) =>
        prev.map((h) => (h.id === targetId ? { ...h, puzzleData: fullRaw } : h))
      );
    });
  }, [puzzle, tab]);

  const fetchBatchIntoBuffer = useCallback(
    async (theme: ThemeKey, difficulty: UserPreferences['difficulty'], nb = 35): Promise<RawPuzzle[]> => {
      setIsFetchingBatch(true);
      try {
        const result = await fetchPuzzleBatch(theme, difficulty, nb);
        if (result.puzzles.length > 0) {
          setIsOnlineBuffer(true);
          setBuffer((prev) => {
            const byId = new Map<string, RawPuzzle>();
            for (const p of result.puzzles) byId.set(p.id, p);
            for (const p of prev) {
              if (!byId.has(p.id)) byId.set(p.id, p);
            }
            return [...byId.values()];
          });
          setBufferMessage(`Loaded ${result.puzzles.length} fresh puzzles from Lichess Open DB.`);
          return result.puzzles;
        }
        if (result.rateLimited) {
          setBufferMessage('Lichess batch cooling down — serving verified offline bank seamlessly.');
        } else {
          setBufferMessage('Offline mode active — serving verified built-in puzzle bank.');
        }
        return [];
      } finally {
        setIsFetchingBatch(false);
      }
    },
    []
  );

  const loadNextPuzzle = useCallback(
    async (overrideTheme?: ThemeKey, overrideDifficulty?: UserPreferences['difficulty']) => {
      clearTimers();
      const myRequestId = ++loadRequestIdRef.current;
      setIsLoadingPuzzle(true);
      const targetTheme = overrideTheme ?? prefs.activeTheme;
      const targetDiff = overrideDifficulty ?? prefs.difficulty;

      const excludeActive = puzzle ? new Set([puzzle.id]) : undefined;
      const tryStrictPick = (pool: RawPuzzle[], ignoreSeen = false, exclude?: Set<string>) => {
        const seen = ignoreSeen ? new Set<string>() : seenIdsRef.current;
        // Strict match: never silently substitute a different category when the user chose a specific theme
        const pick = pickNextPuzzleFromPool(
          pool,
          seen,
          targetTheme,
          targetDiff,
          playerRating,
          false,
          exclude
        );
        if (pick.puzzle) {
          const prep = preparePuzzle(pick.puzzle);
          if (prep) return prep;
          seenIdsRef.current.add(pick.puzzle.id);
        }
        return null;
      };

      // 1. Check current unseen buffer strictly matching requested theme first
      let candidate = tryStrictPick(buffer, false, excludeActive);
      const matchingUnseenCount = buffer.filter(
        (p) => !seenIdsRef.current.has(p.id) && puzzleMatchesTheme(p, targetTheme)
      ).length;

      // 2. If buffer has no candidate, await a fresh batch from server/Lichess/HF; otherwise top up silently in background
      if (!candidate) {
        const fetched = await fetchBatchIntoBuffer(targetTheme, targetDiff, 35);
        if (myRequestId !== loadRequestIdRef.current) return;
        if (fetched.length > 0) {
          candidate = tryStrictPick([...fetched, ...buffer], false, excludeActive);
        }
      } else if (matchingUnseenCount < 5) {
        void fetchBatchIntoBuffer(targetTheme, targetDiff, 35);
      }

      if (myRequestId !== loadRequestIdRef.current) return;

      // 3. If still no unseen strict match, try strictly matching ANY other already-seen puzzle of the SAME theme
      if (!candidate) {
        const sameThemeReplay =
          tryStrictPick(buffer, true, excludeActive) ?? tryStrictPick(buffer, true);
        if (sameThemeReplay) {
          const label = formatThemeLabel(targetTheme);
          setBufferMessage(
            targetTheme === 'mix'
              ? 'All cached puzzles seen — replaying from cache.'
              : `All cached "${label}" puzzles seen — replaying one from this category.`
          );
          loadPreparedIntoBoard(sameThemeReplay, true);
          return;
        }
      }

      // 4. Only for 'mix', allow fallback to offline seed; for specific themes, show honest empty state (never wrong theme!)
      if (!candidate && targetTheme === 'mix' && INITIAL_OFFLINE_SEED.length > 0) {
        const randomRaw =
          INITIAL_OFFLINE_SEED[Math.floor(Math.random() * INITIAL_OFFLINE_SEED.length)];
        const prep = preparePuzzle(randomRaw);
        if (prep) {
          setBufferMessage('All cached puzzles seen. Fetch a fresh batch online or reset seen history.');
          loadPreparedIntoBoard(prep, true);
          return;
        }
      }

      if (candidate) {
        loadPreparedIntoBoard(candidate, false);
      } else {
        const label = formatThemeLabel(targetTheme);
        setPuzzle(null);
        setDisplayedMoves([]);
        setActiveMoveIndex(-1);
        setAnalysisTree(null);
        setActiveAnalysisNodeId(null);
        setHintMove(null);
        setWrongSquare(null);
        setCorrectSquare(null);
        setStatus('playing');
        setIsLoadingPuzzle(false);
        setBufferMessage(
          `No "${label}" puzzles cached right now (Lichess is rate-limiting or offline). Click Retry online or switch to All Themes.`
        );
      }
    },
    [buffer, fetchBatchIntoBuffer, loadPreparedIntoBoard, playerRating, prefs.activeTheme, prefs.difficulty, puzzle]
  );

  // Boot initial puzzle once on mount
  const didBootRef = useRef(false);
  useEffect(() => {
    if (didBootRef.current) return;
    didBootRef.current = true;
    if (tab === 'rush') {
      // Load a local unseen Play puzzle synchronously without competing with Puzzle Rush's 'easiest' fetch
      const pick = pickNextPuzzleFromPool(
        buffer,
        seenIdsRef.current,
        prefs.activeTheme,
        prefs.difficulty,
        playerRating,
        false
      );
      const prep = pick.puzzle ? preparePuzzle(pick.puzzle) : null;
      if (prep) {
        loadPreparedIntoBoard(prep, false);
      } else {
        setIsLoadingPuzzle(false);
      }
      return;
    }
    void loadNextPuzzle();
    const liveCached = buffer.filter((p) => p.source === 'lichess' && !seenIdsRef.current.has(p.id)).length;
    if (liveCached < 10) {
      void fetchBatchIntoBuffer(prefs.activeTheme, prefs.difficulty, 30);
    }
  }, [buffer, fetchBatchIntoBuffer, loadNextPuzzle, loadPreparedIntoBoard, playerRating, prefs.activeTheme, prefs.difficulty, tab]);

  const recordOutcome = useCallback(
    (activePuzzle: PreparedPuzzle, outcome: 'solved_first' | 'solved_retry' | 'given_up', totalAttempts: number) => {
      if (recordedCurrent || isReplay) return;
      setRecordedCurrent(true);

      const delta = calculateRatingChange(playerRating, activePuzzle.rating, outcome, prefs.rated);
      const nextRating = Math.max(400, playerRating + delta);

      setLastRatingDelta(delta);
      if (prefs.rated && delta !== 0) {
        setPersistentRatingDelta(delta);
        setPlayerRating(nextRating);
        setPeakRating((pk) => Math.max(pk, nextRating));
        setRatingCurve((prev) => [
          ...prev,
          {
            step: prev.length,
            rating: nextRating,
            timestamp: Date.now(),
            puzzleId: activePuzzle.id,
            delta,
          },
        ]);
      }

      const rawCopy: RawPuzzle = {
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
      };

      setHistory((prev) => {
        const nextIndex = prev.length > 0 ? Math.max(...prev.map((h) => h.index)) + 1 : 1;
        const entry: HistoryEntry = {
          index: nextIndex,
          id: activePuzzle.id,
          rating: activePuzzle.rating,
          hiddenPlies: activePuzzle.solutionMoves.length,
          themes: activePuzzle.themes,
          result: outcome,
          attempts: totalAttempts,
          ratingDelta: delta,
          ratingAfter: nextRating,
          timestamp: Date.now(),
          puzzleData: rawCopy,
          source: activePuzzle.source || 'offline',
        };
        return [...prev, entry];
      });
    },
    [isReplay, playerRating, prefs.rated, recordedCurrent]
  );

  const handleBoardMove = useCallback(
    (from: string, to: string, promotion?: string) => {
      if (!puzzle) return;

      // Post-puzzle free analysis mode: allow any legal move for either side and build mainline/sublines
      if (status === 'solved' || status === 'failed') {
        if (!analysisTree || !activeAnalysisNodeId) return;
        if (autoJumpTimerRef.current !== null) {
          window.clearTimeout(autoJumpTimerRef.current);
          autoJumpTimerRef.current = null;
        }
        const added = addMoveToTree(analysisTree, activeAnalysisNodeId, from, to, promotion);
        if (!added) return;
        setHintMove(null);
        setWrongSquare(null);
        setWrongSquarePly(null);
        setCorrectSquare(null);
        setCorrectSquarePly(null);
        setAnalysisTree(added.tree);
        setActiveAnalysisNodeId(added.nodeId);

        if (added.move.isCheck) playChessSound('check', prefs.soundEnabled, { preferHtmlAudio: true });
        else if (added.move.isCastle) playChessSound('castle', prefs.soundEnabled, { preferHtmlAudio: true });
        else if (added.move.isCapture) playChessSound('capture', prefs.soundEnabled, { preferHtmlAudio: true });
        else playChessSound('move', prefs.soundEnabled, { preferHtmlAudio: true });
        return;
      }

      const expected = puzzle.solutionMoves[solutionStep];
      if (!expected) return;

      const playedUci = `${from}${to}${promotion || ''}`.toLowerCase();
      const expectedUci = expected.uci.toLowerCase();

      // Check legality via chess.js to inspect capture/check/castle sound cue
      const checkChess = new Chess(
        activeMoveIndex >= 0 ? displayedMoves[activeMoveIndex].fen : puzzle.startFen
      );
      let mv = null;
      try {
        mv = checkChess.move({ from, to, promotion: promotion as any });
      } catch {
        return;
      }
      if (!mv) return;

      if (playedUci === expectedUci) {
        setHintMove(null);
        setWrongSquare(null);
        setWrongSquarePly(null);

        const nextMoves = [...puzzle.gameMoves, ...puzzle.solutionMoves.slice(0, solutionStep + 1)];
        const newPlyIdx = nextMoves.length - 1;
        setDisplayedMoves(nextMoves);
        setActiveMoveIndex(newPlyIdx);
        setCorrectSquare(to);
        setCorrectSquarePly(newPlyIdx);

        playChessSound(getMoveSoundEffectFromMove(mv, checkChess.inCheck()), prefs.soundEnabled, {
          preferHtmlAudio: true,
        });

        const nextStep = solutionStep + 1;
        if (nextStep >= puzzle.solutionMoves.length) {
          // Puzzle solved! Initialize free analysis tree from full mainline
          const tree = createAnalysisTree(
            nextMoves,
            puzzle.initialFen ? puzzle.startFen : undefined
          );
          setAnalysisTree(tree);
          setActiveAnalysisNodeId(getNodeIdAtPly(tree, newPlyIdx));
          setStatus('solved');
          setSolutionStep(nextStep);
          const outcome = wrongCount === 0 ? 'solved_first' : 'solved_retry';
          recordOutcome(puzzle, outcome, wrongCount + 1);

          if (prefs.autoJumpNext) {
            autoJumpTimerRef.current = window.setTimeout(() => {
              void loadNextPuzzle();
            }, 500);
          }
        } else {
          // Play opponent's forced reply smoothly after short beat
          setStatus('correct_step');
          const replyNode = puzzle.solutionMoves[nextStep];
          opponentReplyTimerRef.current = window.setTimeout(() => {
            const afterReplyMoves = [
              ...puzzle.gameMoves,
              ...puzzle.solutionMoves.slice(0, nextStep + 1),
            ];
            setDisplayedMoves(afterReplyMoves);
            setActiveMoveIndex(afterReplyMoves.length - 1);
            setSolutionStep(nextStep + 1);
            setCorrectSquare(null);
            setCorrectSquarePly(null);
            setStatus('playing');
            playChessSound(getMoveSoundEffectFromSan(replyNode.san), prefs.soundEnabled, {
              preferHtmlAudio: true,
            });
          }, 500);
        }
      } else {
        // Wrong move! Lichess-style: first wrong move immediately drops rating
        setWrongSquare(to);
        setWrongSquarePly(activeMoveIndex);
        setCorrectSquare(null);
        setCorrectSquarePly(null);
        setStatus('wrong');
        setWrongCount((c) => c + 1);
        if (wrongCount === 0 && !recordedCurrent && !isReplay) {
          recordOutcome(puzzle, 'given_up', 1);
        }
      }
    },
    [
      activeAnalysisNodeId,
      activeMoveIndex,
      analysisTree,
      displayedMoves,
      isReplay,
      loadNextPuzzle,
      prefs.autoJumpNext,
      prefs.soundEnabled,
      puzzle,
      recordOutcome,
      recordedCurrent,
      solutionStep,
      status,
      wrongCount,
    ]
  );

  const handleHint = useCallback(() => {
    if (!puzzle || status === 'solved' || status === 'failed') return;
    const expected = puzzle.solutionMoves[solutionStep];
    if (!expected) return;
    setHintMove({ from: expected.from, to: expected.to });
    // Ensure we are at live tip when showing hint
    const tipMoves = [...puzzle.gameMoves, ...puzzle.solutionMoves.slice(0, solutionStep)];
    setDisplayedMoves(tipMoves);
    setActiveMoveIndex(tipMoves.length - 1);
  }, [puzzle, solutionStep, status]);

  const handleShowSolution = useCallback(() => {
    if (!puzzle || status === 'solved' || status === 'failed') return;
    clearTimers();
    const fullLine = [...puzzle.gameMoves, ...puzzle.solutionMoves];
    const firstSolIdx = puzzle.gameMoves.length;
    const tree = createAnalysisTree(fullLine, puzzle.initialFen ? puzzle.startFen : undefined);
    setDisplayedMoves(fullLine);
    setActiveMoveIndex(firstSolIdx); // Step onto first winning move right away
    setAnalysisTree(tree);
    setActiveAnalysisNodeId(getNodeIdAtPly(tree, firstSolIdx));
    setHintMove(null);
    setWrongSquare(null);
    setWrongSquarePly(null);
    setCorrectSquare(puzzle.solutionMoves[0].to);
    setCorrectSquarePly(firstSolIdx);
    setStatus('failed');
    setSolutionStep(puzzle.solutionMoves.length);
    recordOutcome(puzzle, 'given_up', wrongCount + 1);
  }, [puzzle, recordOutcome, status, wrongCount]);

  const handleRetryPuzzle = useCallback(() => {
    if (!puzzle) return;
    loadPreparedIntoBoard(puzzle, true);
  }, [loadPreparedIntoBoard, puzzle]);

  const handleNavigateNode = useCallback(
    (nodeId: string) => {
      if (autoJumpTimerRef.current !== null) {
        window.clearTimeout(autoJumpTimerRef.current);
        autoJumpTimerRef.current = null;
      }
      setActiveAnalysisNodeId(nodeId);
      setWrongSquare(null);
      setWrongSquarePly(null);
      setCorrectSquare(null);
      setCorrectSquarePly(null);
      if (analysisTree) {
        const mainlineIds = getMainlineNodeIds(analysisTree);
        if (mainlineIds.has(nodeId)) {
          const node = findNodeById(analysisTree.root, nodeId);
          if (node) setActiveMoveIndex(node.ply - 1);
        }
      }
    },
    [analysisTree]
  );

  const handleDeleteVariation = useCallback(
    (branchNodeId: string) => {
      if (!analysisTree || !activeAnalysisNodeId) return;
      const result = deleteVariationBranch(analysisTree, branchNodeId, activeAnalysisNodeId);
      setAnalysisTree(result.tree);
      setActiveAnalysisNodeId(result.activeNodeId);
      setWrongSquare(null);
      setWrongSquarePly(null);
      setCorrectSquare(null);
      setCorrectSquarePly(null);
    },
    [activeAnalysisNodeId, analysisTree]
  );

  const handleNavigateMove = useCallback(
    (targetIndex: number) => {
      if (analysisTree && (status === 'solved' || status === 'failed')) {
        handleNavigateNode(getNodeIdAtPly(analysisTree, targetIndex));
        return;
      }
      const clamped = Math.max(-1, Math.min(displayedMoves.length - 1, targetIndex));
      setActiveMoveIndex(clamped);
      setWrongSquare(null);
      setWrongSquarePly(null);
      setCorrectSquare(null);
      setCorrectSquarePly(null);
    },
    [analysisTree, displayedMoves.length, handleNavigateNode, status]
  );

  // Keyboard navigation (ArrowLeft / ArrowRight / ArrowUp / ArrowDown / Home / End)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (tab !== 'play') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const inAnalysis = Boolean(
        analysisTree && activeAnalysisNodeId && (status === 'solved' || status === 'failed')
      );

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (inAnalysis && analysisTree && activeAnalysisNodeId) {
          handleNavigateNode(getPrevNodeId(analysisTree, activeAnalysisNodeId));
        } else {
          handleNavigateMove(activeMoveIndex - 1);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (inAnalysis && analysisTree && activeAnalysisNodeId) {
          handleNavigateNode(getNextNodeId(analysisTree, activeAnalysisNodeId));
        } else {
          handleNavigateMove(activeMoveIndex + 1);
        }
      } else if (e.key === 'ArrowUp' || e.key === 'Home') {
        e.preventDefault();
        if (inAnalysis && analysisTree) {
          handleNavigateNode(analysisTree.root.id);
        } else {
          handleNavigateMove(-1);
        }
      } else if (e.key === 'ArrowDown' || e.key === 'End') {
        e.preventDefault();
        if (inAnalysis && analysisTree && activeAnalysisNodeId) {
          handleNavigateNode(getLineTipId(analysisTree, activeAnalysisNodeId));
        } else {
          handleNavigateMove(displayedMoves.length - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeAnalysisNodeId, activeMoveIndex, analysisTree, displayedMoves.length, handleNavigateMove, handleNavigateNode, status, tab]);

  const handlePlayDaily = useCallback(async () => {
    setIsLoadingPuzzle(true);
    setTab('play');
    const daily = await fetchDailyPuzzle();
    if (daily) {
      const prep = preparePuzzle(daily);
      if (prep) {
        setBufferMessage("Loaded today's Lichess daily puzzle.");
        loadPreparedIntoBoard(prep, false);
        return;
      }
    }
    setBufferMessage('Could not reach Lichess daily — loaded a fresh tactical puzzle instead.');
    await loadNextPuzzle();
  }, [loadNextPuzzle, loadPreparedIntoBoard]);

  const handleResetSeenHistory = useCallback(() => {
    seenIdsRef.current = new Set();
    saveSeenIds(seenIdsRef.current);
    setSeenCount(0);
    setBufferMessage('Seen history cleared — all puzzles are available again.');
  }, []);

  const handleMarkSeen = useCallback((puzzleId: string) => {
    if (seenIdsRef.current.has(puzzleId)) return;
    seenIdsRef.current.add(puzzleId);
    saveSeenIds(seenIdsRef.current);
    setSeenCount(seenIdsRef.current.size);
  }, []);

  const handleRecordRushRun = useCallback((run: RushRunRecord) => {
    setRushHistory((prev) => [...prev, run]);
  }, []);

  const handleReplayFromHistory = useCallback(
    (entry: HistoryEntry) => {
      const prep = preparePuzzle(entry.puzzleData);
      if (prep) {
        loadPreparedIntoBoard(prep, true);
        setTab('play');
      }
    },
    [loadPreparedIntoBoard]
  );

  const handlePracticeThemeFromStats = useCallback(
    (theme: ThemeKey) => {
      updatePrefs({ activeTheme: theme });
      setTab('play');
      void loadNextPuzzle(theme, prefs.difficulty);
    },
    [loadNextPuzzle, prefs.difficulty, updatePrefs]
  );

  const activeAnalysisNode = useMemo(() => {
    if (!analysisTree || !activeAnalysisNodeId || (status !== 'solved' && status !== 'failed')) {
      return null;
    }
    return findNodeById(analysisTree.root, activeAnalysisNodeId);
  }, [activeAnalysisNodeId, analysisTree, status]);

  const currentFen = useMemo(() => {
    if (!puzzle) return new Chess().fen();
    if (activeAnalysisNode) return activeAnalysisNode.fen;
    if (activeMoveIndex < 0) {
      // Show initial game start FEN (or FEN right before trigger move for FEN-seeded puzzles)
      return puzzle.initialFen ? puzzle.startFen : new Chess().fen();
    }
    return displayedMoves[activeMoveIndex]?.fen || puzzle.puzzleFen;
  }, [activeAnalysisNode, activeMoveIndex, displayedMoves, puzzle]);

  const currentLastMove = useMemo(() => {
    if (activeAnalysisNode) {
      if (!activeAnalysisNode.parentId) return null;
      return { from: activeAnalysisNode.from, to: activeAnalysisNode.to };
    }
    if (activeMoveIndex < 0) return null;
    const node = displayedMoves[activeMoveIndex];
    if (!node) return null;
    return { from: node.from, to: node.to };
  }, [activeAnalysisNode, activeMoveIndex, displayedMoves]);

  const unseenBufferCount = useMemo(
    () => buffer.filter((p) => !seenIdsRef.current.has(p.id)).length,
    [buffer, seenCount]
  );

  const statsSummary = useMemo(() => computeStats(history), [history]);
  const isAtLiveTip = activeMoveIndex === displayedMoves.length - 1;

  const navTabs: Array<{ key: AppTab; label: string }> = [
    { key: 'play', label: 'Play' },
    { key: 'rush', label: 'Puzzle Rush' },
    { key: 'themes', label: 'Themes' },
    { key: 'history', label: 'History' },
    { key: 'stats', label: 'Stats' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0b1120] dark:text-slate-100 transition-colors">
      {/* Top Bar: 3 clean zones (wordmark — underline nav tabs — primary action) */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800/90 bg-white/95 dark:bg-[#0d1424]/95 backdrop-blur-sm">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#play"
            onClick={(e) => {
              e.preventDefault();
              setTab('play');
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            <span className="sm:hidden">Olympus</span>
            <span className="hidden sm:inline">Olympus Tactics Trainer</span>
          </a>

          <nav
            aria-label="Primary sections"
            className="flex items-center gap-4 sm:gap-7 h-full overflow-x-auto no-scrollbar"
          >
            {navTabs.map((item) => {
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative h-full inline-flex items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                    active
                      ? 'text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-blue-500 rounded-t-sm" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden sm:block w-24 shrink-0" aria-hidden="true" />
        </div>
      </header>

      <main className="flex-1">
        {tab === 'play' && (
          <PlayView
            puzzle={puzzle}
            status={status}
            isReplay={isReplay}
            isLoading={isLoadingPuzzle}
            currentFen={currentFen}
            lastMove={currentLastMove}
            hintMove={hintMove}
            wrongSquare={wrongSquarePly === activeMoveIndex ? wrongSquare : null}
            correctSquare={correctSquarePly === activeMoveIndex ? correctSquare : null}
            orientation={orientation}
            displayedMoves={displayedMoves}
            activeMoveIndex={activeMoveIndex}
            analysisTree={analysisTree}
            activeAnalysisNodeId={activeAnalysisNodeId}
            isAtLiveTip={isAtLiveTip}
            lastRatingDelta={lastRatingDelta}
            lastPlayerRatingDelta={persistentRatingDelta}
            playerRating={playerRating}
            prefs={prefs}
            bufferNotice={bufferMessage}
            hasSolutionHint={Boolean(puzzle?.solutionMoves[solutionStep])}
            onUpdatePrefs={(patch) => {
              const shouldLoadNew =
                (patch.activeTheme !== undefined && patch.activeTheme !== prefs.activeTheme) ||
                (patch.difficulty !== undefined && patch.difficulty !== prefs.difficulty);
              updatePrefs(patch);
              if (shouldLoadNew) {
                void loadNextPuzzle(patch.activeTheme, patch.difficulty);
              }
            }}
            onBoardMove={handleBoardMove}
            onHint={handleHint}
            onShowSolution={handleShowSolution}
            onNextPuzzle={() => void loadNextPuzzle()}
            onRetryPuzzle={handleRetryPuzzle}
            onFlipBoard={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            onNavigateMove={handleNavigateMove}
            onNavigateNode={handleNavigateNode}
            onDeleteVariation={handleDeleteVariation}
            onOpenThemes={() => setTab('themes')}
            onResetToMix={() => {
              updatePrefs({ activeTheme: 'mix' });
              void loadNextPuzzle('mix', prefs.difficulty);
            }}
          />
        )}

        {tab === 'rush' && (
          <PuzzleRushView
            prefs={prefs}
            buffer={buffer}
            seenIds={seenIdsRef.current}
            unseenCount={unseenBufferCount}
            isFetchingBatch={isFetchingBatch}
            rushHistory={rushHistory}
            onUpdatePrefs={updatePrefs}
            onMarkSeen={handleMarkSeen}
            onFetchBatch={(diff, nb = 50) => fetchBatchIntoBuffer('mix', diff, nb)}
            onRecordRun={handleRecordRushRun}
            onOpenNormalPlay={() => setTab('play')}
          />
        )}

        {tab === 'themes' && (
          <ThemesView
            prefs={prefs}
            onUpdatePrefs={(patch) => {
              const shouldStartImmediately =
                patch.activeTheme !== undefined || patch.difficulty !== undefined;
              updatePrefs(patch);
              if (shouldStartImmediately) {
                setTab('play');
                void loadNextPuzzle(patch.activeTheme, patch.difficulty);
              }
            }}
            bufferCount={unseenBufferCount}
            seenCount={seenCount}
            offlineBankSize={INITIAL_OFFLINE_SEED.length}
            isFetchingBatch={isFetchingBatch}
            isOnlineBuffer={isOnlineBuffer}
            bufferMessage={bufferMessage}
            onFetchBatch={() => void fetchBatchIntoBuffer(prefs.activeTheme, prefs.difficulty, 50)}
            onPlayDaily={() => void handlePlayDaily()}
            onResetSeenHistory={handleResetSeenHistory}
            onBackToPlay={() => setTab('play')}
          />
        )}

        {tab === 'history' && (
          <HistoryView
            history={history}
            bestStreak={statsSummary.bestStreak}
            onReplay={handleReplayFromHistory}
            onBackToPlay={() => setTab('play')}
          />
        )}

        {tab === 'stats' && (
          <StatsView
            history={history}
            currentRating={playerRating}
            peakRating={peakRating}
            ratingCurve={ratingCurve}
            onPracticeTheme={handlePracticeThemeFromStats}
            onBackToPlay={() => setTab('play')}
          />
        )}
      </main>
    </div>
  );
}
