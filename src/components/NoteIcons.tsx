import React from 'react';

interface NoteGlyphProps {
  ticks: number;
  isRest?: boolean;
  size?: number;
  color?: string;
}

export const NoteGlyph: React.FC<NoteGlyphProps> = ({
  ticks,
  isRest = false,
  size = 28,
  color = 'currentColor',
}) => {
  if (isRest) {
    if (ticks === 2) {
      // Eighth rest
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <circle cx="11.5" cy="10" r="2.2" fill={color} />
          <path d="M12.5 11.2 C15 11.8 17 10 18 8 L13.2 22" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );
    }
    if (ticks === 4) {
      // Quarter rest
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <path
            d="M12 6 L16.5 11 L12 15.5 L16.5 20 C14 19.5 11.5 21 13 23.5"
            stroke={color}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    if (ticks === 8) {
      // Half rest (hat sitting on line)
      return (
        <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <line x1="5" y1="17" x2="23" y2="17" stroke={color} strokeWidth="1.6" />
          <rect x="9.5" y="12.5" width="9" height="4.5" rx="0.8" fill={color} />
        </svg>
      );
    }
    // Whole rest (hanging under line)
    return (
      <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
        <line x1="5" y1="12" x2="23" y2="12" stroke={color} strokeWidth="1.6" />
        <rect x="9.5" y="12" width="9" height="4.5" rx="0.8" fill={color} />
      </svg>
    );
  }

  const isWhole = ticks === 16;
  const isHollow = ticks >= 8;
  const hasDot = ticks === 3 || ticks === 6 || ticks === 12;
  const flags = ticks === 1 ? 2 : ticks === 2 || ticks === 3 ? 1 : 0;

  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      {isWhole ? (
        <ellipse
          cx="14"
          cy="15.5"
          rx="5.5"
          ry="4"
          stroke={color}
          strokeWidth="2.4"
          transform="rotate(-14 14 15.5)"
        />
      ) : (
        <>
          <ellipse
            cx="11.5"
            cy="20"
            rx="4.6"
            ry="3.4"
            fill={isHollow ? 'none' : color}
            stroke={color}
            strokeWidth={isHollow ? 2.2 : 0}
            transform="rotate(-18 11.5 20)"
          />
          <line x1="15.4" y1="19.2" x2="15.4" y2="5.5" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
          {flags >= 1 && (
            <path d="M15.4 6 C20 8 21.5 11.5 19.2 14.8" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
          )}
          {flags >= 2 && (
            <path d="M15.4 10.2 C20 12.2 21.5 15.2 19.2 18.2" stroke={color} strokeWidth="2.1" strokeLinecap="round" />
          )}
        </>
      )}
      {hasDot && <circle cx="19.5" cy="19.8" r="1.8" fill={color} />}
    </svg>
  );
};

export const TiriPatternGlyph: React.FC<{ ticksList: number[]; width?: number; height?: number }> = ({
  ticksList,
  width = 64,
  height = 24,
}) => {
  const count = ticksList.length;
  const stepX = (width - 18) / Math.max(1, count - 1);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} fill="none" aria-hidden="true">
      {ticksList.map((t, idx) => {
        const cx = count === 1 ? width / 2 : 9 + idx * stepX;
        return (
          <g key={idx}>
            <ellipse cx={cx} cy={18.5} rx={3.3} ry={2.4} fill="currentColor" transform={`rotate(-16 ${cx} 18.5)`} />
            <line x1={cx + 2.8} y1={18} x2={cx + 2.8} y2={4.5} stroke="currentColor" strokeWidth="1.6" />
            {t === 3 && <circle cx={cx + 6.5} cy={18.2} r={1.3} fill="currentColor" />}
          </g>
        );
      })}
      {count > 1 && (
        <>
          <line x1={11.8} y1={4.5} x2={9 + (count - 1) * stepX + 2.8} y2={4.5} stroke="currentColor" strokeWidth="2.6" />
          {ticksList.map((t, idx) => {
            if (t !== 1) return null;
            const x1 = 9 + idx * stepX + 2.8;
            const nextIs16 = ticksList[idx + 1] === 1;
            const prevIs16 = ticksList[idx - 1] === 1;
            const x2 = nextIs16 ? 9 + (idx + 1) * stepX + 2.8 : prevIs16 ? x1 : x1 - 6;
            if (!nextIs16 && prevIs16) return null;
            return <line key={`b2_${idx}`} x1={x1} y1={8.5} x2={x2} y2={8.5} stroke="currentColor" strokeWidth="2.2" />;
          })}
        </>
      )}
    </svg>
  );
};
