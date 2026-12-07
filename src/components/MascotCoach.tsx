import React from 'react';
import { CompletionReport } from '../types/music';

interface MascotCoachProps {
  hint: string;
  mood: CompletionReport['mascotMood'];
  isPlaying: boolean;
  onClickHint: () => void;
}

export const MascotCoach: React.FC<MascotCoachProps> = ({ hint, mood, isPlaying, onClickHint }) => {
  const accentColor =
    mood === 'celebrate' ? '#10B981' : mood === 'encourage' ? '#F59E0B' : '#4F46E5';

  return (
    <div className="mascot-coach-bar" data-tour="mascot-coach">
      <button
        type="button"
        className={`mascot-avatar-btn ${isPlaying ? 'bouncing' : ''}`}
        onClick={onClickHint}
        title="푸른우리에게 다음 할 일 듣기"
        aria-label="푸른우리에게 힌트 듣기"
      >
        <svg width="42" height="42" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          {/* Musical stem & flag */}
          <path
            d="M42 36 V11 C42 11 54 14 55 24 C50 22 46 22 42 24"
            fill="#10B981"
            stroke="#2E2640"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Note body */}
          <ellipse
            cx="28"
            cy="41"
            rx="16"
            ry="13.5"
            fill={accentColor}
            stroke="#2E2640"
            strokeWidth="2.8"
            transform="rotate(-10 28 41)"
          />
          {/* Subtle highlight */}
          <ellipse cx="22" cy="35" rx="4.5" ry="2.5" fill="rgba(255,255,255,0.35)" transform="rotate(-18 22 35)" />
          {/* Eyes */}
          {mood === 'celebrate' ? (
            <>
              <path d="M21 40 Q23 36.5 25 40" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M31 40 Q33 36.5 35 40" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="23" cy="39.5" r="2.4" fill="#FFFFFF" />
              <circle cx="33" cy="39.5" r="2.4" fill="#FFFFFF" />
              <circle cx="23.6" cy="39" r="1" fill="#1F1A14" />
              <circle cx="33.6" cy="39" r="1" fill="#1F1A14" />
            </>
          )}
          {/* Rosy cheeks */}
          <circle cx="19" cy="43.5" r="2.2" fill="rgba(251, 113, 133, 0.55)" />
          <circle cx="37" cy="43.5" r="2.2" fill="rgba(251, 113, 133, 0.55)" />
          {/* Smile */}
          <path
            d={mood === 'thinking' ? 'M25.5 45.5 Q28 44 30.5 45.5' : 'M24.5 44.5 Q28 48.2 31.5 44.5'}
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
        <span className="mascot-badge">푸른우리</span>
      </button>

      <div className="mascot-bubble" role="status" aria-live="polite">
        <span className="mascot-bubble-tag">
          {mood === 'celebrate' ? '🎉 완성 축하해요!' : '💡 푸른우리 코치'}
        </span>
        <p className="mascot-bubble-text">{hint}</p>
      </div>
    </div>
  );
};
