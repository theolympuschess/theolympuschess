import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { BoardPalette } from '../types/chess';
import {
  formatUciToCheckmateKingSquare,
  getLegalDestinations,
  isLightSquare,
  needsPromotion,
} from '../utils/puzzleEngine';
import { ChessPiece, PieceCode } from './ChessPieces';

interface ChessBoardProps {
  fen: string;
  orientation: 'w' | 'b';
  palette: BoardPalette;
  boardSize: number;
  onBoardSizeChange?: (nextSize: number) => void;
  showCoordinates: boolean;
  interactive: boolean;
  lastMove: { from: string; to: string } | null;
  hintMove: { from: string; to: string } | null;
  wrongSquare: string | null;
  correctSquare: string | null;
  onMove: (from: string, to: string, promotion?: string) => void;
  activeTurnOnly?: 'w' | 'b';
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

type DrawColor = 'green' | 'red' | 'blue' | 'yellow';

const DRAW_COLOR_HEX: Record<DrawColor, string> = {
  green: '#16a34a',
  red: '#dc2626',
  blue: '#2563eb',
  yellow: '#eab308',
};

interface DrawnArrow {
  from: string;
  to: string;
  color: DrawColor;
}

interface DrawnCircle {
  square: string;
  color: DrawColor;
}

function getDrawColor(e: { ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean }): DrawColor {
  if (e.ctrlKey) return 'red';
  if (e.shiftKey) return 'blue';
  if (e.altKey) return 'yellow';
  return 'green';
}

function squareToGrid(square: string, orientation: 'w' | 'b'): { col: number; row: number } {
  const f = FILES.indexOf(square[0]);
  const r = RANKS.indexOf(square[1]);
  if (orientation === 'w') return { col: f, row: r };
  return { col: 7 - f, row: 7 - r };
}

function getBoardMap(fen: string): Map<string, PieceCode> {
  const map = new Map<string, PieceCode>();
  try {
    const chess = new Chess(fen);
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece) {
          const sq = `${FILES[c]}${8 - r}`;
          const code = `${piece.color}${piece.type.toUpperCase()}` as PieceCode;
          map.set(sq, code);
        }
      }
    }
  } catch {
    // Ignore malformed FEN
  }
  return map;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  palette,
  boardSize,
  onBoardSizeChange,
  showCoordinates,
  interactive,
  lastMove,
  hintMove,
  wrongSquare,
  correctSquare,
  onMove,
  activeTurnOnly,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragging, setDragging] = useState<{
    from: string;
    piece: PieceCode;
    x: number;
    y: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: string; to: string; color: 'w' | 'b' } | null>(null);
  const [drawnArrows, setDrawnArrows] = useState<DrawnArrow[]>([]);
  const [drawnCircles, setDrawnCircles] = useState<DrawnCircle[]>([]);
  const [drawPreview, setDrawPreview] = useState<DrawnArrow | null>(null);
  const drawStartRef = useRef<{ from: string; color: DrawColor } | null>(null);

  const pieces = useMemo(() => getBoardMap(fen), [fen]);
  const checkKingSquare = useMemo(() => formatUciToCheckmateKingSquare(fen), [fen]);

  const legalDestinations = useMemo(() => {
    if (!interactive || !selectedSquare) return [];
    return getLegalDestinations(fen, selectedSquare);
  }, [fen, interactive, selectedSquare]);

  const orderedFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const orderedRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();

  const canPickPiece = (piece: PieceCode | undefined) => {
    if (!interactive || !piece) return false;
    if (activeTurnOnly && piece[0] !== activeTurnOnly) return false;
    return true;
  };

  const getSquareFromClient = (clientX: number, clientY: number): string | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
    const col = Math.floor((x / rect.width) * 8);
    const row = Math.floor((y / rect.height) * 8);
    const file = orderedFiles[col];
    const rank = orderedRanks[row];
    if (!file || !rank) return null;
    return `${file}${rank}`;
  };

  const attemptMove = (from: string, to: string) => {
    if (from === to) return;
    const piece = pieces.get(from);
    if (!piece) return;
    if (needsPromotion(fen, from, to)) {
      setPendingPromotion({ from, to, color: piece[0] as 'w' | 'b' });
      setSelectedSquare(null);
      return;
    }
    setSelectedSquare(null);
    onMove(from, to);
  };

  // Clear drawings, selection, and pending promotion whenever the FEN changes
  useEffect(() => {
    setDrawnArrows([]);
    setDrawnCircles([]);
    setDrawPreview(null);
    drawStartRef.current = null;
    setSelectedSquare(null);
    setPendingPromotion(null);
  }, [fen]);

  // Clear all drawings when left-clicking anywhere on or outside the board
  useEffect(() => {
    const clearOnLeftClick = (e: PointerEvent) => {
      if (e.button === 0) {
        setDrawnArrows([]);
        setDrawnCircles([]);
        setDrawPreview(null);
        drawStartRef.current = null;
      }
    };
    window.addEventListener('pointerdown', clearOnLeftClick);
    return () => window.removeEventListener('pointerdown', clearOnLeftClick);
  }, []);

  // Track right-click drag arrow drawing across window so releasing outside a square finishes cleanly
  useEffect(() => {
    const onWinMove = (e: PointerEvent) => {
      if (!drawStartRef.current) return;
      const sq = getSquareFromClient(e.clientX, e.clientY);
      const color = getDrawColor(e);
      if (sq && sq !== drawStartRef.current.from) {
        setDrawPreview({ from: drawStartRef.current.from, to: sq, color });
      } else {
        setDrawPreview({ from: drawStartRef.current.from, to: drawStartRef.current.from, color });
      }
    };

    const onWinUp = (e: PointerEvent) => {
      if (!drawStartRef.current) return;
      if (e.button !== 2) return;
      const { from } = drawStartRef.current;
      const color = getDrawColor(e);
      const targetSquare = getSquareFromClient(e.clientX, e.clientY);
      drawStartRef.current = null;
      setDrawPreview(null);
      if (!targetSquare) return;

      if (targetSquare === from) {
        // Right-click on a single square toggles a colored circle
        setDrawnCircles((prev) => {
          const existingIdx = prev.findIndex((c) => c.square === from);
          if (existingIdx >= 0) {
            if (prev[existingIdx].color === color) {
              return prev.filter((_, idx) => idx !== existingIdx);
            }
            return prev.map((c, idx) => (idx === existingIdx ? { square: from, color } : c));
          }
          return [...prev, { square: from, color }];
        });
      } else {
        // Right-drag from A to B toggles a colored arrow
        setDrawnArrows((prev) => {
          const existingIdx = prev.findIndex((a) => a.from === from && a.to === targetSquare);
          if (existingIdx >= 0) {
            if (prev[existingIdx].color === color) {
              return prev.filter((_, idx) => idx !== existingIdx);
            }
            return prev.map((a, idx) =>
              idx === existingIdx ? { from, to: targetSquare, color } : a
            );
          }
          return [...prev, { from, to: targetSquare, color }];
        });
      }
    };

    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    return () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinUp);
    };
  });

  const handlePointerDown = (e: React.PointerEvent, square: string) => {
    // Right-click starts drawing an arrow or circle
    if (e.button === 2 && e.pointerType === 'mouse') {
      e.preventDefault();
      e.stopPropagation();
      const color = getDrawColor(e);
      drawStartRef.current = { from: square, color };
      setDrawPreview({ from: square, to: square, color });
      return;
    }

    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Left click on board clears any existing drawings
    if (drawnArrows.length > 0 || drawnCircles.length > 0) {
      setDrawnArrows([]);
      setDrawnCircles([]);
    }
    if (pendingPromotion) return;

    const piece = pieces.get(square);

    // If clicking a legal target of the currently selected square, execute immediately
    if (selectedSquare && legalDestinations.includes(square)) {
      e.preventDefault();
      attemptMove(selectedSquare, square);
      return;
    }

    if (canPickPiece(piece)) {
      e.preventDefault();
      try {
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore synthetic pointer events without an active pointerId
      }
      setSelectedSquare(square);
      setDragging({
        from: square,
        piece: piece!,
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      });
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dist = Math.hypot(e.clientX - dragging.startX, e.clientY - dragging.startY);
    setDragging((prev) =>
      prev
        ? { ...prev, x: e.clientX, y: e.clientY, moved: prev.moved || dist > 5 }
        : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragging) return;
    const targetSquare = getSquareFromClient(e.clientX, e.clientY);
    const { from, moved } = dragging;
    setDragging(null);

    if (moved && targetSquare && targetSquare !== from) {
      const dests = getLegalDestinations(fen, from);
      if (dests.includes(targetSquare)) {
        attemptMove(from, targetSquare);
      } else {
        setSelectedSquare(null);
      }
    }
  };

  // Drag corner grip to resize chessboard dynamically
  const handleResizePointerDown = (e: React.PointerEvent) => {
    if (!onBoardSizeChange) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const startSize = boardSize;
    const onMoveWin = (ev: PointerEvent) => {
      const delta = Math.max(ev.clientX - startX, ev.clientY - startY);
      const maxAllowed = Math.min(920, Math.max(420, window.innerWidth - 40));
      const next = Math.round(Math.max(360, Math.min(maxAllowed, startSize + delta)));
      onBoardSizeChange(next);
    };
    const onUpWin = () => {
      window.removeEventListener('pointermove', onMoveWin);
      window.removeEventListener('pointerup', onUpWin);
    };
    window.addEventListener('pointermove', onMoveWin);
    window.addEventListener('pointerup', onUpWin);
  };

  const textureOverlay = useMemo(() => {
    if (palette.texture === 'stone') {
      return (
        <svg className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.14] mix-blend-multiply" aria-hidden="true">
          <filter id="olympus-stone-noise">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#olympus-stone-noise)" />
        </svg>
      );
    }
    if (palette.texture === 'wood') {
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.08] mix-blend-multiply"
          style={{
            backgroundImage:
              'repeating-linear-gradient(93deg, rgba(60,30,10,0.4) 0px, rgba(60,30,10,0.4) 1px, transparent 1px, transparent 7px)',
          }}
        />
      );
    }
    return null;
  }, [palette.texture]);

  // SVG coordinates for hint arrow
  const arrowCoords = useMemo(() => {
    if (!hintMove) return null;
    const from = squareToGrid(hintMove.from, orientation);
    const to = squareToGrid(hintMove.to, orientation);
    const x1 = (from.col + 0.5) * 12.5;
    const y1 = (from.row + 0.5) * 12.5;
    const x2 = (to.col + 0.5) * 12.5;
    const y2 = (to.row + 0.5) * 12.5;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const endX = x2 - Math.cos(angle) * 2.5;
    const endY = y2 - Math.sin(angle) * 2.5;
    return { x1, y1, endX, endY };
  }, [hintMove, orientation]);

  const promoGrid = pendingPromotion ? squareToGrid(pendingPromotion.to, orientation) : null;
  const squarePx = Math.max(40, Math.floor(boardSize / 8));

  return (
    <div
      className="relative select-none w-full"
      style={{ maxWidth: `${boardSize}px` }}
    >
      <div
        ref={boardRef}
        data-testid="chess-board"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDragging(null)}
        onContextMenu={(e) => e.preventDefault()}
        className="relative aspect-square w-full grid grid-cols-8 grid-rows-8 rounded-[3px] overflow-hidden shadow-[0_14px_38px_rgba(0,0,0,0.38)] ring-1 ring-black/25 dark:ring-white/10"
      >
        {orderedRanks.map((rank, rIdx) =>
          orderedFiles.map((file, fIdx) => {
            const square = `${file}${rank}`;
            const isLight = isLightSquare(file, rank);
            const piece = pieces.get(square);
            const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
            const isSelected = selectedSquare === square;
            const isHintFrom = hintMove?.from === square;
            const isHintTo = hintMove?.to === square;
            const isCheck = checkKingSquare === square;
            const isLegalTarget = legalDestinations.includes(square);
            const isWrong = wrongSquare === square;
            const isCorrect = correctSquare === square;
            const isBeingDragged = dragging?.moved && dragging.from === square;

            let bg = isLight ? palette.light : palette.dark;
            if (isLast) bg = isLight ? palette.lastMoveLight : palette.lastMoveDark;

            return (
              <div
                key={square}
                data-square={square}
                role="button"
                tabIndex={-1}
                aria-label={`${square}${piece ? ` ${piece[0] === 'w' ? 'white' : 'black'} ${piece[1]}` : ''}`}
                onPointerDown={(e) => handlePointerDown(e, square)}
                className={`relative flex items-center justify-center ${
                  canPickPiece(piece) ? 'cursor-grab active:cursor-grabbing' : isLegalTarget ? 'cursor-pointer' : 'cursor-default'
                }`}
                style={{ backgroundColor: bg }}
              >
                {/* Selection highlight */}
                {isSelected && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: palette.selected }}
                  />
                )}

                {/* Hint square tint */}
                {(isHintFrom || isHintTo) && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: isHintFrom ? palette.hintFrom : palette.hintTo }}
                  />
                )}

                {/* Wrong / Correct flash ring */}
                {isWrong && (
                  <div className="pointer-events-none absolute inset-0 bg-rose-500/45 ring-2 ring-inset ring-rose-500" />
                )}
                {isCorrect && (
                  <div className="pointer-events-none absolute inset-0 bg-emerald-500/35 ring-2 ring-inset ring-emerald-500" />
                )}

                {/* King in check radial glow */}
                {isCheck && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ background: palette.checkGlow }}
                  />
                )}

                {/* Legal move target indicator */}
                {isLegalTarget && !piece && (
                  <div
                    className="pointer-events-none rounded-full"
                    style={{
                      width: '28%',
                      height: '28%',
                      backgroundColor: palette.legalDot,
                    }}
                  />
                )}
                {isLegalTarget && piece && (
                  <div
                    className="pointer-events-none absolute inset-0 rounded-full"
                    style={{
                      border: `clamp(3px, 0.8vw, 7px) solid ${palette.legalDot}`,
                    }}
                  />
                )}

                {/* Piece */}
                {piece && !isBeingDragged && (
                  <ChessPiece
                    code={piece}
                    className="chess-piece pointer-events-none w-[92%] h-[92%] z-10 drop-shadow-[0_1px_1.5px_rgba(0,0,0,0.32)] transition-transform duration-100"
                  />
                )}

                {/* Coordinates inside border squares */}
                {showCoordinates && fIdx === 0 && (
                  <span
                    className="pointer-events-none absolute top-[2px] left-[3px] text-[10px] sm:text-[11px] font-bold leading-none z-10 opacity-90"
                    style={{ color: isLight ? palette.lightCoord : palette.darkCoord }}
                  >
                    {rank}
                  </span>
                )}
                {showCoordinates && rIdx === 7 && (
                  <span
                    className="pointer-events-none absolute bottom-[2px] right-[3px] text-[10px] sm:text-[11px] font-bold leading-none z-10 opacity-90"
                    style={{ color: isLight ? palette.lightCoord : palette.darkCoord }}
                  >
                    {file}
                  </span>
                )}
              </div>
            );
          })
        )}

        {/* Procedural surface texture overlay */}
        {textureOverlay}

        {/* User right-click drawings (arrows + square circles) and hint arrow SVG overlay */}
        {(drawnCircles.length > 0 || drawnArrows.length > 0 || drawPreview || arrowCoords) && (
          <svg
            viewBox="0 0 100 100"
            className="pointer-events-none absolute inset-0 w-full h-full z-20"
            aria-hidden="true"
            data-testid="board-draw-layer"
          >
            <defs>
              <marker
                id="olympus-hint-arrowhead"
                markerWidth="4.2"
                markerHeight="4.2"
                refX="1.8"
                refY="2.1"
                orient="auto"
              >
                <path d="M0,0 L4.2,2.1 L0,4.2 Z" fill="#2563eb" fillOpacity="0.92" />
              </marker>
              {(['green', 'red', 'blue', 'yellow'] as DrawColor[]).map((c) => (
                <marker
                  key={c}
                  id={`olympus-draw-arrow-${c}`}
                  markerWidth="4.0"
                  markerHeight="4.0"
                  refX="1.75"
                  refY="2.0"
                  orient="auto"
                >
                  <path d="M0,0 L4.0,2.0 L0,4.0 Z" fill={DRAW_COLOR_HEX[c]} fillOpacity="0.88" />
                </marker>
              ))}
            </defs>

            {/* Drawn square circles */}
            {drawnCircles.map((circle) => {
              const g = squareToGrid(circle.square, orientation);
              const cx = (g.col + 0.5) * 12.5;
              const cy = (g.row + 0.5) * 12.5;
              return (
                <circle
                  key={`c-${circle.square}`}
                  data-draw-circle={`${circle.square}-${circle.color}`}
                  cx={cx}
                  cy={cy}
                  r={5.35}
                  fill="none"
                  stroke={DRAW_COLOR_HEX[circle.color]}
                  strokeOpacity={0.86}
                  strokeWidth={0.95}
                />
              );
            })}

            {/* Live circle preview on right-down before drag */}
            {drawPreview && drawPreview.from === drawPreview.to && (() => {
              const g = squareToGrid(drawPreview.from, orientation);
              return (
                <circle
                  cx={(g.col + 0.5) * 12.5}
                  cy={(g.row + 0.5) * 12.5}
                  r={5.35}
                  fill="none"
                  stroke={DRAW_COLOR_HEX[drawPreview.color]}
                  strokeOpacity={0.55}
                  strokeWidth={0.85}
                />
              );
            })()}

            {/* Drawn arrows */}
            {drawnArrows.map((arrow) => {
              const from = squareToGrid(arrow.from, orientation);
              const to = squareToGrid(arrow.to, orientation);
              const x1 = (from.col + 0.5) * 12.5;
              const y1 = (from.row + 0.5) * 12.5;
              const x2 = (to.col + 0.5) * 12.5;
              const y2 = (to.row + 0.5) * 12.5;
              const angle = Math.atan2(y2 - y1, x2 - x1);
              const endX = x2 - Math.cos(angle) * 2.55;
              const endY = y2 - Math.sin(angle) * 2.55;
              return (
                <line
                  key={`a-${arrow.from}-${arrow.to}`}
                  data-draw-arrow={`${arrow.from}-${arrow.to}-${arrow.color}`}
                  x1={x1}
                  y1={y1}
                  x2={endX}
                  y2={endY}
                  stroke={DRAW_COLOR_HEX[arrow.color]}
                  strokeOpacity={0.82}
                  strokeWidth={2.0}
                  strokeLinecap="round"
                  markerEnd={`url(#olympus-draw-arrow-${arrow.color})`}
                />
              );
            })}

            {/* Live arrow preview while right-dragging */}
            {drawPreview && drawPreview.from !== drawPreview.to && (() => {
              const from = squareToGrid(drawPreview.from, orientation);
              const to = squareToGrid(drawPreview.to, orientation);
              const x1 = (from.col + 0.5) * 12.5;
              const y1 = (from.row + 0.5) * 12.5;
              const x2 = (to.col + 0.5) * 12.5;
              const y2 = (to.row + 0.5) * 12.5;
              const angle = Math.atan2(y2 - y1, x2 - x1);
              const endX = x2 - Math.cos(angle) * 2.55;
              const endY = y2 - Math.sin(angle) * 2.55;
              return (
                <line
                  x1={x1}
                  y1={y1}
                  x2={endX}
                  y2={endY}
                  stroke={DRAW_COLOR_HEX[drawPreview.color]}
                  strokeOpacity={0.55}
                  strokeWidth={1.85}
                  strokeLinecap="round"
                  markerEnd={`url(#olympus-draw-arrow-${drawPreview.color})`}
                />
              );
            })()}

            {/* Hint arrow */}
            {arrowCoords && (
              <line
                x1={arrowCoords.x1}
                y1={arrowCoords.y1}
                x2={arrowCoords.endX}
                y2={arrowCoords.endY}
                stroke="#2563eb"
                strokeOpacity="0.9"
                strokeWidth="2.1"
                strokeLinecap="round"
                markerEnd="url(#olympus-hint-arrowhead)"
              />
            )}
          </svg>
        )}

        {/* Promotion picker overlay */}
        {pendingPromotion && promoGrid && (
          <div
            className="absolute inset-0 z-30 bg-black/40"
            onClick={() => setPendingPromotion(null)}
          >
            <div
              className="absolute flex flex-col bg-white dark:bg-slate-800 rounded shadow-2xl border border-slate-300 dark:border-slate-600 overflow-hidden"
              style={{
                left: `${promoGrid.col * 12.5}%`,
                top: promoGrid.row === 0 ? '0%' : undefined,
                bottom: promoGrid.row === 7 ? '0%' : undefined,
                width: '12.5%',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {(['q', 'r', 'b', 'n'] as const).map((p) => {
                const code = `${pendingPromotion.color}${p.toUpperCase()}` as PieceCode;
                const names = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };
                return (
                  <button
                    key={p}
                    type="button"
                    aria-label={`Promote to ${names[p]}`}
                    onClick={() => {
                      const { from, to } = pendingPromotion;
                      setPendingPromotion(null);
                      onMove(from, to, p);
                    }}
                    className="aspect-square flex items-center justify-center hover:bg-blue-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors cursor-pointer"
                  >
                    <ChessPiece code={code} className="w-[88%] h-[88%]" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Dragged floating piece */}
      {dragging?.moved && (
        <div
          className="pointer-events-none fixed z-50"
          style={{
            left: dragging.x - squarePx * 0.5,
            top: dragging.y - squarePx * 0.55,
            width: squarePx,
            height: squarePx,
          }}
        >
          <ChessPiece
            code={dragging.piece}
            className="w-full h-full drop-shadow-[0_10px_14px_rgba(0,0,0,0.45)]"
          />
        </div>
      )}

      {/* Corner resize handle (desktop) */}
      {onBoardSizeChange && (
        <button
          type="button"
          onPointerDown={handleResizePointerDown}
          aria-label="Drag to resize chessboard"
          title="Drag to resize board"
          className="hidden sm:flex board-resize-handle absolute -bottom-2 -right-2 w-6 h-6 items-end justify-end p-1 text-slate-500 hover:text-blue-500 dark:text-slate-400 dark:hover:text-blue-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          <svg viewBox="0 0 12 12" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M11 5L5 11" />
            <path d="M11 9L9 11" />
          </svg>
        </button>
      )}
    </div>
  );
};
