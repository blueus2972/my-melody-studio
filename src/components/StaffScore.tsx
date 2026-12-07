import React from 'react';
import { KEY_SIGNATURES } from '../data/musicConstants';
import { NoteItem, SelectionState, SongProject } from '../types/music';
import {
  formatBeatFraction,
  getMeasureCapacityTicks,
  getMeasureTicks,
  getSolfegeInfo,
  getStaffPosition,
  mapLyricsToStaffLine,
} from '../utils/musicHelpers';

interface StaffScoreProps {
  song: SongProject;
  selection: SelectionState | null;
  playingPosition: { measureIndex: number; noteIndex: number | null } | null;
  zoom?: number;
  interactive?: boolean;
  onSelectMeasure?: (measureIndex: number) => void;
  onSelectNote?: (measureIndex: number, noteIndex: number) => void;
}

const LINE_WIDTH = 1040;
const STAFF_TOP_Y = 34; // Top line F5 (step 8)
const HALF_STEP = 5; // 10px between adjacent staff lines

function stepToY(step: number): number {
  // step 8 = F5 = STAFF_TOP_Y; step 0 = E4 = STAFF_TOP_Y + 8 * HALF_STEP
  return STAFF_TOP_Y + (8 - step) * HALF_STEP;
}

function renderRestSvg(ticks: number, cx: number, color: string) {
  const midY = stepToY(4); // B4 middle line
  if (ticks <= 2) {
    return (
      <g>
        <circle cx={cx - 2} cy={midY - 5} r={2.8} fill={color} />
        <path
          d={`M${cx - 0.5} ${midY - 3.5} C${cx + 3} ${midY - 2.5} ${cx + 5.5} ${midY - 5} ${cx + 6.5} ${midY - 8} L${cx + 0.5} ${midY + 11}`}
          stroke={color}
          strokeWidth={2.3}
          strokeLinecap="round"
          fill="none"
        />
      </g>
    );
  }
  if (ticks <= 4) {
    return (
      <path
        d={`M${cx - 2} ${midY - 12} L${cx + 3.5} ${midY - 5} L${cx - 2.5} ${midY + 1} L${cx + 3.5} ${midY + 7} C${cx} ${midY + 6.5} ${cx - 3.5} ${midY + 9} ${cx - 1} ${midY + 12.5}`}
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    );
  }
  if (ticks <= 8) {
    // Half rest sits on middle line
    return <rect x={cx - 7} y={midY - 5.5} width={14} height={5.5} rx={1} fill={color} />;
  }
  // Whole rest hangs from 4th line (D5 = step 6)
  return <rect x={cx - 7} y={stepToY(6)} width={14} height={5.5} rx={1} fill={color} />;
}

function renderAccidentalSvg(
  acc: '♯' | '♭' | '♮',
  ax: number,
  ny: number,
  color: string
) {
  if (acc === '♯') {
    return (
      <g aria-hidden="true">
        <line x1={ax - 1.7} y1={ny - 6.8} x2={ax - 1.7} y2={ny + 6.8} stroke={color} strokeWidth={1.2} strokeLinecap="round" />
        <line x1={ax + 1.7} y1={ny - 7.3} x2={ax + 1.7} y2={ny + 6.3} stroke={color} strokeWidth={1.2} strokeLinecap="round" />
        <line x1={ax - 3.6} y1={ny - 1.3} x2={ax + 3.6} y2={ny - 3.1} stroke={color} strokeWidth={2.0} strokeLinecap="round" />
        <line x1={ax - 3.6} y1={ny + 3.1} x2={ax + 3.6} y2={ny + 1.3} stroke={color} strokeWidth={2.0} strokeLinecap="round" />
      </g>
    );
  }
  if (acc === '♭') {
    return (
      <g aria-hidden="true">
        <line x1={ax - 2.2} y1={ny - 9.2} x2={ax - 2.2} y2={ny + 3.6} stroke={color} strokeWidth={1.35} strokeLinecap="round" />
        <path
          d={`M${ax - 2.2} ${ny - 1.4} C${ax + 2.6} ${ny - 4.0} ${ax + 3.6} ${ny + 0.6} ${ax - 2.2} ${ny + 3.6}`}
          stroke={color}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </g>
    );
  }
  // Natural ♮
  return (
    <g aria-hidden="true">
      <line x1={ax - 1.8} y1={ny - 7.5} x2={ax - 1.8} y2={ny + 2.6} stroke={color} strokeWidth={1.25} strokeLinecap="round" />
      <line x1={ax + 1.8} y1={ny - 2.6} x2={ax + 1.8} y2={ny + 7.5} stroke={color} strokeWidth={1.25} strokeLinecap="round" />
      <line x1={ax - 1.8} y1={ny - 1.5} x2={ax + 1.8} y2={ny - 2.8} stroke={color} strokeWidth={1.85} strokeLinecap="round" />
      <line x1={ax - 1.8} y1={ny + 2.8} x2={ax + 1.8} y2={ny + 1.5} stroke={color} strokeWidth={1.85} strokeLinecap="round" />
    </g>
  );
}

