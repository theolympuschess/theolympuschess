import { BoardPalette, DifficultyOption, ThemeDefinition, ThemeKey, UserPreferences } from '../types/chess';

export const DIFFICULTY_OPTIONS: DifficultyOption[] = [
  { key: 'easiest', label: 'Easiest', rangeLabel: '~800–1200', offsetLabel: 'Easiest (-600)', ratingOffset: -600 },
  { key: 'easier', label: 'Easier', rangeLabel: '~1200–1500', offsetLabel: 'Easier (-300)', ratingOffset: -300 },
  { key: 'normal', label: 'Normal', rangeLabel: '~1500–1850', offsetLabel: 'Normal', ratingOffset: 0 },
  { key: 'harder', label: 'Harder', rangeLabel: '~1850–2150', offsetLabel: 'Harder (+300)', ratingOffset: 300 },
  { key: 'hardest', label: 'Hardest', rangeLabel: '~2150+', offsetLabel: 'Hardest (+600)', ratingOffset: 600 },
];

export const THEME_DEFINITIONS: ThemeDefinition[] = [
  { key: 'mix', label: 'All Themes (Mix)', description: "A mix of everything. You don't know what to expect, so be ready for anything! Just like in real games.", category: 'mix', countLabel: '4M+' },

  // Phases
  { key: 'opening', label: 'Opening', description: 'A tactic during the first phase of the game.', category: 'phase', countLabel: '326,781' },
  { key: 'middlegame', label: 'Middlegame', description: 'A tactic during the second phase of the game.', category: 'phase', countLabel: '2,972,657' },
  { key: 'endgame', label: 'Endgame', description: 'A tactic during the last phase of the game.', category: 'phase', countLabel: '3,230,166' },
  { key: 'rookEndgame', label: 'Rook endgame', description: 'An endgame with only rooks and pawns.', category: 'phase', countLabel: '343,158' },
  { key: 'bishopEndgame', label: 'Bishop endgame', description: 'An endgame with only bishops and pawns.', category: 'phase', countLabel: '87,038' },
  { key: 'pawnEndgame', label: 'Pawn endgame', description: 'An endgame with only pawns.', category: 'phase', countLabel: '233,222' },
  { key: 'knightEndgame', label: 'Knight endgame', description: 'An endgame with only knights and pawns.', category: 'phase', countLabel: '52,874' },
  { key: 'queenEndgame', label: 'Queen endgame', description: 'An endgame with only queens and pawns.', category: 'phase', countLabel: '74,549' },
  { key: 'queenRookEndgame', label: 'Queen and Rook', description: 'An endgame with only queens, rooks, and pawns.', category: 'phase', countLabel: '48,149' },

  // Motifs
  { key: 'advancedPawn', label: 'Advanced pawn', description: 'One of your pawns is deep into the opponent position, maybe threatening to promote.', category: 'motif', countLabel: '397,078' },
  { key: 'attackingF2F7', label: 'Attacking f2 or f7', description: 'An attack focusing on the f2 or f7 pawn, such as in the fried liver opening.', category: 'motif', countLabel: '47,228' },
  { key: 'capturingDefender', label: 'Capture the defender', description: 'Removing a piece that is critical to defense of another piece, allowing the now undefended piece to be captured on a following move.', category: 'motif', countLabel: '44,010' },
  { key: 'discoveredAttack', label: 'Discovered attack', description: 'Moving a piece that previously blocked an attack by another long range piece, such as a knight out of the way of a rook.', category: 'motif', countLabel: '335,313' },
  { key: 'doubleCheck', label: 'Double check', description: "Checking with two pieces at once, as a result of a discovered attack where both the moving piece and the unveiled piece attack the opponent's king.", category: 'motif', countLabel: '33,945' },
  { key: 'exposedKing', label: 'Exposed king', description: 'A tactic involving a king with few defenders around it, often leading to checkmate.', category: 'motif', countLabel: '193,731' },
  { key: 'fork', label: 'Fork', description: 'A move where a piece attacks two or more opposing pieces simultaneously.', category: 'motif', countLabel: '853,389' },
  { key: 'hangingPiece', label: 'Hanging piece', description: 'A tactic involving an opponent piece being undefended or insufficiently defended and free to capture.', category: 'motif', countLabel: '257,326' },
  { key: 'kingsideAttack', label: 'Kingside attack', description: "An attack of the opponent's king, after they castled on the king side.", category: 'motif', countLabel: '560,549' },
  { key: 'pin', label: 'Pin', description: 'A tactic involving pins, where a piece is unable to move without revealing an attack on a higher value piece.', category: 'motif', countLabel: '393,427' },
  { key: 'queensideAttack', label: 'Queenside attack', description: "An attack of the opponent's king, after they castled on the queen side.", category: 'motif', countLabel: '96,925' },
  { key: 'sacrifice', label: 'Sacrifice', description: 'A tactic involving giving up material in the short-term, to gain an advantage again after a forced sequence of moves.', category: 'motif', countLabel: '480,074' },
  { key: 'skewer', label: 'Skewer', description: 'A motif involving a high value piece being attacked, moving out the way, and allowing a lower value piece behind it to be captured or attacked, the inverse of a pin.', category: 'motif', countLabel: '145,931' },
  { key: 'trappedPiece', label: 'Trapped piece', description: 'A piece is unable to escape capture as it has limited moves.', category: 'motif', countLabel: '75,011' },

  // Advanced
  { key: 'attraction', label: 'Attraction', description: 'An exchange or sacrifice encouraging or forcing an opponent piece to a square that allows a follow-up tactic.', category: 'advanced', countLabel: '232,276' },
  { key: 'clearance', label: 'Clearance', description: 'A move, often with tempo, that clears a square, file or diagonal for a follow-up tactical idea.', category: 'advanced', countLabel: '84,164' },
  { key: 'collinearMove', label: 'Collinear move', description: 'Two opposing pieces face each other, and one slides along the line of attack without capturing the enemy piece.', category: 'advanced', countLabel: '7,907' },
  { key: 'discoveredCheck', label: 'Discovered check', description: 'Move a piece to reveal a check from a hidden attacking piece, which often leads to a decisive advantage.', category: 'advanced', countLabel: '108,803' },
  { key: 'defensiveMove', label: 'Defensive move', description: 'A precise move or sequence of moves that is needed to avoid losing material or another advantage.', category: 'advanced', countLabel: '388,553' },
  { key: 'deflection', label: 'Deflection', description: 'A move that distracts an opposing piece from another duty that it performs, such as guarding a key square. Sometimes also called "overloading".', category: 'advanced', countLabel: '280,543' },
  { key: 'interference', label: 'Interference', description: 'Moving a piece between two opponent pieces to leave one or both opponent pieces undefended, such as a knight on a defended square between two rooks.', category: 'advanced', countLabel: '23,925' },
  { key: 'intermezzo', label: 'Intermezzo', description: 'Instead of playing the expected move, first interpose another move posing an immediate threat that the opponent must answer. Also known as "Zwischenzug" or "In between".', category: 'advanced', countLabel: '80,395' },
  { key: 'quietMove', label: 'Quiet move', description: 'A move that does not check, capture, or create an immediate threat to capture. Instead, it prepares a hidden and unavoidable threat for a later move.', category: 'advanced', countLabel: '266,708' },
  { key: 'xRayAttack', label: 'X-Ray attack', description: 'A piece attacks or defends a square, through an enemy piece.', category: 'advanced', countLabel: '22,907' },
  { key: 'zugzwang', label: 'Zugzwang', description: 'The opponent is limited in the moves they can make, and all moves worsen their position.', category: 'advanced', countLabel: '66,164' },

  // Mates
  { key: 'mate', label: 'Checkmate', description: 'Win the game with style.', category: 'mate', countLabel: '2,016,780' },
  { key: 'mateIn1', label: 'Mate in 1', description: 'Deliver checkmate in one move.', category: 'mate', countLabel: '933,285' },
  { key: 'mateIn2', label: 'Mate in 2', description: 'Deliver checkmate in two moves.', category: 'mate', countLabel: '841,696' },
  { key: 'mateIn3', label: 'Mate in 3', description: 'Deliver checkmate in three moves.', category: 'mate', countLabel: '205,126' },
  { key: 'mateIn4', label: 'Mate in 4', description: 'Deliver checkmate in four moves.', category: 'mate', countLabel: '30,174' },
  { key: 'mateIn5', label: 'Mate in 5 or more', description: 'Figure out a long mating sequence.', category: 'mate', countLabel: '6,492' },

  // Mate themes
  { key: 'anastasiaMate', label: "Anastasia's mate", description: 'A knight and rook or queen team up to trap the opposing king between the side of the board and a friendly piece.', category: 'mateTheme', countLabel: '7,730' },
  { key: 'arabianMate', label: 'Arabian mate', description: 'A knight and a rook team up to trap the opposing king on a corner of the board.', category: 'mateTheme', countLabel: '7,763' },
  { key: 'backRankMate', label: 'Back rank mate', description: 'Checkmate the king on the home rank, when it is trapped there by its own pieces.', category: 'mateTheme', countLabel: '213,847' },
  { key: 'balestraMate', label: 'Balestra mate', description: 'A bishop delivers the checkmate, while a queen blocks the remaining escape squares.', category: 'mateTheme', countLabel: '1,368' },
  { key: 'blindSwineMate', label: 'Blind Swine mate', description: 'Two rooks team up to mate the king in an area of 2 by 2 squares.', category: 'mateTheme', countLabel: '6,361' },
  { key: 'bodenMate', label: "Boden's mate", description: 'Two attacking bishops on criss-crossing diagonals deliver mate to a king obstructed by friendly pieces.', category: 'mateTheme', countLabel: '3,868' },
  { key: 'cornerMate', label: 'Corner mate', description: 'Confine the king to the corner using a rook or queen, and use a knight to deliver the checkmate.', category: 'mateTheme', countLabel: '10,779' },
  { key: 'doubleBishopMate', label: 'Double bishop mate', description: 'Two attacking bishops on adjacent diagonals deliver mate to a king obstructed by friendly pieces.', category: 'mateTheme', countLabel: '3,833' },
  { key: 'dovetailMate', label: 'Dovetail mate', description: 'A queen delivers mate to an adjacent king, whose only two escape squares are obstructed by friendly pieces.', category: 'mateTheme', countLabel: '4,196' },
  { key: 'epauletteMate', label: 'Epaulette mate', description: 'Two adjacent escape squares for a checked king are occupied by other pieces.', category: 'mateTheme', countLabel: '22,645' },
  { key: 'hookMate', label: 'Hook mate', description: "Checkmate using a rook, knight, and pawn, where an opposing pawn blocks the king's escape.", category: 'mateTheme', countLabel: '11,091' },
  { key: 'killBoxMate', label: 'Kill box mate', description: 'A rook is next to the enemy king and supported by a queen that also blocks the king escape squares, catching it in a 3 by 3 kill box.', category: 'mateTheme', countLabel: '5,519' },
  { key: 'pillsburysMate', label: "Pillsbury's mate", description: 'A rook delivers checkmate to the king, while a bishop helps confine it.', category: 'mateTheme', countLabel: '67,642' },
  { key: 'morphysMate', label: "Morphy's mate", description: 'A bishop delivers checkmate to the king, while a rook helps confine it.', category: 'mateTheme', countLabel: '7,132' },
  { key: 'operaMate', label: 'Opera mate', description: 'Check the king with a rook and use a bishop to defend the rook.', category: 'mateTheme', countLabel: '63,940' },
  { key: 'swallowsTailMate', label: "Swallow's tail mate", description: "A checkmate pattern that visually resembles the appearance of a swallow's tail, similar to a V shape.", category: 'mateTheme', countLabel: '8,398' },
  { key: 'triangleMate', label: 'Triangle mate', description: 'The queen and rook, one square away from the enemy king, are on the same rank or file, separated by one square, forming a triangle.', category: 'mateTheme', countLabel: '7,854' },
  { key: 'vukovicMate', label: 'Vuković mate', description: 'A rook and knight team up to mate the king. The rook delivers mate while supported by a third piece, and the knight blocks escape squares.', category: 'mateTheme', countLabel: '2,487' },
  { key: 'smotheredMate', label: 'Smothered mate', description: 'A checkmate delivered by a knight in which the mated king is unable to move because it is surrounded (or smothered) by its own pieces.', category: 'mateTheme', countLabel: '25,229' },

  // Special moves
  { key: 'castling', label: 'Castling', description: 'Bring the king to safety, and deploy the rook for attack.', category: 'special', countLabel: '2,701' },
  { key: 'enPassant', label: 'En passant', description: 'A tactic involving the en passant rule, where a pawn can capture an opposing pawn that has just moved next to it with its initial two-square move.', category: 'special', countLabel: '9,086' },
  { key: 'promotion', label: 'Promotion', description: 'Promote one of your pawns to a queen, rook or minor piece.', category: 'special', countLabel: '154,673' },
  { key: 'underPromotion', label: 'Underpromotion', description: 'Promotion to a knight, bishop, or rook.', category: 'special', countLabel: '1,201' },

  // Goals
  { key: 'equality', label: 'Equality', description: 'Come back from a losing position, and secure a draw or a balanced position. (eval ≤ 200cp)', category: 'goal', countLabel: '43,033' },
  { key: 'advantage', label: 'Advantage', description: 'Seize your chance to get a decisive advantage. (200cp ≤ eval ≤ 600cp)', category: 'goal', countLabel: '1,915,138' },
  { key: 'crushing', label: 'Crushing', description: 'Spot the opponent blunder to obtain a crushing advantage. (eval ≥ 600cp)', category: 'goal', countLabel: '2,500,846' },

  // Lengths
  { key: 'oneMove', label: 'One-move puzzle', description: 'A puzzle that is only one move long.', category: 'length', countLabel: '980,556' },
  { key: 'short', label: 'Short puzzle', description: 'Two moves to win.', category: 'length', countLabel: '3,304,834' },
  { key: 'long', label: 'Long puzzle', description: 'Three moves to win.', category: 'length', countLabel: '1,666,390' },
  { key: 'veryLong', label: 'Very long puzzle', description: 'Four moves or more to win.', category: 'length', countLabel: '523,998' },

  // Origin
  { key: 'master', label: 'Master games', description: 'Puzzles from games played by titled players.', category: 'origin', countLabel: '853,649' },
  { key: 'masterVsMaster', label: 'Master vs Master games', description: 'Puzzles from games between two titled players.', category: 'origin', countLabel: '77,978' },
];

