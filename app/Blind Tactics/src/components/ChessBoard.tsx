import React, { useMemo, useRef, useState } from 'react';
import { boardMatrixFromFen, FILES, RANKS } from '../chess/engine';
import { ChessPiece } from '../chess/pieces';
import type { Color } from '../chess/types';

export interface ChessBoardProps {
  fen: string;
  orientation: Color;
  sizePx: number;
  selectedSquare?: string | null;
  legalTargets?: string[];
  lastMove?: { from: string; to: string } | null;
  showCoordinates?: boolean;
  interactive?: boolean;
  resizable?: boolean;
  onResize?: (nextSize: number) => void;
  onSquareClick?: (square: string) => void;
  onPromotionChoice?: (piece: 'q' | 'r' | 'b' | 'n') => void;
  pendingPromotion?: { from: string; to: string; color: Color } | null;
  onCancelPromotion?: () => void;
  ariaLabel?: string;
}

const PIECE_NAMES: Record<string, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const LIGHT_SQ = 'var(--board-light)';
const DARK_SQ = 'var(--board-dark)';

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  sizePx,
  selectedSquare = null,
  legalTargets = [],
  lastMove = null,
  showCoordinates = true,
  interactive = true,
  resizable = false,
  onResize,
  onSquareClick,
  onPromotionChoice,
  pendingPromotion = null,
  onCancelPromotion,
  ariaLabel = 'Chessboard',
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const [draggingCorner, setDraggingCorner] = useState(false);

  const matrix = useMemo(() => boardMatrixFromFen(fen), [fen]);
  const legalSet = useMemo(() => new Set(legalTargets), [legalTargets]);

  const rows = useMemo(() => {
    const out: Array<{ rank: string; cells: Array<{ square: string; file: string; isLight: boolean; piece: { type: string; color: Color } | null }> }> = [];
    for (let r = 0; r < 8; r++) {
      const rankIndex = orientation === 'w' ? r : 7 - r;
      const rankLabel = RANKS[7 - rankIndex];
      const cells = [];
      for (let c = 0; c < 8; c++) {
        const fileIndex = orientation === 'w' ? c : 7 - c;
        const fileLabel = FILES[fileIndex];
        const square = `${fileLabel}${rankLabel}`;
        const isLight = (rankIndex + fileIndex) % 2 === 0;
        const piece = matrix[rankIndex]?.[fileIndex] ?? null;
        cells.push({
          square,
          file: fileLabel,
          isLight,
          piece: piece ? { type: piece.type, color: piece.color } : null,
        });
      }
      out.push({ rank: rankLabel, cells });
    }
    return out;
  }, [matrix, orientation]);

  const startCornerResize = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!onResize) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startSize = sizePx;
    setDraggingCorner(true);

    const onMove = (ev: PointerEvent) => {
      const delta = Math.max(ev.clientX - startX, ev.clientY - startY);
      const maxAllowed = Math.min(820, Math.max(320, window.innerWidth - 36));
      const next = Math.round(Math.max(320, Math.min(maxAllowed, startSize + delta)));
      onResize(next);
    };

    const onUp = () => {
      setDraggingCorner(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  return (
    <div
      className="relative select-none mx-auto md:mx-0"
      style={{ width: `min(100%, ${sizePx}px)`, maxWidth: '100%' }}
      data-testid="chessboard-container"
    >
      <div
        ref={boardRef}
        role="grid"
        aria-label={ariaLabel}
        className={`relative grid grid-cols-8 grid-rows-8 aspect-square w-full overflow-hidden rounded-[2px] border border-[#94a3b8]/40 dark:border-slate-700 bg-[var(--board-dark)] ${
          draggingCorner ? 'cursor-nwse-resize' : ''
        }`}
      >
        {rows.map((row, rowIdx) =>
          row.cells.map((cell, colIdx) => {
            const isSelected = selectedSquare === cell.square;
            const isLegal = legalSet.has(cell.square);
            const isLastMove =
              lastMove !== null &&
              (lastMove.from === cell.square || lastMove.to === cell.square);

            let bgColor = cell.isLight ? LIGHT_SQ : DARK_SQ;
            if (isLastMove) {
              bgColor = cell.isLight ? 'var(--board-last-light)' : 'var(--board-last-dark)';
            }
            if (isSelected) {
              bgColor = cell.isLight ? 'var(--board-sel-light)' : 'var(--board-sel-dark)';
            }

            const pieceLabel = cell.piece
              ? `${cell.piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[cell.piece.type] ?? cell.piece.type}`
              : 'empty';

            const showRankLabel = showCoordinates && colIdx === 0;
            const showFileLabel = showCoordinates && rowIdx === 7;
            const coordColor = cell.isLight ? 'var(--board-coord-light)' : 'var(--board-coord-dark)';

            return (
              <button
                key={cell.square}
                type="button"
                role="gridcell"
                data-square={cell.square}
                disabled={!interactive}
                onClick={() => onSquareClick?.(cell.square)}
                aria-label={`${cell.square}, ${pieceLabel}${isLegal ? ', legal move' : ''}`}
                className={`relative flex items-center justify-center p-0 border-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1d4ed8] ${
                  interactive ? 'cursor-pointer hover:brightness-[0.97]' : 'cursor-default'
                }`}
                style={{ backgroundColor: bgColor }}
              >
                {showRankLabel && (
                  <span
                    className="pointer-events-none absolute top-[2px] left-[3px] font-semibold leading-none tabular-nums"
                    style={{
                      color: coordColor,
                      fontSize: 'clamp(9px, 1.8vw, 11px)',
                    }}
                    aria-hidden="true"
                  >
                    {row.rank}
                  </span>
                )}
                {showFileLabel && (
                  <span
                    className="pointer-events-none absolute bottom-[2px] right-[3px] font-semibold leading-none uppercase"
                    style={{
                      color: coordColor,
                      fontSize: 'clamp(9px, 1.8vw, 11px)',
                    }}
                    aria-hidden="true"
                  >
                    {cell.file}
                  </span>
                )}

                {cell.piece && (
                  <div className="w-[88%] h-[88%] transition-transform duration-150">
                    <ChessPiece color={cell.piece.color} type={cell.piece.type} />
                  </div>
                )}

                {/* Listudy-style hollow green circle legal move indicator */}
                {isLegal && (
                  <span
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    aria-hidden="true"
                  >
                    <span
                      className="rounded-full"
                      style={{
                        width: cell.piece ? '88%' : '72%',
                        height: cell.piece ? '88%' : '72%',
                        border: `${cell.piece ? 3.5 : 3}px solid var(--board-ring)`,
                      }}
                    />
                  </span>
                )}
              </button>
            );
          }),
        )}

        {/* Inline promotion picker overlay */}
        {pendingPromotion && onPromotionChoice && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/35"
            onClick={() => onCancelPromotion?.()}
          >
            <div
              className="flex items-center gap-2 rounded-md bg-white dark:bg-slate-800 p-3 shadow-lg border border-slate-200 dark:border-slate-700"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-label="Choose promotion piece"
            >
              {(['q', 'r', 'b', 'n'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onPromotionChoice(p)}
                  aria-label={`Promote to ${PIECE_NAMES[p]}`}
                  className="flex h-14 w-14 items-center justify-center rounded border border-slate-200 dark:border-slate-600 bg-[var(--board-light)] hover:bg-[var(--board-sel-light)] transition-colors"
                >
                  <div className="h-11 w-11">
                    <ChessPiece color={pendingPromotion.color} type={p} />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Subtle corner resize handle positioned outside the board so h1 coordinates stay clear */}
      {resizable && onResize && (
        <button
          type="button"
          onPointerDown={startCornerResize}
          aria-label="Drag to resize chessboard"
          title="Drag to resize board"
          className="hidden sm:flex absolute -bottom-7 right-0 h-5 w-5 items-center justify-center rounded-[3px] bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-500 cursor-nwse-resize transition-colors"
        >
          <svg viewBox="0 0 12 12" className="w-3 h-3" aria-hidden="true">
            <path d="M2 10L10 2M6 10L10 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      )}
    </div>
  );
};