function renderLedgerLines(step: number, cx: number) {
  const lines: number[] = [];
  if (step <= -2) {
    for (let s = -2; s >= step; s -= 2) lines.push(s);
  }
  if (step >= 10) {
    for (let s = 10; s <= step; s += 2) lines.push(s);
  }
  return lines.map((s) => (
    <line
      key={`lg_${s}`}
      x1={cx - 10.5}
      y1={stepToY(s)}
      x2={cx + 10.5}
      y2={stepToY(s)}
      stroke="#5C5346"
      strokeWidth={1.35}
    />
  ));
}

export const StaffScore: React.FC<StaffScoreProps> = ({
  song,
  selection,
  playingPosition,
  zoom = 1,
  interactive = true,
  onSelectMeasure,
  onSelectNote,
}) => {
  const keyInfo = KEY_SIGNATURES[song.keyId];
  const capTicks = getMeasureCapacityTicks(song.meter);
  const lineCount = song.measureCount / 4;
  const [meterTop, meterBottom] = song.meter.split('/');
  const hasAnyLyrics =
    (song.lyricsDisplay === 'lyrics' || song.lyricsDisplay === 'both') &&
    song.lyricsLines.some((l) => l.trim().length > 0);
  const lineHeight = hasAnyLyrics ? 148 : 128;

  return (
    <div className="staff-scroll-container">
      <div
        className="staff-zoom-inner"
        style={{
          width: `${Math.round(100 * zoom)}%`,
          minWidth: `${Math.round(780 * zoom)}px`,
        }}
      >
        {Array.from({ length: lineCount }).map((_, lineIdx) => {
          const isFirstLine = lineIdx === 0;
          const prefixWidth = isFirstLine ? 128 : 88;
          const measureWidth = (LINE_WIDTH - prefixWidth - 18) / 4;
          const lyricsMap = mapLyricsToStaffLine(song.measures, lineIdx, song.lyricsLines[lineIdx] || '');

          return (
            <svg
              key={`line_${lineIdx}`}
              className="score-line-svg"
              viewBox={`0 0 ${LINE_WIDTH} ${lineHeight}`}
              role="group"
              aria-label={`${lineIdx + 1}번째 줄 (${lineIdx * 4 + 1}~${lineIdx * 4 + 4}마디)`}
            >
              {/* Warm paper line separator subtle guide */}
              <rect x={0} y={0} width={LINE_WIDTH} height={lineHeight} rx={10} fill="transparent" />

              {/* 5 Staff Lines */}
              {[0, 2, 4, 6, 8].map((s) => (
                <line
                  key={`st_${s}`}
                  x1={16}
                  y1={stepToY(s)}
                  x2={LINE_WIDTH - 14}
                  y2={stepToY(s)}
                  stroke="#B8ADA0"
                  strokeWidth={1.25}
                />
              ))}

              {/* Left Barline */}
              <line x1={16} y1={stepToY(8)} x2={16} y2={stepToY(0)} stroke="#4A4137" strokeWidth={2} />

              {/* Treble Clef (clean stylized SVG) */}
              <g transform="translate(22, 11) scale(0.9)" aria-hidden="true">
                <path
                  d="M17.5 68 C11 68 8 62.5 11.5 58 C14 55 18 57 17.5 60.5 C21 59.5 22 52 20 43 L14.5 14 C13.5 7 18.5 2 21.5 6 C24.5 10.5 21 20 14 28 C7.5 35.5 5.5 43.5 9.5 50.5 C13 56.5 23 56.5 25.5 49.5 C28 42.5 23.5 35.5 17 36.5 C12.5 37.2 10.5 42 13 46"
                  fill="none"
                  stroke="#372F27"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx={13.5} cy={63} r={2.3} fill="#372F27" />
              </g>

              {/* Key Signature */}
              {keyInfo.accidentals.count > 0 && (
                <text
                  x={56}
                  y={stepToY(keyInfo.accidentals.type === 'sharp' ? 8 : 4) + 7}
                  fontSize="24"
                  fontWeight="700"
                  fill="#372F27"
                  fontFamily="Georgia, serif"
                >
                  {keyInfo.accidentals.type === 'sharp' ? '♯' : '♭'}
                </text>
              )}

              {/* Time Signature on first line */}
              {isFirstLine && (
                <g fill="#372F27" fontFamily="Georgia, 'Noto Sans KR', serif" fontWeight="800" textAnchor="middle">
                  <text x={96} y={stepToY(5) + 4} fontSize="24">
                    {meterTop}
                  </text>
                  <text x={96} y={stepToY(1) + 5} fontSize="24">
                    {meterBottom}
                  </text>
                </g>
              )}

              {/* 4 Measures in this Line */}
              {[0, 1, 2, 3].map((offset) => {
                const mIdx = lineIdx * 4 + offset;
                if (mIdx >= song.measureCount) return null;
                const measure = song.measures[mIdx] || { notes: [] };
                const mX = prefixWidth + offset * measureWidth;
                const mTicks = getMeasureTicks(measure);
                const isSelectedMeasure = selection?.measureIndex === mIdx;
                const isPlayingMeasure = playingPosition?.measureIndex === mIdx;
                const isComplete = mTicks === capTicks && !measure.notes.some((n) => n.isPlaceholder) && measure.notes.length > 0;
                const hasMismatch = mTicks > 0 && mTicks !== capTicks;
                const isLastOverall = mIdx === song.measureCount - 1;

                // Optical music-engraving horizontal spacing (sqrt(ticks) gives 8th/16th notes clean room for accidentals)
                const innerPadLeft = 22;
                const innerPadRight = 16;
                const usableW = measureWidth - innerPadLeft - innerPadRight;
                const noteWeights = measure.notes.map((n) => Math.sqrt(Math.max(1, n.ticks)));
                const usedWeight = noteWeights.reduce((s, w) => s + w, 0);
                const remainingTicks = Math.max(0, capTicks - mTicks);
                const totalWeight = usedWeight + (remainingTicks > 0 ? Math.sqrt(remainingTicks) * 1.15 : 0);
                let runningWeight = 0;

                return (
                  <g key={`m_${mIdx}`}>
                    {/* Measure background hit-box */}
                    <rect
                      x={mX + 1}
                      y={10}
                      width={measureWidth - 2}
                      height={lineHeight - 14}
                      rx={8}
                      fill={
                        isPlayingMeasure
                          ? 'rgba(79, 70, 229, 0.08)'
                          : isSelectedMeasure
                          ? 'rgba(245, 158, 11, 0.09)'
                          : measure.isRequiredRhythm
                          ? 'rgba(16, 185, 129, 0.06)'
                          : 'transparent'
                      }
                      stroke={
                        isPlayingMeasure
                          ? '#4F46E5'
                          : isSelectedMeasure
                          ? '#F59E0B'
                          : measure.isRequiredRhythm
                          ? 'rgba(16, 185, 129, 0.35)'
                          : 'transparent'
                      }
                      strokeWidth={isSelectedMeasure || isPlayingMeasure ? 1.8 : 1}
                      strokeDasharray={isSelectedMeasure && !isPlayingMeasure ? '4 3' : undefined}
                      style={{ cursor: interactive ? 'pointer' : 'default' }}
                      onClick={() => interactive && onSelectMeasure?.(mIdx)}
                    />

                    {/* Measure number & Required star */}
                    <text x={mX + 8} y={23} fontSize="11" fontWeight="700" fill="#7D7265">
                      {mIdx + 1}
                    </text>
                    {measure.isRequiredRhythm && (
                      <g transform={`translate(${mX + 24}, 13)`}>
                        <rect x={0} y={0} width={52} height={13} rx={6.5} fill="#D1FAE5" />
                        <text x={26} y={10} fontSize="9.2" fontWeight="700" fill="#047857" textAnchor="middle">
                          ★ 꼭 넣을
                        </text>
                      </g>
                    )}

                    {/* Beat mismatch indicator */}
                    {hasMismatch && (
                      <g transform={`translate(${mX + measureWidth - 50}, 12)`}>
                        <rect x={0} y={0} width={44} height={14} rx={7} fill="#FEE2E2" />
                        <text x={22} y={10.5} fontSize="9.5" fontWeight="800" fill="#DC2626" textAnchor="middle">
                          {formatBeatFraction(mTicks, capTicks)}
                        </text>
                      </g>
                    )}

                    {/* Subtle green check dot when complete */}
                    {isComplete && !hasMismatch && (
                      <circle cx={mX + measureWidth - 11} cy={19} r={3.8} fill="#10B981" opacity={0.8} />
                    )}

                    {/* Right Barline (or double final barline) */}
                    {isLastOverall ? (
                      <>
                        <line
                          x1={mX + measureWidth - 6}
                          y1={stepToY(8)}
                          x2={mX + measureWidth - 6}
                          y2={stepToY(0)}
                          stroke="#372F27"
                          strokeWidth={1.6}
                        />
                        <line
                          x1={mX + measureWidth}
                          y1={stepToY(8)}
                          x2={mX + measureWidth}
                          y2={stepToY(0)}
                          stroke="#372F27"
                          strokeWidth={4.2}
                        />
                      </>
                    ) : (
                      <line
                        x1={mX + measureWidth}
                        y1={stepToY(8)}
                        x2={mX + measureWidth}
                        y2={stepToY(0)}
                        stroke="#7D7265"
                        strokeWidth={1.5}
                      />
                    )}

                    {/* Empty measure invitation */}
                    {measure.notes.length === 0 && interactive && (
                      <text
                        x={mX + measureWidth / 2}
                        y={stepToY(4) + 5}
                        fontSize="12"
                        fontWeight="600"
                        fill={isSelectedMeasure ? '#D97706' : '#B8ADA0'}
                        textAnchor="middle"
                        style={{ pointerEvents: 'none' }}
                      >
                        {isSelectedMeasure ? '음표·리듬을 넣어 보세요' : '클릭해 선택'}
                      </text>
                    )}

                    {/* Append cursor indicator when measure selected at end */}
                    {interactive && isSelectedMeasure && selection?.noteIndex === null && mTicks < capTicks && (
                      <line
                        x1={mX + innerPadLeft + (totalWeight > 0 ? (usedWeight / totalWeight) * usableW : 0) + 6}
                        y1={stepToY(8) - 4}
                        x2={mX + innerPadLeft + (totalWeight > 0 ? (usedWeight / totalWeight) * usableW : 0) + 6}
                        y2={stepToY(0) + 4}
                        stroke="#F59E0B"
                        strokeWidth={2.5}
                        strokeLinecap="round"
                        className="cursor-blink"
                      />
                    )}

                    {/* Notes inside Measure */}
                    {measure.notes.map((note: NoteItem, nIdx: number) => {
                      const w = noteWeights[nIdx] || 1;
                      const cx =
                        mX +
                        innerPadLeft +
                        (totalWeight > 0 ? ((runningWeight + w * 0.42) / totalWeight) * usableW : 0);
                      runningWeight += w;

                      const isSelectedNote =
                        isSelectedMeasure && selection?.noteIndex === nIdx;
                      const isPlayingNote =
                        isPlayingMeasure && playingPosition?.noteIndex === nIdx;
                      const lyricSyllable = lyricsMap.get(note.id) || '';

                      // Placeholder '?' note
                      if (note.isPlaceholder) {
                        const midY = stepToY(4);
                        return (
                          <g
                            key={note.id}
                            style={{ cursor: interactive ? 'pointer' : 'default' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              interactive && onSelectNote?.(mIdx, nIdx);
                            }}
                          >
                            {(isSelectedNote || isPlayingNote) && (
                              <circle
                                cx={cx}
                                cy={midY}
                                r={15}
                                fill={isPlayingNote ? 'rgba(79,70,229,0.22)' : 'rgba(245,158,11,0.26)'}
                              />
                            )}
                            <circle
                              cx={cx}
                              cy={midY}
                              r={10.5}
                              fill={isSelectedNote ? '#FEF3C7' : '#E7E5E4'}
                              stroke={isSelectedNote ? '#D97706' : '#78716C'}
                              strokeWidth={isSelectedNote ? 2.2 : 1.6}
                              strokeDasharray="3 2"
                            />
                            <text
                              x={cx}
                              y={midY + 4.5}
                              fontSize="13"
                              fontWeight="800"
                              fill={isSelectedNote ? '#B45309' : '#57534E'}
                              textAnchor="middle"
                            >
                              ?
                            </text>
                            {/* Mini duration stem indicator */}
                            {note.ticks < 16 && (
                              <>
                                <line x1={cx + 8.5} y1={midY - 3} x2={cx + 8.5} y2={midY - 26} stroke="#A8A29E" strokeWidth={1.6} />
                                {(note.ticks === 2 || note.ticks === 3 || note.ticks === 1) && (
                                  <path
                                    d={`M${cx + 8.5} ${midY - 26} C${cx + 15} ${midY - 23} ${cx + 16} ${midY - 17} ${cx + 13} ${midY - 13}`}
                                    stroke="#A8A29E"
                                    strokeWidth={1.8}
                                    fill="none"
                                  />
                                )}
                                {note.ticks === 1 && (
                                  <path
                                    d={`M${cx + 8.5} ${midY - 20} C${cx + 15} ${midY - 17} ${cx + 16} ${midY - 11} ${cx + 13} ${midY - 7}`}
                                    stroke="#A8A29E"
                                    strokeWidth={1.8}
                                    fill="none"
                                  />
                                )}
                              </>
                            )}
                            {(note.ticks === 3 || note.ticks === 6 || note.ticks === 12) && (
                              <circle cx={cx + 14} cy={midY} r={2} fill="#78716C" />
                            )}
                            <text x={cx} y={115} fontSize="10.5" fontWeight="700" fill="#A8A29E" textAnchor="middle">
                              ?
                            </text>
                          </g>
                        );
                      }

                      // Rest
                      if (note.isRest || note.pitches.length === 0) {
                        const restColor = isPlayingNote ? '#4F46E5' : isSelectedNote ? '#D97706' : '#4A4137';
                        return (
                          <g
                            key={note.id}
                            style={{ cursor: interactive ? 'pointer' : 'default' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              interactive && onSelectNote?.(mIdx, nIdx);
                            }}
                          >
                            {(isSelectedNote || isPlayingNote) && (
                              <rect
                                x={cx - 13}
                                y={stepToY(7) - 6}
                                width={26}
                                height={42}
                                rx={8}
                                fill={isPlayingNote ? 'rgba(79,70,229,0.16)' : 'rgba(245,158,11,0.2)'}
                              />
                            )}
                            {renderRestSvg(note.ticks, cx, restColor)}
                          </g>
                        );
                      }

                      // Pitched Note (single or chord)
                      const sortedPitches = [...note.pitches].sort((a, b) => a - b);
                      const positions = sortedPitches.map((p) => ({
                        midi: p,
                        ...getStaffPosition(p, song.keyId),
                        solfege: getSolfegeInfo(p, song.keyId),
                      }));
                      const lowest = positions[0];
                      const highest = positions[positions.length - 1];
                      const stemDown = highest.step >= 4 && lowest.step >= 3;
                      const isWhole = note.ticks === 16;
                      const isHollow = note.ticks >= 8;
                      const hasDot = note.ticks === 3 || note.ticks === 6 || note.ticks === 12;
                      const flagCount = note.ticks === 1 ? 2 : note.ticks === 2 || note.ticks === 3 ? 1 : 0;

                      const noteColor = isPlayingNote ? '#4F46E5' : isSelectedNote ? '#D97706' : '#26201B';
                      const stemX = stemDown ? cx - 6.2 : cx + 6.2;
                      const stemStartY = stemDown ? stepToY(highest.step) : stepToY(lowest.step);
                      const stemEndY = stemDown
                        ? stepToY(lowest.step) + 30
                        : stepToY(highest.step) - 30;

                      const showSolfege = song.lyricsDisplay === 'solfege' || song.lyricsDisplay === 'both';
                      const showLyrics = song.lyricsDisplay === 'lyrics' || song.lyricsDisplay === 'both';

                      return (
                        <g
                          key={note.id}
                          style={{ cursor: interactive ? 'pointer' : 'default' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            interactive && onSelectNote?.(mIdx, nIdx);
                          }}
                        >
                          {/* Selection / Playback halo */}
                          {(isSelectedNote || isPlayingNote) && (
                            <rect
                              x={cx - 14}
                              y={Math.min(stepToY(highest.step), stemEndY) - 8}
                              width={28}
                              height={Math.abs(Math.max(stepToY(lowest.step), stemEndY) - Math.min(stepToY(highest.step), stemEndY)) + 18}
                              rx={10}
                              fill={isPlayingNote ? 'rgba(79,70,229,0.18)' : 'rgba(245,158,11,0.22)'}
                            />
                          )}

                          {/* Ledger lines & Noteheads */}
                          {positions.map((pos, pIdx) => {
                            const ny = stepToY(pos.step);
                            // Avoid overlap for adjacent second intervals in chords
                            const prev = positions[pIdx - 1];
                            const offsetX = prev && pos.step - prev.step === 1 ? (stemDown ? -10 : 10) : 0;
                            // If a lower note in this chord also has an accidental within 3 steps, stagger further left
                            const prevAccNearby = positions
                              .slice(0, pIdx)
                              .some((other) => other.accidental && Math.abs(pos.step - other.step) <= 3);
                            // Crisp ~1.8px gap between vector accidental right edge and notehead left edge (cx - 6.7)
                            const accCenterX = cx + offsetX - 11.7 - (prevAccNearby ? 8.2 : 0);

                            return (
                              <g key={`${note.id}_${pos.midi}`}>
                                {renderLedgerLines(pos.step, cx + offsetX)}
                                {pos.accidental &&
                                  renderAccidentalSvg(pos.accidental, accCenterX, ny, noteColor)}
                                <ellipse
                                  cx={cx + offsetX}
                                  cy={ny}
                                  rx={isWhole ? 7.4 : 6.7}
                                  ry={4.9}
                                  fill={isHollow ? '#FDFBF7' : noteColor}
                                  stroke={noteColor}
                                  strokeWidth={isHollow ? 2.4 : 0}
                                  transform={`rotate(-16 ${cx + offsetX} ${ny})`}
                                />
                                {hasDot && (
                                  <circle
                                    cx={cx + offsetX + 11.5}
                                    cy={pos.step % 2 === 0 ? ny - 2.5 : ny}
                                    r={2.2}
                                    fill={noteColor}
                                  />
                                )}
                              </g>
                            );
                          })}

                          {/* Stem & Flags */}
                          {!isWhole && (
                            <>
                              <line
                                x1={stemX}
                                y1={stemStartY}
                                x2={stemX}
                                y2={stemEndY}
                                stroke={noteColor}
                                strokeWidth={1.9}
                                strokeLinecap="round"
                              />
                              {flagCount >= 1 && (
                                <path
                                  d={
                                    stemDown
                                      ? `M${stemX} ${stemEndY} C${stemX + 8} ${stemEndY - 3} ${stemX + 10} ${stemEndY - 10} ${stemX + 6} ${stemEndY - 15}`
                                      : `M${stemX} ${stemEndY} C${stemX + 8} ${stemEndY + 3} ${stemX + 10} ${stemEndY + 10} ${stemX + 6} ${stemEndY + 15}`
                                  }
                                  stroke={noteColor}
                                  strokeWidth={2.1}
                                  strokeLinecap="round"
                                  fill="none"
                                />
                              )}
                              {flagCount >= 2 && (
                                <path
                                  d={
                                    stemDown
                                      ? `M${stemX} ${stemEndY - 6} C${stemX + 8} ${stemEndY - 9} ${stemX + 10} ${stemEndY - 16} ${stemX + 6} ${stemEndY - 21}`
                                      : `M${stemX} ${stemEndY + 6} C${stemX + 8} ${stemEndY + 9} ${stemX + 10} ${stemEndY + 16} ${stemX + 6} ${stemEndY + 21}`
                                  }
                                  stroke={noteColor}
                                  strokeWidth={2.1}
                                  strokeLinecap="round"
                                  fill="none"
                                />
                              )}
                            </>
                          )}

                          {/* Solfege label under staff (color-coded) */}
                          {showSolfege && (
                            <text
                              x={cx}
                              y={115}
                              fontSize="11.5"
                              fontWeight="800"
                              fill={lowest.solfege.color.dark}
                              textAnchor="middle"
                            >
                              {lowest.solfege.label}
                              {sortedPitches.length > 1 ? '+' : ''}
                            </text>
                          )}

                          {/* Lyrics row */}
                          {showLyrics && lyricSyllable && (
                            <text
                              x={cx}
                              y={showSolfege ? 134 : 118}
                              fontSize="13"
                              fontWeight="700"
                              fill="#26201B"
                              textAnchor="middle"
                            >
                              {lyricSyllable}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>
          );
        })}
      </div>
    </div>
  );
};