export const THEME_SECTIONS: Array<{
  title: string;
  keys: ThemeKey[];
}> = [
  {
    title: 'Recommended',
    keys: ['mix'],
  },
  {
    title: 'Phases',
    keys: [
      'opening', 'middlegame', 'endgame', 'rookEndgame', 'bishopEndgame',
      'pawnEndgame', 'knightEndgame', 'queenEndgame', 'queenRookEndgame',
    ],
  },
  {
    title: 'Motifs',
    keys: [
      'advancedPawn', 'attackingF2F7', 'capturingDefender', 'discoveredAttack',
      'doubleCheck', 'exposedKing', 'fork', 'hangingPiece', 'kingsideAttack',
      'pin', 'queensideAttack', 'sacrifice', 'skewer', 'trappedPiece',
    ],
  },
  {
    title: 'Advanced',
    keys: [
      'attraction', 'clearance', 'collinearMove', 'discoveredCheck',
      'defensiveMove', 'deflection', 'interference', 'intermezzo',
      'quietMove', 'xRayAttack', 'zugzwang',
    ],
  },
  {
    title: 'Mates',
    keys: ['mate', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5'],
  },
  {
    title: 'Mate themes',
    keys: [
      'anastasiaMate', 'arabianMate', 'backRankMate', 'balestraMate',
      'blindSwineMate', 'bodenMate', 'cornerMate', 'doubleBishopMate',
      'dovetailMate', 'epauletteMate', 'hookMate', 'killBoxMate',
      'pillsburysMate', 'morphysMate', 'operaMate', 'swallowsTailMate',
      'triangleMate', 'vukovicMate', 'smotheredMate',
    ],
  },
  {
    title: 'Special moves',
    keys: ['castling', 'enPassant', 'promotion', 'underPromotion'],
  },
  {
    title: 'Goals',
    keys: ['equality', 'advantage', 'crushing', 'mate'],
  },
  {
    title: 'Lengths',
    keys: ['oneMove', 'short', 'long', 'veryLong'],
  },
  {
    title: 'Origin',
    keys: ['master', 'masterVsMaster'],
  },
];

export const THEME_MAP: Record<string, ThemeDefinition> = Object.fromEntries(
  THEME_DEFINITIONS.map((t) => [t.key, t])
);

export const EXTRA_THEME_LABELS: Record<string, string> = {
  superGM: 'Super GM',
  removingDefender: 'Capture the defender',
};

export const BOARD_PALETTES: BoardPalette[] = [
  {
    key: 'stone',
    name: 'Parchment',
    light: '#c9c2a8',
    dark: '#877861',
    lightCoord: '#5a4e3b',
    darkCoord: '#ece7d5',
    lastMoveLight: '#b3bc45',
    lastMoveDark: '#829132',
    selected: 'rgba(20, 85, 30, 0.5)',
    legalDot: 'rgba(20, 85, 30, 0.35)',
    checkGlow: 'radial-gradient(ellipse at center, rgba(255,0,0,0.92) 0%, rgba(231,0,0,0.75) 28%, rgba(169,0,0,0) 78%)',
    hintFrom: 'rgba(37, 99, 235, 0.45)',
    hintTo: 'rgba(37, 99, 235, 0.65)',
    texture: 'stone',
  },
  {
    key: 'green',
    name: 'Classic Green',
    light: '#eeeed2',
    dark: '#769656',
    lightCoord: '#5f7d41',
    darkCoord: '#eeeed2',
    lastMoveLight: '#f6f669',
    lastMoveDark: '#baca44',
    selected: 'rgba(250, 204, 21, 0.48)',
    legalDot: 'rgba(15, 23, 42, 0.25)',
    checkGlow: 'radial-gradient(ellipse at center, rgba(255,0,0,0.9) 0%, rgba(231,0,0,0.7) 28%, rgba(169,0,0,0) 78%)',
    hintFrom: 'rgba(59, 130, 246, 0.42)',
    hintTo: 'rgba(59, 130, 246, 0.65)',
    texture: 'matte',
  },
  {
    key: 'blue',
    name: 'Blue',
    light: '#dee3e6',
    dark: '#6c8ea4',
    lightCoord: '#4d6f86',
    darkCoord: '#eff3f5',
    lastMoveLight: '#b9e2ff',
    lastMoveDark: '#69a8d8',
    selected: 'rgba(37, 99, 235, 0.4)',
    legalDot: 'rgba(15, 23, 42, 0.25)',
    checkGlow: 'radial-gradient(ellipse at center, rgba(255,0,0,0.92) 0%, rgba(220,38,38,0.72) 28%, rgba(169,0,0,0) 78%)',
    hintFrom: 'rgba(245, 158, 11, 0.45)',
    hintTo: 'rgba(245, 158, 11, 0.68)',
    texture: 'matte',
  },
  {
    key: 'walnut',
    name: 'Walnut',
    light: '#f0d9b5',
    dark: '#b58863',
    lightCoord: '#946a47',
    darkCoord: '#f0d9b5',
    lastMoveLight: '#cdd26a',
    lastMoveDark: '#aaa23a',
    selected: 'rgba(20, 85, 30, 0.45)',
    legalDot: 'rgba(20, 85, 30, 0.3)',
    checkGlow: 'radial-gradient(ellipse at center, rgba(255,0,0,0.92) 0%, rgba(231,0,0,0.72) 28%, rgba(169,0,0,0) 78%)',
    hintFrom: 'rgba(37, 99, 235, 0.42)',
    hintTo: 'rgba(37, 99, 235, 0.62)',
    texture: 'wood',
  },
  {
    key: 'maple',
    name: 'Maple',
    light: '#edd6b0',
    dark: '#9b6a46',
    lightCoord: '#7c5030',
    darkCoord: '#f5e6ca',
    lastMoveLight: '#d8db74',
    lastMoveDark: '#b2a644',
    selected: 'rgba(22, 101, 52, 0.45)',
    legalDot: 'rgba(20, 40, 20, 0.28)',
    checkGlow: 'radial-gradient(ellipse at center, rgba(255,0,0,0.92) 0%, rgba(231,0,0,0.72) 28%, rgba(169,0,0,0) 78%)',
    hintFrom: 'rgba(14, 165, 233, 0.42)',
    hintTo: 'rgba(14, 165, 233, 0.65)',
    texture: 'wood',
  },
  {
    key: 'slate',
    name: 'Slate',
    light: '#9aa8b8',
    dark: '#526071',
    lightCoord: '#344150',
    darkCoord: '#cfd8e3',
    lastMoveLight: '#769c77',
    lastMoveDark: '#4d734f',
    selected: 'rgba(59, 130, 246, 0.46)',
    legalDot: 'rgba(15, 23, 42, 0.34)',
    checkGlow: 'radial-gradient(ellipse at center, rgba(255,36,36,0.92) 0%, rgba(220,38,38,0.75) 30%, rgba(169,0,0,0) 78%)',
    hintFrom: 'rgba(250, 204, 21, 0.42)',
    hintTo: 'rgba(250, 204, 21, 0.68)',
    texture: 'matte',
  },
];

export const BOARD_PALETTE_MAP: Record<string, BoardPalette> = Object.fromEntries(
  BOARD_PALETTES.map((p) => [p.key, p])
);

export const ROTATABLE_THEMES: ThemeKey[] = THEME_DEFINITIONS
  .map((t) => t.key)
  .filter((k) => k !== 'mix');

export const DEFAULT_PREFERENCES: UserPreferences = {
  darkMode: true,
  boardColor: 'stone',
  boardSize: 660,
  showCoordinates: true,
  soundEnabled: true,
  rated: true,
  autoJumpNext: false,
  autoRotateThemes: true,
  difficulty: 'normal',
  activeTheme: 'mix',
  hideRatingDuringSolve: false,
};

export const INITIAL_RATING = 1500;
