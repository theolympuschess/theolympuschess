export type DifficultyKey = 'easiest' | 'easier' | 'normal' | 'harder' | 'hardest';

export interface DifficultyOption {
  key: DifficultyKey;
  label: string;
  rangeLabel: string;
  offsetLabel: string;
  ratingOffset: number;
}

export type ThemeKey =
  | 'mix'
  // Phases
  | 'opening'
  | 'middlegame'
  | 'endgame'
  | 'rookEndgame'
  | 'bishopEndgame'
  | 'pawnEndgame'
  | 'knightEndgame'
  | 'queenEndgame'
  | 'queenRookEndgame'
  // Motifs
  | 'advancedPawn'
  | 'attackingF2F7'
  | 'capturingDefender'
  | 'discoveredAttack'
  | 'doubleCheck'
  | 'exposedKing'
  | 'fork'
  | 'hangingPiece'
  | 'kingsideAttack'
  | 'pin'
  | 'queensideAttack'
  | 'sacrifice'
  | 'skewer'
  | 'trappedPiece'
  // Advanced
  | 'attraction'
  | 'clearance'
  | 'collinearMove'
  | 'discoveredCheck'
  | 'defensiveMove'
  | 'deflection'
  | 'interference'
  | 'intermezzo'
  | 'quietMove'
  | 'xRayAttack'
  | 'zugzwang'
  // Mates
  | 'mate'
  | 'mateIn1'
  | 'mateIn2'
  | 'mateIn3'
  | 'mateIn4'
  | 'mateIn5'
  // Mate themes
  | 'anastasiaMate'
  | 'arabianMate'
  | 'backRankMate'
  | 'balestraMate'
  | 'blindSwineMate'
  | 'bodenMate'
  | 'cornerMate'
  | 'doubleBishopMate'
  | 'dovetailMate'
  | 'epauletteMate'
  | 'hookMate'
  | 'killBoxMate'
  | 'pillsburysMate'
  | 'morphysMate'
  | 'operaMate'
  | 'swallowsTailMate'
  | 'triangleMate'
  | 'vukovicMate'
  | 'smotheredMate'
  // Special moves
  | 'castling'
  | 'enPassant'
  | 'promotion'
  | 'underPromotion'
  // Goals
  | 'equality'
  | 'advantage'
  | 'crushing'
  // Lengths
  | 'oneMove'
  | 'short'
  | 'long'
  | 'veryLong'
  // Origin
  | 'master'
  | 'masterVsMaster';

export type ThemeCategory =
  | 'mix'
  | 'phase'
  | 'motif'
  | 'advanced'
  | 'mate'
  | 'mateTheme'
  | 'special'
  | 'goal'
  | 'length'
  | 'origin';

export interface ThemeDefinition {
  key: ThemeKey;
  label: string;
  description: string;
  category: ThemeCategory;
  countLabel?: string;
}

export type BoardColorKey = 'stone' | 'green' | 'blue' | 'walnut' | 'maple' | 'slate';

export interface BoardPalette {
  key: BoardColorKey;
  name: string;
  light: string;
  dark: string;
  lightCoord: string;
  darkCoord: string;
  lastMoveLight: string;
  lastMoveDark: string;
  selected: string;
  legalDot: string;
  checkGlow: string;
  hintFrom: string;
  hintTo: string;
  texture?: 'stone' | 'wood' | 'matte';
}

export interface RawPuzzle {
  id: string;
  rating: number;
  plays: number;
  themes: string[];
  solution: string[];
  initialPly: number;
  gameId: string;
  clock: string;
  perf: string;
  white: string;
  whiteRating: number;
  black: string;
  blackRating: number;
  pgn: string;
  initialFen?: string;
  triggerUci?: string;
  source?: 'lichess' | 'offline';
}

export interface PuzzleMoveNode {
  ply: number; // 1-indexed move number inside full list
  san: string;
  uci: string;
  fen: string;
  from: string;
  to: string;
  isPuzzleSolution?: boolean;
  isTrigger?: boolean;
  color: 'w' | 'b';
}

export interface PreparedPuzzle extends RawPuzzle {
  startFen: string; // Position right before opponent trigger move (or initial FEN if none)
  puzzleFen: string; // Position where solver must move
  triggerMove: { from: string; to: string; san: string; uci: string } | null;
  playerColor: 'w' | 'b';
  gameMoves: PuzzleMoveNode[]; // Moves up to and including triggerMove
  solutionMoves: PuzzleMoveNode[]; // Full solution line (solver + opponent replies)
  puzzleStartIndex: number; // Index into gameMoves where puzzle starts (len - 1)
}

export type PuzzleStatus =
  | 'playing'
  | 'wrong'
  | 'correct_step'
  | 'solved'
  | 'failed';

export type AttemptResult = 'solved_first' | 'solved_retry' | 'given_up';

export interface HistoryEntry {
  index: number;
  id: string;
  rating: number;
  hiddenPlies: number;
  themes: string[];
  result: AttemptResult;
  attempts: number;
  ratingDelta: number;
  ratingAfter: number;
  timestamp: number;
  puzzleData: RawPuzzle;
  source: 'lichess' | 'offline';
}

export interface RatingPoint {
  step: number;
  rating: number;
  timestamp: number;
  puzzleId?: string;
  delta?: number;
}

export interface ThemeStat {
  key: string;
  label: string;
  attempts: number;
  solved: number;
  firstTry: number;
  givenUp: number;
  accuracy: number;
  avgRating: number;
  ratingDelta: number;
}

export interface DifficultyStat {
  key: DifficultyKey;
  label: string;
  attempts: number;
  solved: number;
  accuracy: number;
}

export interface UserPreferences {
  darkMode: boolean;
  boardColor: BoardColorKey;
  boardSize: number;
  showCoordinates: boolean;
  soundEnabled: boolean;
  rated: boolean;
  autoJumpNext: boolean;
  autoRotateThemes: boolean;
  difficulty: DifficultyKey;
  activeTheme: ThemeKey;
  hideRatingDuringSolve: boolean;
}

export type RushModeKey = '1m' | '2m' | '3m' | '4m' | '5m' | 'survival';

export interface RushModeConfig {
  key: RushModeKey;
  label: string;
  shortLabel: string;
  durationSec: number | null; // null for unlimited (Survival)
  maxStrikes: number; // 3 for timed modes, 1 for Survival
  description: string;
}

export interface RushAttempt {
  puzzleId: string;
  rating: number;
  correct: boolean;
  themes: string[];
  puzzleData: RawPuzzle;
}

export interface RushRunRecord {
  id: string;
  mode: RushModeKey;
  score: number;
  wrongCount: number;
  totalAttempted: number;
  durationUsedSec: number;
  timeRemainingSec: number | null;
  endReason: 'strikes' | 'time' | 'quit';
  attempts: RushAttempt[];
  timestamp: number;
}

export interface RushModeStat {
  mode: RushModeKey;
  label: string;
  runs: number;
  bestScore: number;
  avgScore: number;
  totalSolved: number;
  accuracy: number;
}

export interface RushStats {
  totalRuns: number;
  totalSolved: number;
  totalWrong: number;
  totalAttempted: number;
  accuracy: number;
  topScore: number;
  bestToday: number;
  avgScore: number;
  totalTimeSec: number;
  byMode: RushModeStat[];
}

export type AppTab = 'play' | 'rush' | 'themes' | 'history' | 'stats';
