import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { TOUR_STEPS } from '../data/musicConstants';

interface TourOverlayProps {
  onClose: () => void;
}

export const TourOverlay: React.FC<TourOverlayProps> = ({ onClose }) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const step = TOUR_STEPS[stepIdx];

  useEffect(() => {
    const updateRect = () => {
      const el = document.querySelector(step.targetSelector);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setRect(el.getBoundingClientRect());
      } else {
        setRect(null);
      }
    };
    updateRect();
    const t = window.setTimeout(updateRect, 260);
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [step.targetSelector]);

  return (
    <div className="tour-overlay" role="dialog" aria-modal="true" aria-label="사용방법 안내">
      {rect && (
        <div
          className="tour-spotlight"
          style={{
            top: Math.max(4, rect.top - 6),
            left: Math.max(4, rect.left - 6),
            width: Math.min(window.innerWidth - 8, rect.width + 12),
            height: rect.height + 12,
          }}
        />
      )}

      <div className="tour-card">
        <div className="tour-card-top">
          <span className="tour-step-pill">
            {stepIdx + 1} / {TOUR_STEPS.length}
          </span>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="안내 닫기">
            <X size={18} />
          </button>
        </div>
        <h4>{step.title}</h4>
        <p>{step.body}</p>
        <div className="tour-card-footer">
          <button type="button" className="btn-link" onClick={onClose}>
            건너뛰기
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            >
              <ChevronLeft size={15} /> 이전
            </button>
            {stepIdx < TOUR_STEPS.length - 1 ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
              >
                다음 <ChevronRight size={15} />
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={onClose}>
                시작하기!
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
