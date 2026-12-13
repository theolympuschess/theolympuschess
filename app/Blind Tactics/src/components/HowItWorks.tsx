import React from 'react';
import { ChessBoard } from './ChessBoard';
import { MoveListTable } from './MoveListTable';
import type { ReplayMove } from '../chess/types';

interface HowItWorksProps {
  onPlayNow: () => void;
}

const DEMO_FROZEN_FEN = '1r2k2r/pbppnp1p/1bn1p3/4P2q/Q7/B1PB1N2/P4PPP/R3R1K1 w k - 0 1';
const DEMO_LEGAL_TARGETS = ['c8', 'd7', 'f7', 'e6', 'g6', 'h7', 'e5', 'g5', 'h3', 'c2', 'b1'];
const DEMO_FINAL_FEN = '1r3kr1/pbpBBp1p/1b2p3/4P3/8/2P2q2/P4PPP/3R2K1 w - - 0 1';
const DEMO_MOVES: ReplayMove[] = [
  ['exf6', 'w', 18],
  ['Rg8', 'b', 18],
  ['Rad1', 'w', 19],
  ['Qxf3', 'b', 19],
  ['Rxe7+', 'w', 20],
  ['Nxe7', 'b', 20],
  ['Qxd7+', 'w', 21],
  ['Kxd7', 'b', 21],
  ['Bf5+', 'w', 22],
  ['Ke8', 'b', 22],
].map(([san, color, fullMoveNumber], idx) => ({
  san: san as string,
  uci: '',
  from: '',
  to: '',
  fenAfter: '',
  plyNumber: idx + 1,
  fullMoveNumber: fullMoveNumber as number,
  color: color as 'w' | 'b',
  origin: 'hidden-prefix',
}));

export const HowItWorks: React.FC<HowItWorksProps> = ({ onPlayNow }) => {
  return (
    <div className="mx-auto max-w-[960px] px-4 sm:px-6 py-10 sm:py-14 space-y-16">
      {/* Intro hero */}
      <section className="space-y-6">
        <div className="text-center space-y-2">
          <h1 className="text-[clamp(2.25rem,4.5vw,3.5rem)] font-medium tracking-tight text-slate-800 dark:text-slate-100 leading-tight text-balance">
            Olympus Blind Tactics
          </h1>
          <p className="text-base sm:text-lg font-semibold text-slate-700 dark:text-slate-300">
            Improve your chess visualization skills
          </p>
        </div>

        <div className="mx-auto max-w-[70ch] space-y-5">
          <p className="text-[15px] sm:text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Use blind tactics to train calculation without moving the pieces on screen. Solve tactical
            puzzles while viewing the board position from several moves in the past. You receive the
            frozen board alongside the exact algebraic moves played since then — imagine the updated
            position in your head and find the winning continuation.
          </p>

          <div>
            <button
              type="button"
              onClick={onPlayNow}
              className="inline-flex items-center justify-center rounded-[4px] bg-[#1D4ED8] px-7 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
            >
              Play now
            </button>
          </div>
        </div>
      </section>

      {/* Section 1: Frozen Board */}
      <section className="space-y-4">
        <h2 className="text-3xl sm:text-4xl font-normal tracking-tight text-slate-800 dark:text-slate-100">
          How it works
        </h2>
        <p className="text-[15px] text-slate-600 dark:text-slate-300 max-w-[68ch]">
          Blind tactics take a little getting used to. Here is how each puzzle runs step by step.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-10 pt-6 items-start">
          <div className="space-y-4">
            <h3 className="text-2xl sm:text-3xl font-normal text-slate-800 dark:text-slate-100">Frozen Board</h3>
            <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
              The board is frozen and does not show the latest state of the game. Pieces do not
              animate during the puzzle, so you track captures, checks, and relocated pieces in your
              head. Use the <strong className="font-semibold text-slate-900 dark:text-white">Last position</strong> toggle
              button anytime (or press <kbd className="font-mono text-xs px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800">L</kbd>)
              to switch between the frozen last position and the current live position.
            </p>
            <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
              Click any square where a piece currently stands (even if that square looks empty on the
              frozen board) to highlight its legal destination squares as hollow green rings. Click a
              target square to submit your move. You can also turn off legal-move rings in Themes &amp;
              Settings for pure blindfold calculation, or type SAN/UCI moves directly.
            </p>
            <div className="pt-2 space-y-2 max-w-[340px]">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                In this position the following moves were played:
              </p>
              <MoveListTable moves={DEMO_MOVES} ariaLabel="Example blind tactics move list" />
            </div>
          </div>

          <div className="flex flex-col items-center md:items-end">
            <ChessBoard
              fen={DEMO_FROZEN_FEN}
              orientation="w"
              sizePx={360}
              selectedSquare="d3"
              legalTargets={DEMO_LEGAL_TARGETS}
              interactive={false}
              showCoordinates={false}
              ariaLabel="Example frozen board with green legal move rings"
            />
          </div>
        </div>
      </section>

      {/* Section 2: Move list + Reveal */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-10 items-start pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="space-y-4 pt-6 md:pt-8">
          <h3 className="text-2xl sm:text-3xl font-normal text-slate-800 dark:text-slate-100">The Move List &amp; Tactics</h3>
          <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
            Next to the board you see every move played since the board froze. Choose how many plies
            (half-moves) to hide — 2, 4, 6, 8, 10, or anywhere from 0 to 20 — and press Apply or
            Enter.
          </p>
          <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
            Your task is to solve the tactic just like a standard puzzle. If your move is wrong, you
            can try again immediately on the same position. If it is right and there are more moves,
            the opponent&apos;s reply is added to the move list while the board stays frozen.
          </p>
          <p className="text-[15px] leading-relaxed text-slate-600 dark:text-slate-300">
            As soon as you finish the tactic, the true final position is revealed with a step-by-step
            replay scrubber so you can check whether your mental board matched reality.
          </p>

          <div className="pt-3">
            <button
              type="button"
              onClick={onPlayNow}
              className="inline-flex items-center justify-center rounded-[4px] bg-[#1D4ED8] px-7 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors whitespace-nowrap"
            >
              Play now
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center md:items-end gap-3 pt-6 md:pt-8">
          <p className="text-sm text-slate-600 dark:text-slate-400 text-center md:text-right max-w-[360px]">
            Once solved, the final board is displayed so you can verify every piece.
          </p>
          <ChessBoard
            fen={DEMO_FINAL_FEN}
            orientation="w"
            sizePx={360}
            interactive={false}
            showCoordinates={false}
            ariaLabel="Example revealed final position"
          />
        </div>
      </section>

      {/* Section 3: Lichess API note */}
      <section className="pt-8 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <h3 className="text-xl font-medium text-slate-800 dark:text-slate-100">Free Unlimited Lichess Puzzles</h3>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-[76ch]">
          Puzzles stream directly from Lichess&apos;s free, unauthenticated public puzzle API (
          <code className="font-mono text-xs text-slate-800 dark:text-slate-200">/api/puzzle/batch/&#123;angle&#125;</code>
          ,{' '}
          <code className="font-mono text-xs text-slate-800 dark:text-slate-200">/api/puzzle/next</code>, and{' '}
          <code className="font-mono text-xs text-slate-800 dark:text-slate-200">/api/puzzle/daily</code>). To keep the
          game lag-free and avoid rate limits, it fetches batches of 50 puzzles in a single request,
          shuffles and rotates across 37 tactical themes, prefetches silently in the background, and
          records every seen puzzle ID in your browser so you never get the same puzzle twice.
        </p>
      </section>
    </div>
  );
};
