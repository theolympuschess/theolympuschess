import React from 'react';
import type { Color } from './types';

interface ChessPieceProps {
  color: Color;
  type: string; // 'p' | 'n' | 'b' | 'r' | 'q' | 'k'
  className?: string;
}

/**
 * Classic Staunton / Cburnett-inspired inline SVG chess pieces.
 * 100% embedded with zero external asset requests — stays razor-sharp at any board resize
 * and bundles directly into the standalone single HTML file.
 */
export const ChessPiece: React.FC<ChessPieceProps> = ({ color, type, className = 'w-full h-full' }) => {
  const key = `${color}${type.toLowerCase()}`;
  const isWhite = color === 'w';
  const fill = isWhite ? '#ffffff' : '#161b20';
  const stroke = isWhite ? '#161b20' : '#161b20';
  const detail = isWhite ? '#161b20' : '#ffffff';

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
      style={{ pointerEvents: 'none', userSelect: 'none' }}
    >
      {key.endsWith('k') && (
        <g fill="none" fillRule="evenodd" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 11.63V6M20 8h5" strokeLinejoin="miter" stroke={stroke} />
          <path
            d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
            fill={fill}
            strokeLinecap="butt"
            strokeLinejoin="miter"
          />
          <path
            d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
            fill={fill}
          />
          <path d="M11.5 30c5.5-3 15.5-3 21 0" stroke={detail} />
          <path d="M11.5 33.5c5.5-3 15.5-3 21 0" stroke={detail} />
          <path d="M11.5 37c5.5-3 15.5-3 21 0" stroke={detail} />
          {!isWhite && (
            <path d="M20 8h5M22.5 6v5" stroke="#161b20" strokeWidth="1.6" strokeLinejoin="miter" />
          )}
        </g>
      )}

      {key.endsWith('q') && (
        <g fill={fill} fillRule="evenodd" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.75" />
          <circle cx="14" cy="9" r="2.75" />
          <circle cx="22.5" cy="8" r="2.75" />
          <circle cx="31" cy="9" r="2.75" />
          <circle cx="39" cy="12" r="2.75" />
          <path
            d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"
            strokeLinecap="butt"
          />
          <path
            d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
            strokeLinecap="butt"
          />
          <path d="M11 38.5a35 35 1 0 0 23 0" fill="none" stroke={detail} strokeLinecap="butt" />
          <path d="M11.5 30c3.5-1 18.5-1 22 0" fill="none" stroke={detail} />
          <path d="M12 33.5c6-1 15-1 21 0" fill="none" stroke={detail} />
          {!isWhite && (
            <path d="M10.5 36.5a35 35 1 0 0 24 0" fill="none" stroke={detail} />
          )}
        </g>
      )}

      {key.endsWith('r') && (
        <g fill={fill} fillRule="evenodd" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" strokeLinecap="butt" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" strokeLinecap="butt" strokeLinejoin="miter" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M11 14h23" fill="none" stroke={detail} strokeLinejoin="miter" />
          {!isWhite && (
            <>
              <path d="M12 35.5h21" fill="none" stroke={detail} strokeWidth="1" />
              <path d="M13 31.5h19" fill="none" stroke={detail} strokeWidth="1" />
              <path d="M14 29.5h17" fill="none" stroke={detail} strokeWidth="1" />
              <path d="M14 16.5h17" fill="none" stroke={detail} strokeWidth="1" />
            </>
          )}
        </g>
      )}

      {key.endsWith('b') && (
        <g fill="none" fillRule="evenodd" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <g fill={fill} strokeLinecap="butt">
            <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z" />
            <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
            <path d="M25 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z" />
          </g>
          <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke={detail} strokeLinejoin="miter" />
        </g>
      )}

      {key.endsWith('n') && (
        <g fill="none" fillRule="evenodd" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill={fill} />
          <path
            d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"
            fill={fill}
          />
          <path d="M9.5 25.5a.5.5 0 1 1-1 0 .5.5 0 1 1 1 0z" fill={detail} stroke={detail} />
          <path
            d="M15 15.5a.5 1.5 0 1 1-1 0 .5 1.5 0 1 1 1 0z"
            transform="matrix(0.866,0.5,-0.5,0.866,9.693,-5.173)"
            fill={detail}
            stroke={detail}
          />
          {!isWhite && (
            <path d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z" fill={detail} stroke="none" />
          )}
        </g>
      )}

      {key.endsWith('p') && (
        <path
          d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};

interface FigurinePieceProps {
  type: 'k' | 'q' | 'r' | 'b' | 'n';
  className?: string;
}

/**
 * Compact crisp outlined figurine icon for SAN notation (e.g. ♘f3, ♗e2, ♕xd5+).
 * Uses `currentColor` for strokes so it renders with razor-sharp contrast in both light and dark themes.
 */
export const FigurinePiece: React.FC<FigurinePieceProps> = ({
  type,
  className = 'inline-block w-[1.2em] h-[1.2em] shrink-0 align-[-0.18em]',
}) => {
  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      {type === 'k' && (
        <g fill="none" fillRule="evenodd" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 11.63V5.5M19.5 8.2h6" strokeLinejoin="miter" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30.2c5.5-2.8 15.5-2.8 21 0M11.5 34.4c5.5-2.8 15.5-2.8 21 0" strokeWidth="1.8" />
        </g>
      )}

      {type === 'q' && (
        <g fill="none" fillRule="evenodd" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6.5" cy="12" r="2.2" />
          <circle cx="14.5" cy="9" r="2.2" />
          <circle cx="22.5" cy="7.8" r="2.2" />
          <circle cx="30.5" cy="9" r="2.2" />
          <circle cx="38.5" cy="12" r="2.2" />
          <path
            d="M9.5 26c8.5-1.5 17.5-1.5 26 0l2.4-11.8-6.9 10.3-.5-13.2-5 12.7-3-13.8-3 13.8-5-12.7-.5 13.2-6.9-10.3L9.5 26z"
            strokeLinecap="butt"
          />
          <path d="M9.5 26c0 2 1.2 2.4 2.2 4.2 1 1.6 1 1.4.4 4.1 6.5 1.7 14.3 1.7 20.8 0-.6-2.7-.6-2.5.4-4.1 1-1.8 2.2-2.2 2.2-4.2" />
          <path d="M11.5 31c3.5-1 18.5-1 22 0M11.5 36.2c6.5 1.8 15.5 1.8 22 0" strokeWidth="1.8" />
        </g>
      )}

      {type === 'r' && (
        <g fill="none" fillRule="evenodd" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 39h27v-3.5H9V39zM12.5 35.5V32h20v3.5h-20z" strokeLinecap="butt" />
          <path d="M11 14V8.5h4.5v2.8h4.8V8.5h4.4v2.8h4.8V8.5H34V14" strokeLinecap="butt" strokeLinejoin="miter" />
          <path d="M34 14l-3.2 3.2H14.2L11 14" />
          <path d="M30.8 17.2v11.5H14.2V17.2" strokeLinecap="butt" strokeLinejoin="miter" />
          <path d="M30.8 28.7l1.7 3.3h-20l1.7-3.3" />
        </g>
      )}

      {type === 'b' && (
        <g fill="none" fillRule="evenodd" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 36.5c3.4-.9 10.1.4 13.5-2 3.4 2.4 10.1 1 13.5 2 0 0 1.6.5 3 2-.7 1-1.6 1-3 .5-3.4-1-10.1.4-13.5-1-3.4 1.4-10.1 0-13.5 1-1.4.5-2.3.5-3-.5 1.4-1.9 3-2 3-2z" />
          <path d="M15 32c2.5 2.4 12.5 2.4 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="7.8" r="2.3" />
          <path d="M17.5 26.2h10M22.5 14.5v5.5M19.8 17.3h5.4" strokeWidth="1.9" strokeLinejoin="miter" />
        </g>
      )}

      {type === 'n' && (
        <g fill="none" fillRule="evenodd" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.99-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.99 2.5-3c1 0 1 3 1 3" />
          <circle cx="9.2" cy="25.5" r="1.0" fill="currentColor" stroke="none" />
          <ellipse
            cx="14.9"
            cy="15.5"
            rx="1.05"
            ry="1.75"
            transform="rotate(30 14.9 15.5)"
            fill="currentColor"
            stroke="none"
          />
        </g>
      )}
    </svg>
  );
};
