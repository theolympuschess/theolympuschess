import type { RawLichessPuzzle } from './types';

/**
 * Verified real Lichess puzzles fetched directly from https://lichess.org/api/puzzle/*.
 * Used only as an instant zero-latency starter cushion when opening the app cold
 * or if the browser is offline / waiting out a Lichess HTTP 429 cooldown.
 * All subsequent puzzles stream directly from Lichess in real time.
 */
export const BUNDLED_SEED_PUZZLES: RawLichessPuzzle[] = [
  {
    source: 'bundled-seed',
    game: {
      id: 'Zz29XfKm',
      perf: { key: 'rapid', name: 'Rapid' },
      rated: true,
      players: [
        { name: 'playerok', id: 'playerok', color: 'white', rating: 1924 },
        { name: 'Mess-Mend', id: 'mess-mend', color: 'black', rating: 1824 },
      ],
      pgn: 'd4 g6 f4 Bg7 Nf3 e6 e4 c6 Bd3 Ne7 O-O O-O c4 d6 Nc3 Nd7 e5 dxe5 fxe5 Nf5 Bxf5 exf5 Bg5 f6 exf6 Bxf6 Bxf6 Rxf6 Re1 Nb6 d5 Nxc4 Qd4 Rd6 Qxc4 cxd5 Nxd5 Rxd5 Rad1 Be6 Ng5 Qxg5 Rxd5 Bxd5 Qxd5+ Kg7',
      clock: '10+0',
    },
    puzzle: {
      id: '23hKO',
      rating: 1588,
      plays: 21037,
      solution: ['d5b7', 'g7h6', 'b7a8'],
      themes: ['endgame', 'short', 'crushing', 'fork'],
      fen: 'r7/pp4kp/6p1/3Q1pq1/8/8/PP4PP/4R1K1 w - - 1 1',
      lastMove: 'g8g7',
      initialPly: 45,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'Kltc6VgV',
      perf: { key: 'classical', name: 'Classical' },
      rated: true,
      players: [
        { name: 'Casper047', id: 'casper047', color: 'white', rating: 1813 },
        { name: 'etiennevantheemsche', id: 'etiennevantheemsche', color: 'black', rating: 1776 },
      ],
      pgn: 'e4 e6 d4 d5 exd5 exd5 Bd3 Nf6 Bf4 c6 Nf3 Be6 Nbd2 Nbd7 Qe2 Be7 O-O O-O Ne5 Re8 Ndf3 Ng4 c3 Ngxe5 Nxe5 Nxe5 dxe5 a6 Qc2 g6 Qd2 c5 Bh6 b5 f4 f5 exf6 Bxf6 f5 Bf7 fxg6 hxg6 Qf4 Re6 Rf3 Qe7 Raf1 Re8 Qg3 d4 Bxg6 Bxg6 Qxg6+ Bg7 Qxg7+ Qxg7 Bxg7 Kxg7 Rg3+ Rg6 Rxg6+ Kxg6 cxd4 cxd4 Rd1 Rd8 Rd3 Kf5 Kf2 Ke4 Ke2 Rh8 h3 a5 b3 b4 g4 Rc8 Kd2',
      clock: '15+15',
    },
    puzzle: {
      id: 'tAG8m',
      rating: 1771,
      plays: 82531,
      solution: ['c8c3', 'd3c3', 'b4c3'],
      themes: ['endgame', 'short', 'rookEndgame', 'crushing'],
      fen: '2r5/8/8/p7/1p1pk1P1/1P1R3P/P2K4/8 b - - 1 1',
      lastMove: 'e2d2',
      initialPly: 78,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'M4SEVvx2',
      perf: { key: 'blitz', name: 'Blitz' },
      rated: true,
      players: [
        { name: 'hossein_babaee', id: 'hossein_babaee', color: 'white', rating: 2577 },
        { name: 'Viacheslav_Rozhkov', title: 'FM', id: 'viacheslav_rozhkov', color: 'black', rating: 2538 },
      ],
      pgn: 'Nf3 d5 g3 Nf6 Bg2 Nc6 O-O e5 d4 e4 Ne5 Bd6 Nxc6 bxc6 c4 O-O Nc3 Be6 Bg5 h6 Bxf6 Qxf6 Qa4 Qxd4 Qxc6 Qxc4 Qxc4 dxc4 Nxe4 Rab8 Nxd6 cxd6 b3 c3 Rac1 Rfc8 Rfd1 Rb6 Rd3 c2 Rd2 Bf5 e4 Be6 Rcxc2 Rbc6 Rxc6 Rxc6 h3 Rc1+ Kh2 g6 f4 Ra1 g4 Kg7 f5 Bc8 Rxd6 Rxa2 f6+ Kh7 Rd8 Be6 Rb8 g5 e5',
      clock: '3+0',
    },
    puzzle: {
      id: 'dLqxS',
      rating: 1345,
      plays: 2955,
      solution: ['e6d5', 'h2g1', 'a2g2'],
      themes: ['pin', 'short', 'crushing', 'endgame'],
      initialPly: 66,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'cya8MYij',
      perf: { key: 'blitz', name: 'Blitz' },
      rated: true,
      players: [
        { name: 'jack2212', id: 'jack2212', color: 'white', rating: 2401 },
        { name: 'RichardAlejandro9006', title: 'IM', id: 'richardalejandro9006', color: 'black', rating: 2250 },
      ],
      pgn: 'Nf3 d5 d4 Nf6 g3 c6 Bg2 Bf5 O-O h6 Nh4 Bh7 Re1 Nbd7 Nc3 e6 e4 dxe4 Nxe4 Be7 c3 O-O Nxf6+ Bxf6 Nf3 Re8 Qe2 e5 dxe5 Nxe5 Be3 Nd3 Red1 Qd7 Bf1 Rad8 Qd2 c5 Ne1 c4 Bxa7 b5 Be3 Qg4 Nxd3 Bxd3 Qe1 b4 Bxd3 cxd3 Rac1 bxc3 bxc3 Qc4 Qd2 Re7 Bd4 Bxd4 cxd4 Qxd4 Re1 Red7 Rcd1 Qa4 Re3 Qa3 h4 h5 Re5 g6 Re3 Rd4 Rde1 Kg7 Rf3 R8d7 Rfe3 Ra4 Rd1 Rad4 Re8 Rc4 Qe3 Qc3 a4 d2 Kg2',
      clock: '3+2',
    },
    puzzle: {
      id: 'nHtII',
      rating: 1539,
      plays: 498,
      solution: ['c3e3', 'e8e3', 'c4c1'],
      themes: ['clearance', 'endgame', 'master', 'short', 'crushing'],
      initialPly: 86,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'dO8t9YOQ',
      perf: { key: 'blitz', name: 'Blitz' },
      rated: true,
      players: [
        { name: 'fighter2005', color: 'white', rating: 2407 },
        { name: 'Edelalgarcia', color: 'black', rating: 1842 },
      ],
      pgn: 'e4 e5 Nf3 Nc6 d4 exd4 Bc4 d6 c3 dxc3 Nxc3 Bg4 O-O Bxf3 Qxf3 Ne5 Qe2 Nxc4 Qxc4 Nf6 f4 Be7 e5 Nd7 e6 fxe6 Qxe6 Nc5 Qc4 Qd7 b4 Na6 Nd5 O-O-O Be3 Kb8 Qd4 c5 bxc5 dxc5 Qe5+ Kc8 Nxe7+ Qxe7 Qxe7 Rhe8 Qg5',
    },
    puzzle: {
      id: 'cRxmK',
      rating: 1157,
      plays: 402,
      solution: ['d5e7', 'd7e7', 'e5e7'],
      themes: ['crushing', 'middlegame', 'short'],
      initialPly: 41,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'mAHh2bVs',
      perf: { key: 'blitz', name: 'Blitz' },
      rated: true,
      players: [
        { name: 'baba2000', color: 'white', rating: 1732 },
        { name: 'novi77', color: 'black', rating: 1748 },
      ],
      pgn: 'c4 c5 f4 Nc6 e4 e6 Nf3 Nf6 Bd3 d5 e5 Nd7 Ng5 h6 Nf3 f6 Bg6+ Ke7 O-O fxe5 Nxe5 Ndxe5 fxe5 Nxe5 d4 Nxg6 Qh5 Qe8 cxd5 b6 dxe6 Bxe6 d5 Kd6 dxe6 Qxe6 Nc3 Kc6 Bf4 Nxf4 Rxf4 Rd8 Qf3+ Kc7 Rf7+ Be7 Nb5+ Kb8 Qf4+ Bd6 Nxd6 Rxd6 Rd1 Rd8 Rxg7 Qe2 Rf1 Qxb2 Qf7 R8d7 Qf8+ Kc7 Rxd7+ Rxd7 Qf4+ Kb7 Qxh6 Qd4+ Kh1 a5 h4 Ka6 Qg6 Rg7 Qh5 Qe4 Qf3 Qxh4+ Kg1 Rh7 a4 Qh2+ Kf2 Qh4+ Kg1 Qd4+ Qf2 Qxa4 Qe2+ Qb5 Qe4 Rd7 Qa8+ Ra7 Qc8+ Rb7 Rf7 Qb1+ Kh2 Qe4 Qa8+ Kb5 Qxb7 Qxb7 Rxb7 c4 g4 c3 g5 c2 Rc7 Kb4 Rxc2 a4 g6 a3 g7 Kb3 Rf2 a2 Rxa2 Kxa2 g8=Q+',
    },
    puzzle: {
      id: 'cRvoI',
      rating: 2034,
      plays: 3151,
      solution: ['f4d6', 'd8d6', 'f1f8', 'd6d8', 'f8d8'],
      themes: ['clearance', 'endgame', 'long', 'mate', 'mateIn3', 'sacrifice'],
      initialPly: 57,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'qLBLFuTL',
      perf: { key: 'blitz', name: 'Blitz' },
      rated: true,
      players: [
        { name: 'madcosbad', color: 'white', rating: 1842 },
        { name: 'madarauchihasage', color: 'black', rating: 1888 },
      ],
      pgn: 'd4 Nf6 c4 d5 Nf3 g6 Bg5 Bg7 e3 c6 Be2 dxc4 Bxc4 Bg4 Nbd2 Nbd7 h3 Bxf3 Nxf3 O-O O-O Qb6 Bb3 a5 Nd2 Qb5 Bh4 a4 Bc4 Qa5 e4 b5 Bd3 Qb4 Nf3 Qxb2 Re1 Qa3 d5 cxd5 exd5 Nxd5 Bxb5 Nc3 Qxd7 Nxb5 Qxb5 Bxa1 Rxa1 Rab8 Qe5 f6 Qe6+ Kg7 Bg3 Qb2 Qxe7+ Rf7 Qe1 Rb6 Bf4 Rfb7 Be3 Qxa1 Qxa1 Rb1+ Qxb1 Rxb1+ Kh2 Ra1 Nd4 Rxa2 Ne6+ Kf7 Nc5 a3 Ne4 Rc2 Bd4 Rc4 Nd6+ Ke6 Nxc4 Kd5 Nxa3 Kxd4 Nb5+',
    },
    puzzle: {
      id: 'cS5P4',
      rating: 1591,
      plays: 44,
      solution: ['b2a1', 'e1a1', 'b6b1', 'a1b1', 'b7b1'],
      themes: ['advantage', 'clearance', 'fork', 'long', 'middlegame', 'sacrifice'],
      initialPly: 62,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'LJ8mq9Vr',
      perf: { key: 'rapid', name: 'Rapid' },
      rated: true,
      players: [
        { name: 'destiny97', color: 'white', rating: 1764 },
        { name: 'fahimmd', color: 'black', rating: 1769 },
      ],
      pgn: 'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 d3 Qh4+ g3 Nxg3 Nf3 Qh5 Nxd5 Na6 Nf4 Qh6 Ne2 Bb4+ c3 Bxc3+ bxc3 Qc6 Nxg3 Bg4 Be2 O-O-O Nd4 Qxc3+ Bd2 Qxd4 Bxg4+ Kb8 Rb1 Qxe5+ Ne4 Rxd3 Be2 Qxe4 Rf1 Re8 Rf4 Qh1+ Rf1 Qxh2 Rf2 Qg1+ Rf1 Qg3+ Rf2 g5 Kf1 Red8 Rf3 Rxf3+ Bxf3 Qh3+ Kf2 Qh2+ Bg2 h5 Rxb7+ Kc8 Qc1 Rd7 Rxa7 h4 Ra8+ Nb8 Qb2 Rxd2+ Qxd2 h3 Qxg5 hxg2 Qxg2 Qf4+ Qf3 Qd4+ Qe3 Qh4+ Qg3',
    },
    puzzle: {
      id: 'cRsl4',
      rating: 1844,
      plays: 565,
      solution: ['e5e4', 'e1g1', 'e4d4', 'f1f2', 'd3d2', 'd1d2', 'd4d2'],
      themes: ['crushing', 'exposedKing', 'hangingPiece', 'middlegame', 'pin', 'veryLong'],
      initialPly: 38,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'F5lEq9YR',
      perf: { key: 'blitz', name: 'Blitz' },
      rated: true,
      players: [
        { name: 'paddi245', color: 'white', rating: 1791 },
        { name: 'A8ZARUBIN', color: 'black', rating: 1752 },
      ],
      pgn: 'e4 e6 Nf3 Nf6 d3 c6 Bg5 Be7 Nc3 h6 Bh4 g5 Bg3 Qb6 Na4 Qc7 Bxc7 g4 Ne5 d6 Nxg4 Nxg4 Qxg4 e5 Bxb8 Bxg4 Bc7 b6 f3 Be6 Nc3 Rc8 Bxd6 Bxd6 O-O-O b5 Kb1 b4 Ne2 a5 d4 f6 d5 Bd7 dxc6 Bxc6 Rxd6 Bb5 Rxf6 Ke7 Rb6 Be8 Ng3 Bf7 Ra6 Rc7 Rxa5 Rhc8 Bd3 Bc4 Rxe5+ Kf6 f4 Bxd3 cxd3 b3 axb3 Rc2 Rf5+ Kg6 Rd5 Rxg2 Rd4 Ra8 Ra4 Rc8 Rc1 Rd8 Ra6+ Kh7 Rc7+ Kg8 Rxh6 Rg1+ Ka2 Ra8+',
    },
    puzzle: {
      id: 'cRp8t',
      rating: 915,
      plays: 286,
      solution: ['d8a8', 'c7a7', 'a8a7', 'h6a6', 'a7a6'],
      themes: ['endgame', 'long', 'mate', 'mateIn3'],
      initialPly: 84,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'R2f0CZG9',
      perf: { key: 'rapid', name: 'Rapid' },
      rated: true,
      players: [
        { name: 'AaC2009', color: 'white', rating: 1787 },
        { name: 'Mromerdurmaz', color: 'black', rating: 1873 },
      ],
      pgn: 'e4 e5 Nc3 d6 f4 Nc6 fxe5 Nxe5 d4 Bg4 Be2 Bxe2 Qxe2 Nc6 Nf3 Nf6 O-O Be7 Qb5 Qc8 d5 a6 Qa4 b5 Qb3 Na5 Qb4 Nc4 b3 Nb6 Bb2 Qd7 Ne2 c5 Qa5 Bd8 Ng5 b4 Bxf6 gxf6 Nh3 Rg8 Nhf4 Nxd5 Qa4 Ne3 Qxd7+ Kxd7 Rf2 Nxc2 Rc1 Na3 Nd5 Re8 Ng3 Re6 Nh5 f5 Rxf5 Kc6 Re1 Nc2 Re2 Nd4 Ref2 Nxf5 Rxf5 Rxe4 Nhf6 Bxf6 Nxf6 Re5 Rf2 a5 Ng4 Re1+',
    },
    puzzle: {
      id: 'cS4gT',
      rating: 1251,
      plays: 821,
      solution: ['f4d5', 'd8a5', 'd5f6', 'e8e7', 'f6d7'],
      themes: ['advantage', 'fork', 'long', 'middlegame', 'sacrifice'],
      initialPly: 43,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'AzUYGxAR',
      perf: { key: 'blitz', name: 'Blitz' },
      rated: true,
      players: [
        { name: 'wfAnasta', color: 'white', rating: 2266 },
        { name: 'donskoy52', color: 'black', rating: 2397 },
      ],
      pgn: 'e4 e6 d4 d5 Nd2 c5 exd5 exd5 dxc5 Bxc5 Nb3 Bb6 Bb5+ Nc6 Ne2 Nf6 O-O O-O Bg5 h6 Bh4 g5 Bg3 Ne4 c3 f5 Bxc6 bxc6 Be5 Qe7 Bd4 c5 Be3 Be6 f3 Nf6 Bf2 Rad8 Qc2 Rfe8 Ng3 f4 Nf5 Qh7 Nxh6+ Qxh6 Nxc5 Bc8 b4 Re7 a4 Rh7 Bd4 Qxh2+ Kf2 Qg3+ Ke2 Qxg2+ Rf2 Re8+ Kd2 Qg3 Qg6+ Rg7 Qxf6 Ree7 Rh1 Bh3 Qh6 Rh7 Qg6+ Rhg7 Qd3 Bxc5 bxc5 Ref7 Re1 Bf5 Qb5 Rf8 Qc6 Rd7 Qh6 g4 Qh8+ Kf7 Qg7#',
    },
    puzzle: {
      id: 'cRsrp',
      rating: 1686,
      plays: 365,
      solution: ['c2g6', 'h7g7', 'g6f6'],
      themes: ['crushing', 'fork', 'master', 'middlegame', 'short'],
      initialPly: 61,
    },
  },
  {
    source: 'bundled-seed',
    game: {
      id: 'DOQG1xNk',
      perf: { key: 'blitz', name: 'Blitz' },
      rated: true,
      players: [
        { name: 'particleman', color: 'white', rating: 2214 },
        { name: 'Ramdon35000', color: 'black', rating: 2210 },
      ],
      pgn: 'e4 e5 f4 exf4 Bc4 g5 h4 c6 Qh5 d5 exd5 cxd5 Bb5+ Bd7 Bxd7+ Nxd7 Qxg5 Qxg5 hxg5 Be7 Nf3 f6 gxf6 Ngxf6 d4 O-O-O Bxf4 Ne4 Nbd2 Rdf8 Bh6 Rfg8 O-O Rg6 Bf4 Rhg8 Ne1 Bh4 Ndf3 Bxe1 Nxe1 Ndf6 Rc1 Nh5 Be5 Nhg3 Bxg3 Nxg3 Rf7 Ne2+ Kf2 Nxc1',
    },
    puzzle: {
      id: 'cRkvf',
      rating: 2035,
      plays: 229,
      solution: ['h5g3', 'e5g3', 'e4g3'],
      themes: ['advantage', 'middlegame', 'short'],
      initialPly: 44,
    },
  },
];

