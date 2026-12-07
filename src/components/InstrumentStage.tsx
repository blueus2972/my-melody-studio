import React, { useState } from 'react';
import { Maximize2, Minimize2, Sparkles } from 'lucide-react';
import { ACCIDENTAL_KEYS, INSTRUMENT_MAP, NATURAL_KEYS, PlayableKey } from '../data/musicConstants';
import { InstrumentId, KeySignatureId, LabelMode } from '../types/music';
import { getKoreanPitchName, getSolfegeInfo } from '../utils/musicHelpers';

interface InstrumentStageProps {
  instrument: InstrumentId;
  keyId: KeySignatureId;
  labelMode: LabelMode;
  scaleHelper: boolean;
  isFocusMode: boolean;
  activePitches: number[];
  harmonyMode: boolean;
  onChangeLabelMode: (mode: LabelMode) => void;
  onToggleScaleHelper: () => void;
  onToggleFocusMode: () => void;
  onPressKey: (midi: number) => void;
  onOpenInstrumentPicker: () => void;
}

export const InstrumentStage: React.FC<InstrumentStageProps> = ({
  instrument,
  keyId,
  labelMode,
  scaleHelper,
  isFocusMode,
  activePitches,
  harmonyMode,
  onChangeLabelMode,
  onToggleScaleHelper,
  onToggleFocusMode,
  onPressKey,
  onOpenInstrumentPicker,
}) => {
  const [pressedMidi, setPressedMidi] = useState<number | null>(null);
  const instInfo = INSTRUMENT_MAP[instrument];
  const isBars = instInfo.layout === 'bars';
  const isWood = instInfo.barMaterial === 'wood';

  const triggerKey = (midi: number) => {
    setPressedMidi(midi);
    onPressKey(midi);
    window.setTimeout(() => {
      setPressedMidi((cur) => (cur === midi ? null : cur));
    }, 180);
  };

  const renderKeyLabel = (k: PlayableKey) => {
    if (labelMode === 'hidden') return '';
    if (labelMode === 'keyboard') return k.keyboardKey;
    if (labelMode === 'pitch') return getKoreanPitchName(k.midi, keyId);
    return getSolfegeInfo(k.midi, keyId).label;
  };

  const isKeyActive = (midi: number) => pressedMidi === midi || activePitches.includes(midi);

  return (
    <section className="instrument-stage-card" data-tour="instrument-stage" aria-label="악기 연주 영역">
      <div className="instrument-stage-header">
        <div className="inst-title-group">
          <button
            type="button"
            className="inst-current-pill"
            onClick={onOpenInstrumentPicker}
            title="다른 악기로 바꾸기"
          >
            <span className="inst-emoji">{instInfo.emoji}</span>
            <span className="inst-name">{instInfo.name}</span>
            <span className="inst-change-tag">변경</span>
          </button>

          {harmonyMode && (
            <span className="harmony-badge">화음 쌓기 켜짐 — 건반을 눌러 화음을 더하거나 빼세요</span>
          )}
        </div>

        <div className="inst-controls-group">
          <div className="segmented-control" role="group" aria-label="음판에 보일 글자">
            {(
              [
                ['solfege', '계이름'],
                ['pitch', '음이름'],
                ['keyboard', '자판'],
                ['hidden', '숨김'],
              ] as [LabelMode, string][]
            ).map(([mode, text]) => (
              <button
                key={mode}
                type="button"
                className={`seg-btn ${labelMode === mode ? 'active' : ''}`}
                onClick={() => onChangeLabelMode(mode)}
                aria-pressed={labelMode === mode}
              >
                {text}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`helper-toggle-btn ${scaleHelper ? 'active' : ''}`}
            onClick={onToggleScaleHelper}
            aria-pressed={scaleHelper}
            title="현재 조성 음계에 맞는 건반만 강조해 보여 줍니다"
          >
            <Sparkles size={14} />
            <span>음계 도우미</span>
          </button>

          <button
            type="button"
            className={`focus-toggle-btn ${isFocusMode ? 'active' : ''}`}
            onClick={onToggleFocusMode}
            title={isFocusMode ? '원래 크기로 돌아가기' : '악기와 악보만 크게 보기'}
          >
            {isFocusMode ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            <span>{isFocusMode ? '작게 보기' : '크게 보기'}</span>
          </button>
        </div>
      </div>

      {/* Playable 27-Key Surface */}
      <div className="instrument-board-scroll">
        {isBars ? (
          <div className={`bars-board ${isWood ? 'wood-bars' : 'metal-bars'}`}>
            {/* Upper Accidental Bars Row */}
            <div className="bars-accidentals-layer">
              {ACCIDENTAL_KEYS.map((k) => {
                const sol = getSolfegeInfo(k.midi, keyId);
                const dimmed = scaleHelper && !sol.isInScale;
                const inScaleAccidental = scaleHelper && sol.isInScale;
                const active = isKeyActive(k.midi);
                const leftPct = (((k.betweenNatural ?? 0) + 1) / NATURAL_KEYS.length) * 100;
                const heightPct = 96 - ((k.betweenNatural ?? 0) / NATURAL_KEYS.length) * 20;

                const bg = inScaleAccidental
                  ? `linear-gradient(180deg, ${sol.color.bg} 0%, ${sol.color.dark} 100%)`
                  : isWood
                  ? `linear-gradient(180deg, #57463A 0%, #372B23 100%)`
                  : `linear-gradient(180deg, #475569 0%, #1E293B 100%)`;

                return (
                  <button
                    key={k.midi}
                    type="button"
                    className={`mallet-bar accidental-bar ${dimmed ? 'out-of-scale' : ''} ${inScaleAccidental ? 'in-scale-acc' : ''} ${active ? 'active' : ''}`}
                    style={{
                      left: `${leftPct}%`,
                      height: `${heightPct}%`,
                      background: bg,
                      color: inScaleAccidental ? sol.color.text : '#F8FAFC',
                    }}
                    onClick={() => triggerKey(k.midi)}
                    aria-label={`${sol.label} (${k.noteName})`}
                  >
                    <span className="bar-screw top" />
                    <span className="bar-label">{renderKeyLabel(k)}</span>
                    <span className="bar-screw bottom" />
                  </button>
                );
              })}
            </div>

            {/* Lower Natural Bars Row */}
            <div className="bars-naturals-layer">
              {NATURAL_KEYS.map((k, idx) => {
                const sol = getSolfegeInfo(k.midi, keyId);
                const dimmed = scaleHelper && !sol.isInScale;
                const active = isKeyActive(k.midi);
                const heightPct = 100 - (idx / NATURAL_KEYS.length) * 18;

                return (
                  <button
                    key={k.midi}
                    type="button"
                    className={`mallet-bar natural-bar ${dimmed ? 'out-of-scale' : ''} ${active ? 'active' : ''} ${sol.isTonic ? 'tonic' : ''}`}
                    style={{
                      height: `${heightPct}%`,
                      background: `linear-gradient(180deg, ${sol.color.bg} 0%, ${sol.color.dark} 100%)`,
                      color: sol.color.text,
                    }}
                    onClick={() => triggerKey(k.midi)}
                    aria-label={`${sol.label}${sol.isTonic ? ' 으뜸음' : ''} (${k.noteName})`}
                  >
                    <span className="bar-screw top" />
                    <span className="bar-tonic-star">{sol.isTonic ? '★' : ''}</span>
                    <span className="bar-label">{renderKeyLabel(k)}</span>
                    <span className="bar-screw bottom" />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="piano-board">
            {/* White Keys */}
            <div className="piano-whites-layer">
              {NATURAL_KEYS.map((k) => {
                const sol = getSolfegeInfo(k.midi, keyId);
                const dimmed = scaleHelper && !sol.isInScale;
                const active = isKeyActive(k.midi);

                return (
                  <button
                    key={k.midi}
                    type="button"
                    className={`piano-white-key ${dimmed ? 'out-of-scale' : ''} ${active ? 'active' : ''} ${sol.isTonic ? 'tonic' : ''}`}
                    onClick={() => triggerKey(k.midi)}
                    aria-label={`${sol.label}${sol.isTonic ? ' 으뜸음' : ''} (${k.noteName})`}
                  >
                    {sol.isTonic && <span className="piano-tonic-star">★</span>}
                    <span className="piano-key-label">{renderKeyLabel(k)}</span>
                    <span
                      className="piano-color-dot"
                      style={{ backgroundColor: sol.color.bg, opacity: dimmed ? 0.35 : 1 }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Black Keys */}
            <div className="piano-blacks-layer">
              {ACCIDENTAL_KEYS.map((k) => {
                const sol = getSolfegeInfo(k.midi, keyId);
                const dimmed = scaleHelper && !sol.isInScale;
                const inScaleAccidental = scaleHelper && sol.isInScale;
                const active = isKeyActive(k.midi);
                const leftPct = (((k.betweenNatural ?? 0) + 1) / NATURAL_KEYS.length) * 100;

                return (
                  <button
                    key={k.midi}
                    type="button"
                    className={`piano-black-key ${dimmed ? 'out-of-scale' : ''} ${inScaleAccidental ? 'in-scale-acc' : ''} ${active ? 'active' : ''}`}
                    style={{ left: `${leftPct}%` }}
                    onClick={() => triggerKey(k.midi)}
                    aria-label={`${sol.label} (${k.noteName})`}
                  >
                    {sol.isTonic && <span className="piano-black-star">★</span>}
                    <span className="piano-black-label">{renderKeyLabel(k)}</span>
                    {inScaleAccidental && (
                      <span
                        className="piano-black-color-dot"
                        style={{ backgroundColor: sol.color.bg }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
