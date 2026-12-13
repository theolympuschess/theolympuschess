export type Color = 'w' | 'b';

export interface LichessPlayer {
  name: string;
  id?: string;
  color: 'white' | 'black';
  rating?: number;
  title?: string;
}

export interface RawLichessPuzzle {
  game: {
    id: string;
    perf?: { key: string; name: string };
    rated?: boolean;
    players?: LichessPlayer[];
    pgn: string;
    clock?: string;
  };
  puzzle: {
    id: string;
    rating: number;
    plays?: number;
    solution: string[];
    themes: string[];
    initialPly: number;
    fen?: string;
    lastMove?: string;
  };
  source?: 'lichess-batch' | 'lichess-next' | 'lichess-daily' | 'lichess-hf-mirror' | 'bundled-seed';
}

export interface ReplayMove {
  san: string;
  uci: string;
  from: string;
  to: string;
  fenAfter: string;
  plyNumber: number; // 1-based ply index in the full game
  fullMoveNumber: number;
  color: Color;
  origin: 'hidden-prefix' | 'user' | 'opponent';
}

export interface PreparedTactic {
  raw: RawLichessPuzzle;
  id: string;
  gameId: string;
  rating: number;
  themes: string[];
  /** The FEN shown on the frozen board during solving */
  frozenFen: string;
  /** The FEN right at the moment the user must find the first solution move */
  startFen: string;
  /** Color to move at startFen (the player's side) */
  playerColor: Color;
  /** Requested hidden plies vs actual available hidden plies */
  requestedHiddenPlies: number;
  actualHiddenPlies: number;
  /** The hidden moves played from frozenFen to startFen */
  hiddenMoves: ReplayMove[];
  /** Expected alternating solution UCI moves starting from startFen */
  solutionUci: string[];
  /** Pre-computed expected solution SAN moves matching solutionUci */
  solutionSan: string[];
}

export type TacticStatus = 'solving' | 'solved' | 'given_up';

export type FeedbackKind = 'none' | 'correct_more' | 'wrong' | 'solved' | 'given_up' | 'info';

export interface TacticFeedback {
  kind: FeedbackKind;
  message: string;
  lastReplySan?: string;
  wrongMoveSan?: string;
}

export interface ActiveTacticState {
  tactic: PreparedTactic;
  tacticNumber: number;
  status: TacticStatus;
  /** Index into tactic.solutionUci (always even when waiting for user input) */
  solutionStep: number;
  /** Current hidden board FEN (advances with user + opponent moves) */
  currentFen: string;
  /** All moves played since frozenFen (hidden prefix + played solution moves) */
  movesSinceFrozen: ReplayMove[];
  /** Number of wrong attempts on the current tactic */
  mistakes: number;
  /** True if the user solved on the first try with 0 mistakes */
  perfect: boolean;
  feedback: TacticFeedback;
  /** Replay scrubber index (0 = frozenFen, movesSinceFrozen.length = final) */
  replayIndex: number;
  startedAt: number;
  finishedAt?: number;
}

export type DifficultyKey = 'easiest' | 'easier' | 'normal' | 'harder' | 'hardest';
export type ThemeMode = 'light' | 'dark';

export interface AppSettings {
  hiddenPlies: number;
  boardSize: number;
  difficulty: DifficultyKey;
  angle: string;
  autoRotateAngles: boolean;
  hideLegalCircles: boolean;
  showCoordinates: boolean;
  soundEnabled: boolean;
  autoNextOnSolve: boolean;
  flipByDefault: boolean;
  theme: ThemeMode;
}

export interface HistoryEntry {
  id: string;
  gameId: string;
  tacticNumber: number;
  rating: number;
  themes: string[];
  hiddenPlies: number;
  mistakes: number;
  result: 'solved' | 'given_up';
  timestamp: number;
  raw: RawLichessPuzzle;
}

export interface StatsData {
  totalPlayed: number;
  solved: number;
  perfectStreak: number;
  bestStreak: number;
  currentStreak: number;
}
