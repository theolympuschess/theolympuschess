import React from 'react';
import { groupMovesIntoRows, parseSanFigurine } from '../chess/engine';
import { FigurinePiece } from '../chess/pieces';
import type { ReplayMove } from '../chess/types';

interface FigurineMoveProps {
  san: string;
}

export const FigurineMove: React.FC<FigurineMoveProps> = ({ san }) => {
  const { piece, rest, promotionPiece, suffix } = parseSanFigurine(san);
  return (
    <span className="inline-flex items-center whitespace-nowrap font-bold tracking-[-0.01em] text-[#15181c] dark:text-slate-100">
      {piece && (
        <>
          <FigurinePiece type={piece} className="inline-block w-[1.22em] h-[1.22em] mr-[1px] shrink-0" />
          <span className="sr-only">{piece.toUpperCase()}</span>
        </>
      )}
      <span>{rest}</span>
      {promotionPiece && (
        <>
          <span>=</span>
          <FigurinePiece type={promotionPiece} className="inline-block w-[1.16em] h-[1.16em] shrink-0" />
          <span className="sr-only">{promotionPiece.toUpperCase()}</span>
        </>
      )}
      {suffix && <span>{suffix}</span>}
    </span>
  );
};

interface MoveListTableProps {
  moves: ReplayMove[];
  /** Active 1-based ply index (used for highlight after solving/giving up). */
  activePlyIndex?: number;
  /** Optional click handler for jumping to a ply (enabled after solving/giving up). */
  onSelectPly?: (plyIndex: number) => void;
  ariaLabel?: string;
}

/**
 * Classic two-column figurine chess notation table:
 * [move number gutter] | [White move with figurine icon] | [Black move with figurine icon]
 */
export const MoveListTable: React.FC<MoveListTableProps> = ({
  moves,
  activePlyIndex,
  onSelectPly,
  ariaLabel = 'Moves played since frozen position',
}) => {
  const rows = groupMovesIntoRows(moves);
  if (rows.length === 0) return null;

  const isInteractive = typeof onSelectPly === 'function';

  const renderCell = (entry?: { move: ReplayMove; plyIndex: number }) => {
    if (!entry) {
      return (
        <div className="px-3.5 py-2 text-[17px] leading-tight text-slate-300 dark:text-slate-600 select-none">
          —
        </div>
      );
    }

    const isActive = activePlyIndex === entry.plyIndex;

    if (isInteractive) {
      return (
        <button
          type="button"
          onClick={() => onSelectPly(entry.plyIndex)}
          aria-pressed={isActive}
          className={`w-full text-left px-3.5 py-2 text-[17px] leading-tight flex items-center transition-colors ${
            isActive
              ? 'bg-[#DBEAFE] dark:bg-blue-900/55 ring-1 ring-inset ring-[#60A5FA]/70 dark:ring-blue-500/60'
              : 'hover:bg-slate-100/80 dark:hover:bg-slate-800/80'
          }`}
        >
          <FigurineMove san={entry.move.san} />
        </button>
      );
    }

    return (
      <div className="px-3.5 py-2 text-[17px] leading-tight flex items-center">
        <FigurineMove san={entry.move.san} />
      </div>
    );
  };

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      data-testid="move-list-table"
      className="w-full overflow-hidden rounded-[3px] border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900"
    >
      <div className="divide-y divide-slate-200/80 dark:divide-slate-800 max-h-[296px] overflow-y-auto">
        {rows.map((row) => (
          <div
            key={`${row.fullMoveNumber}-${row.white?.plyIndex ?? 'b'}`}
            className="grid grid-cols-[54px_1fr_1fr] items-stretch"
          >
            <div className="flex items-center justify-end pr-2.5 pl-2 py-2 bg-[#f5f6f8] dark:bg-slate-800/75 border-r border-slate-200/80 dark:border-slate-800 font-bold text-[15px] leading-tight tabular-nums text-[#3f6488] dark:text-sky-300/85 select-none">
              {row.fullMoveNumber}.
            </div>
            {row.white ? (
              renderCell(row.white)
            ) : (
              <div className="px-3.5 py-2 text-[17px] leading-tight font-semibold text-slate-400 dark:text-slate-500 select-none">
                …
              </div>
            )}
            {renderCell(row.black)}
          </div>
        ))}
      </div>
    </div>
  );
};
