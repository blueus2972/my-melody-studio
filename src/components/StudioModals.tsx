import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  ExternalLink,
  FileAudio,
  FileImage,
  FileMusic,
  FolderOpen,
  Link2,
  Printer,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { createShareUrl } from '../utils/shareLink';
import {
  ACCOMPANIMENTS,
  GUIDE_TABS,
  INSTRUMENTS,
  INTENT_PROMPTS,
  KEY_SIGNATURES,
  createStarterTemplates,
} from '../data/musicConstants';
import {
  AccompanimentId,
  CompletionReport,
  InstrumentCategory,
  InstrumentId,
  KeySignatureId,
  LyricsDisplayMode,
  MeasureCount,
  Meter,
  SongProject,
} from '../types/music';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({ title, subtitle, onClose, wide, children, footer }) => (
  <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
    <div className={`modal-card ${wide ? 'modal-wide' : ''}`} onClick={(e) => e.stopPropagation()}>
      <div className="modal-header">
        <div>
          <h3>{title}</h3>
          {subtitle && <p className="modal-subtitle">{subtitle}</p>}
        </div>
        <button type="button" className="icon-close-btn" onClick={onClose} aria-label="닫기">
          <X size={20} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-footer">{footer}</div>}
    </div>
  </div>
);

/* 1. 14-Instrument Categorized Picker */
export const InstrumentPickerModal: React.FC<{
  current: InstrumentId;
  onSelect: (id: InstrumentId) => void;
  onClose: () => void;
}> = ({ current, onSelect, onClose }) => {
  const categories: { id: InstrumentCategory; label: string }[] = [
    { id: 'percussion', label: '건반 · 타악기' },
    { id: 'strings', label: '현악기' },
    { id: 'winds', label: '관악기' },
    { id: 'plucked', label: '발현악기' },
  ];

  return (
    <ModalShell
      title="악기 고르기 (14종)"
      subtitle="악기를 누르면 바로 선택되고 소리를 미리 들을 수 있어요"
      onClose={onClose}
      wide
    >
      <div className="inst-picker-groups">
        {categories.map((cat) => (
          <div key={cat.id} className="inst-picker-group">
            <h4>{cat.label}</h4>
            <div className="inst-picker-grid">
              {INSTRUMENTS.filter((i) => i.category === cat.id).map((inst) => (
                <button
                  key={inst.id}
                  type="button"
                  className={`inst-choice-card ${current === inst.id ? 'active' : ''}`}
                  onClick={() => {
                    onSelect(inst.id);
                    void soundEngine.preloadInstrument(inst.id).then(() => {
                      soundEngine.playNote(60, inst.id, 0.35);
                      window.setTimeout(() => soundEngine.playNote(64, inst.id, 0.35), 110);
                      window.setTimeout(() => soundEngine.playNote(67, inst.id, 0.45), 220);
                    });
                  }}
                >
                  <span className="inst-choice-emoji">{inst.emoji}</span>
                  <div className="inst-choice-text">
                    <strong>{inst.name}</strong>
                    <span>{inst.description}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </ModalShell>
  );
};

/* 2. Key Signature Picker */
export const KeyModal: React.FC<{
  current: KeySignatureId;
  instrument: InstrumentId;
  onSelect: (id: KeySignatureId) => void;
  onClose: () => void;
}> = ({ current, instrument, onSelect, onClose }) => {
  const majors: KeySignatureId[] = ['C', 'G', 'F'];
  const minors: KeySignatureId[] = ['Am', 'Em', 'Dm'];

  const renderGroup = (heading: string, sub: string, ids: KeySignatureId[]) => (
    <div className="key-group">
      <div className="key-group-head">
        <strong>{heading}</strong>
        <span>{sub}</span>
      </div>
      <div className="key-cards">
        {ids.map((id) => {
          const info = KEY_SIGNATURES[id];
          return (
            <button
              key={id}
              type="button"
              className={`key-card ${current === id ? 'active' : ''}`}
              onClick={() => {
                onSelect(id);
                soundEngine.previewKeySignature(id, instrument);
              }}
            >
              <div className="key-card-top">
                <strong>{info.name}</strong>
                <span className="key-badge">{info.badge}</span>
              </div>
              <p>{info.mood}</p>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <ModalShell
      title="조성 고르기"
      subtitle="조성을 누르면 바로 선택되고 대표 화음 소리가 들려요"
      onClose={onClose}
    >
      {renderGroup('장조 (Major)', '밝고 씩씩한 느낌 · 다(도★) / 사(솔★) / 바(파★)', majors)}
      {renderGroup('단조 (Minor)', '서정적이거나 신비로운 느낌 · 가(라★) / 마(미★) / 라(레★)', minors)}
    </ModalShell>
  );
};

/* 3. Meter / Length / Tempo Modal */
export const MeterTempoModal: React.FC<{
  meter: Meter;
  measureCount: MeasureCount;
  bpm: number;
  requireRhythmRule: boolean;
  onApply: (next: { meter: Meter; measureCount: MeasureCount; bpm: number; requireRhythmRule: boolean }) => void;
  onClose: () => void;
}> = ({ meter, measureCount, bpm, requireRhythmRule, onApply, onClose }) => {
  const [draftMeter, setDraftMeter] = useState<Meter>(meter);
  const [draftCount, setDraftCount] = useState<MeasureCount>(measureCount);
  const [draftBpm, setDraftBpm] = useState<number>(bpm);
  const [draftReq, setDraftReq] = useState<boolean>(requireRhythmRule);

  const handleCountChange = (cnt: MeasureCount) => {
    setDraftCount(cnt);
    if (cnt === 8 && draftMeter === '2/4') {
      setDraftMeter('4/4');
    }
  };

  return (
    <ModalShell
      title="곡 길이 · 박자 · 빠르기 설정"
      subtitle="곡의 크기와 리듬 속도를 원하는 대로 맞춰 보세요"
      onClose={onClose}
      wide
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              onApply({ meter: draftMeter, measureCount: draftCount, bpm: draftBpm, requireRhythmRule: draftReq });
              onClose();
            }}
          >
            적용하기
          </button>
        </>
      }
    >
      <div className="setting-section">
        <label className="setting-label">곡 길이</label>
        <div className="choice-row">
          <button
            type="button"
            className={`choice-pill ${draftCount === 8 ? 'active' : ''}`}
            onClick={() => handleCountChange(8)}
          >
            <strong>8마디 (2줄)</strong>
            <span>짧고 알차게 완성하기 좋아요</span>
          </button>
          <button
            type="button"
            className={`choice-pill ${draftCount === 16 ? 'active' : ''}`}
            onClick={() => handleCountChange(16)}
          >
            <strong>16마디 (4줄)</strong>
            <span>풍부한 이야기가 담긴 긴 곡</span>
          </button>
        </div>
      </div>

      <div className="setting-section">
        <label className="setting-label">꼭 넣을 리듬 규칙</label>
        <div className="choice-row">
          <button
            type="button"
            className={`choice-pill ${draftReq ? 'active' : ''}`}
            onClick={() => setDraftReq(true)}
          >
            <strong>⭐ 꼭 넣기 (교과서 과제 모드)</strong>
            <span>필수 리듬 4마디 포함 여부 확인</span>
          </button>
          <button
            type="button"
            className={`choice-pill ${!draftReq ? 'active' : ''}`}
            onClick={() => setDraftReq(false)}
          >
            <strong>자유 작곡 모드</strong>
            <span>규칙 없이 자유롭게 리듬 구성</span>
          </button>
        </div>
      </div>

      <div className="setting-section">
        <label className="setting-label">박자</label>
        <div className="meter-grid">
          {(
            [
              ['2/4', '2/4박자', '씩씩한 행진곡 (16마디 전용)'],
              ['3/4', '3/4박자', '우아하게 춤추는 왈츠 느낌'],
              ['4/4', '4/4박자', '가장 친숙한 동요·노래 박자'],
            ] as [Meter, string, string][]
          ).map(([m, label, desc]) => {
            const disabled = m === '2/4' && draftCount === 8;
            return (
              <div key={m} className={`meter-card ${draftMeter === m ? 'active' : ''} ${disabled ? 'disabled' : ''}`}>
                <strong>{label}</strong>
                <p>{desc}</p>
                <div className="meter-card-actions">
                  <button
                    type="button"
                    className="btn-tiny"
                    onClick={() => soundEngine.previewMeter(m, draftBpm)}
                  >
                    <Volume2 size={13} /> 들어 보기
                  </button>
                  <button
                    type="button"
                    className={`btn-tiny ${draftMeter === m ? 'selected' : ''}`}
                    disabled={disabled}
                    onClick={() => setDraftMeter(m)}
                  >
                    {draftMeter === m ? '선택됨' : '고르기'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="setting-section">
        <label className="setting-label">빠르기 (♩ = {draftBpm})</label>
        <div className="tempo-presets">
          {[
            { label: '느리게 (♩=72)', val: 72 },
            { label: '보통 빠르게 (♩=92)', val: 92 },
            { label: '빠르게 (♩=116)', val: 116 },
            { label: '신나게 (♩=132)', val: 132 },
          ].map((p) => (
            <button
              key={p.val}
              type="button"
              className={`mini-pill ${Math.abs(draftBpm - p.val) <= 3 ? 'active' : ''}`}
              onClick={() => setDraftBpm(p.val)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="tempo-slider-row">
          <span>느리게 (60)</span>
          <input
            type="range"
            min={60}
            max={150}
            value={draftBpm}
            onChange={(e) => setDraftBpm(Number(e.target.value))}
          />
          <span>빠르게 (150)</span>
        </div>
      </div>
    </ModalShell>
  );
};

/* 4. Auto-Accompaniment Modal (NEW UPGRADE) */
export const AccompanimentModal: React.FC<{
  current: AccompanimentId;
  onSelect: (id: AccompanimentId) => void;
  onClose: () => void;
}> = ({ current, onSelect, onClose }) => (
  <ModalShell
    title="자동 반주 고르기"
    subtitle="원하는 반주를 누르면 바로 적용돼요! 현재 조성과 박자에 맞춰 함께 연주됩니다."
    onClose={onClose}
  >
    <div className="acc-grid">
      {ACCOMPANIMENTS.map((acc) => (
        <button
          key={acc.id}
          type="button"
          className={`acc-card ${current === acc.id ? 'active' : ''}`}
          onClick={() => onSelect(acc.id)}
        >
          <span className="acc-emoji">{acc.emoji}</span>
          <div>
            <strong>{acc.name}</strong>
            <p>{acc.description}</p>
          </div>
        </button>
      ))}
    </div>
  </ModalShell>
);

/* 5. Lyrics Modal */
export const LyricsModal: React.FC<{
  song: SongProject;
  onSave: (lines: string[], display: LyricsDisplayMode) => void;
  onClose: () => void;
}> = ({ song, onSave, onClose }) => {
  const lineCount = song.measureCount / 4;
  const [lines, setLines] = useState<string[]>(() =>
    Array.from({ length: lineCount }, (_, i) => song.lyricsLines[i] || '')
  );
  const [display, setDisplay] = useState<LyricsDisplayMode>(song.lyricsDisplay);

  const countLineNotes = (lineIdx: number) => {
    let cnt = 0;
    for (let m = lineIdx * 4; m < lineIdx * 4 + 4; m += 1) {
      const meas = song.measures[m];
      if (!meas) continue;
      cnt += meas.notes.filter((n) => !n.isRest).length;
    }
    return cnt;
  };

  return (
    <ModalShell
      title="가사 쓰기 (선택)"
      subtitle="음표마다 글자가 자동으로 맞춰져요. 한 글자를 길게 늘릴 때는 ‘-’를 써 보세요!"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            취소
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              onSave(lines, display);
              onClose();
            }}
          >
            다 썼어요
          </button>
        </>
      }
    >
      <div className="lyrics-inputs">
        {lines.map((val, idx) => (
          <div key={idx} className="lyrics-line-field">
            <div className="lyrics-line-label">
              <strong>
                {idx + 1}줄 ({idx * 4 + 1}~{idx * 4 + 4}마디)
              </strong>
              <span>음표 {countLineNotes(idx)}개</span>
            </div>
            <input
              type="text"
              value={val}
              placeholder="예: 봄 바 람 솔 솔 불 어 와"
              onChange={(e) => {
                const copy = [...lines];
                copy[idx] = e.target.value;
                setLines(copy);
              }}
            />
          </div>
        ))}
      </div>

      <div className="setting-section" style={{ marginTop: 18 }}>
        <label className="setting-label">악보 아래에 보일 글자</label>
        <div className="segmented-control">
          {(
            [
              ['solfege', '계이름만'],
              ['lyrics', '가사만'],
              ['both', '계이름 + 가사 둘 다'],
            ] as [LyricsDisplayMode, string][]
          ).map(([mode, text]) => (
            <button
              key={mode}
              type="button"
              className={`seg-btn ${display === mode ? 'active' : ''}`}
              onClick={() => setDisplay(mode)}
            >
              {text}
            </button>
          ))}
        </div>
      </div>
    </ModalShell>
  );
};

/* 6. Composition Intent Modal */
export const IntentModal: React.FC<{
  intent: string;
  onSave: (val: string) => void;
  onClose: () => void;
}> = ({ intent, onSave, onClose }) => {
  const [text, setText] = useState(intent);

  const appendPrompt = (prompt: string) => {
    setText((prev) => {
      const prefix = prev.trim() ? `${prev.trim()}\n` : '';
      const next = `${prefix}${prompt} `;
      return next.slice(0, 500);
    });
  };

  return (
    <ModalShell
      title="작곡 의도와 느낌"
      subtitle="어떤 장면이나 마음을 떠올리며 만들었는지 10자 이상 들려주세요"
      onClose={onClose}
      footer={
        <>
          <span className="char-counter">{text.trim().length} / 500자</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>
              취소
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                onSave(text);
                onClose();
              }}
            >
              다 썼어요
            </button>
          </div>
        </>
      }
    >
      <div className="prompt-chips">
        {INTENT_PROMPTS.map((p) => (
          <button key={p} type="button" className="prompt-chip" onClick={() => appendPrompt(p)}>
            + {p}
          </button>
        ))}
      </div>
      <textarea
        className="intent-textarea"
        rows={6}
        maxLength={500}
        value={text}
        placeholder="예: 따뜻한 봄날 운동장에 불어오는 바람을 떠올리며 밝은 다장조 실로폰으로 작곡했어요."
        onChange={(e) => setText(e.target.value)}
      />
    </ModalShell>
  );
};

/* 7. 5-Tab Composition Guide Modal */
export const GuideModal: React.FC<{
  onStartTour: () => void;
  onClose: () => void;
}> = ({ onStartTour, onClose }) => {
  const [tabIdx, setTabIdx] = useState(0);
  const current = GUIDE_TABS[tabIdx];

  return (
    <ModalShell
      title="작곡 도우미"
      subtitle="초등 음악 작곡의 핵심을 5단계로 쉽고 재미있게 배워 봐요"
      onClose={onClose}
      wide
      footer={
        <>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              onClose();
              onStartTour();
            }}
          >
            <Sparkles size={15} /> 화면 안내 투어 보기
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={tabIdx === 0}
              onClick={() => setTabIdx((i) => Math.max(0, i - 1))}
            >
              이전
            </button>
            {tabIdx < GUIDE_TABS.length - 1 ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setTabIdx((i) => Math.min(GUIDE_TABS.length - 1, i + 1))}
              >
                다음
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={onClose}>
                작곡하러 가기
              </button>
            )}
          </div>
        </>
      }
    >
      <div className="guide-tabs">
        {GUIDE_TABS.map((t, idx) => (
          <button
            key={t.id}
            type="button"
            className={`guide-tab-btn ${idx === tabIdx ? 'active' : ''}`}
            onClick={() => setTabIdx(idx)}
          >
            {t.title}
          </button>
        ))}
      </div>
      <div className="guide-content">
        <h4>{current.subtitle}</h4>
        <div className="guide-cards">
          {current.bullets.map((b, i) => (
            <div key={i} className="guide-card">
              <strong>{b.heading}</strong>
              <p>{b.body}</p>
              {b.tip && <div className="guide-tip">💡 {b.tip}</div>}
            </div>
          ))}
        </div>
      </div>
    </ModalShell>
  );
};

/* 8. New Song & Starter Templates Modal */
export const NewSongModal: React.FC<{
  onClearScoreOnly: () => void;
  onResetAll: () => void;
  onLoadTemplate: (tpl: SongProject) => void;
  onTriggerImport: () => void;
  onClose: () => void;
}> = ({ onClearScoreOnly, onResetAll, onLoadTemplate, onTriggerImport, onClose }) => {
  const templates = createStarterTemplates();

  return (
    <ModalShell
      title="새로 만들기 · 예제 곡 불러오기"
      subtitle="빈 악보로 시작하거나 완성된 예제 곡을 불러와 리믹스해 보세요"
      onClose={onClose}
      wide
    >
      <div className="new-actions-grid">
        <button
          type="button"
          className="action-tile"
          onClick={() => {
            onClearScoreOnly();
            onClose();
          }}
        >
          <strong>악보만 새로 비우기</strong>
          <span>곡 제목·학번·이름은 그대로 두고 음표만 비워요</span>
        </button>
        <button
          type="button"
          className="action-tile danger"
          onClick={() => {
            onResetAll();
            onClose();
          }}
        >
          <strong>처음부터 모두 새로</strong>
          <span>제목, 가사, 작곡 의도, 악보를 모두 초기화해요</span>
        </button>
        <button
          type="button"
          className="action-tile"
          onClick={() => {
            onClose();
            onTriggerImport();
          }}
        >
          <strong>
            <FolderOpen size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />내 MP3 불러와 이어 하기
          </strong>
          <span>저장해 둔 내 MP3나 JSON 파일을 다시 열어 이어서 작업해요</span>
        </button>
      </div>

      <div className="template-section">
        <h4>🎵 완성 예제 곡 불러와 들어 보기 / 리믹스</h4>
        <div className="template-grid">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className="template-card"
              onClick={() => {
                onLoadTemplate(tpl);
                onClose();
              }}
            >
              <div className="template-top">
                <strong>{tpl.title}</strong>
                <span>{KEY_SIGNATURES[tpl.keyId].name}</span>
              </div>
              <p>
                {tpl.meter}박자 · ♩={tpl.bpm} · {INSTRUMENTS.find((i) => i.id === tpl.instrument)?.name}
              </p>
            </button>
          ))}
        </div>
      </div>
    </ModalShell>
  );
};

/* 9. Submit & Export Modal */
export const SubmitModal: React.FC<{
  report: CompletionReport;
  isExporting: boolean;
  onExportMp3: (isPractice: boolean) => void;
  onExportPng: (isPractice: boolean) => void;
  onExportMidi: (isPractice: boolean) => void;
  onOpenShareLink: () => void;
  onPrint: () => void;
  onTriggerImport: () => void;
  onClose: () => void;
}> = ({
  report,
  isExporting,
  onExportMp3,
  onExportPng,
  onExportMidi,
  onOpenShareLink,
  onPrint,
  onTriggerImport,
  onClose,
}) => (
  <ModalShell
    title="내기 전에 확인해요"
    subtitle={
      report.isReadyToSubmit
        ? '모든 필수 항목을 채웠어요! 패들렛 링크로 공유하거나 파일로 저장해 보세요.'
        : '필수 항목을 모두 채우면 제출용 파일이 열려요. 완성 전에도 링크 공유나 연습용 저장이 가능해요!'
    }
    onClose={onClose}
    wide
    footer={
      <button type="button" className="btn-secondary" onClick={onClose}>
        계속 다듬기
      </button>
    }
  >
    <div className="checklist-box">
      {report.checks.map((c) => (
        <div key={c.id} className={`check-row ${c.passed ? 'passed' : c.required ? 'missing' : 'bonus'}`}>
          <div className="check-icon">
            {c.passed ? (
              <CheckCircle2 size={18} color="#10B981" />
            ) : c.required ? (
              <Circle size={18} color="#EF4444" />
            ) : (
              <Star size={18} color="#F59E0B" />
            )}
          </div>
          <div className="check-copy">
            <strong>
              {!c.required && <span className="bonus-tag">★ 보너스</span>} {c.label}
            </strong>
            <span>{c.detail}</span>
          </div>
        </div>
      ))}
    </div>

    <button
      type="button"
      className="share-hero-btn"
      onClick={() => {
        onClose();
        onOpenShareLink();
      }}
    >
      <Link2 size={20} />
      <div>
        <strong>🔗 패들렛 공유 링크 만들기 (추천!)</strong>
        <span>MP3 다운로드 없이 링크만 패들렛에 올리면 친구들이 클릭 한 번으로 악보와 음악을 바로 감상해요</span>
      </div>
    </button>

    <div className="export-actions-grid">
      <button
        type="button"
        className="export-btn primary-mp3"
        disabled={isExporting}
        onClick={() => onExportMp3(!report.isReadyToSubmit)}
      >
        <FileAudio size={20} />
        <div>
          <strong>{report.isReadyToSubmit ? 'MP3 소리 파일 저장' : '연습용 MP3 저장'}</strong>
          <span>다시 불러와 이어 하기 데이터 포함</span>
        </div>
      </button>

      <button
        type="button"
        className="export-btn primary-png"
        disabled={isExporting}
        onClick={() => onExportPng(!report.isReadyToSubmit)}
      >
        <FileImage size={20} />
        <div>
          <strong>{report.isReadyToSubmit ? '악보 그림 PNG 저장' : '연습용 악보 PNG 저장'}</strong>
          <span>제목·가사·작곡 의도가 담긴 고화질 악보</span>
        </div>
      </button>

      <button
        type="button"
        className="export-btn"
        disabled={isExporting}
        onClick={() => onExportMidi(!report.isReadyToSubmit)}
      >
        <FileMusic size={20} />
        <div>
          <strong>MIDI (.mid) 파일 저장</strong>
          <span>GarageBand · MuseScore 등에서 열기</span>
        </div>
      </button>

      <button type="button" className="export-btn" onClick={onPrint}>
        <Printer size={20} />
        <div>
          <strong>악보 바로 인쇄하기</strong>
          <span>종이 악보로 깔끔하게 출력해요</span>
        </div>
      </button>
    </div>

    <div className="import-resume-row">
      <button
        type="button"
        className="btn-link"
        onClick={() => {
          onClose();
          onTriggerImport();
        }}
      >
        <Download size={15} /> 저장해 둔 내 MP3 불러와 이어 하기
      </button>
    </div>
  </ModalShell>
);

/* 10. Padlet / URL Link Share Modal */
export const ShareLinkModal: React.FC<{
  song: SongProject;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({ song, onNotify, onClose }) => {
  const [mode, setMode] = useState<'listen' | 'edit'>('listen');
  const [shareUrl, setShareUrl] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    void createShareUrl(song, mode).then((url) => {
      if (active) {
        setShareUrl(url);
        setCopied(false);
      }
    });
    return () => {
      active = false;
    };
  }, [song, mode]);

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onNotify('공유 링크를 복사했어요! 패들렛에 바로 붙여 넣으세요.');
    } catch {
      onNotify('아래 주소창을 선택해 직접 복사해 주세요.');
    }
  };

  return (
    <ModalShell
      title="🔗 내 음악 링크로 공유하기 (패들렛용)"
      subtitle="별도 로그인이나 파일 업로드 없이 링크 하나로 친구들과 작품을 나눌 수 있어요"
      onClose={onClose}
    >
      <div className="share-mode-row">
        <button
          type="button"
          className={`choice-pill ${mode === 'listen' ? 'active' : ''}`}
          onClick={() => setMode('listen')}
        >
          <strong>🎧 감상실 링크 (패들렛 추천)</strong>
          <span>링크를 열면 친구의 악보와 연주 화면이 바로 떠요</span>
        </button>
        <button
          type="button"
          className={`choice-pill ${mode === 'edit' ? 'active' : ''}`}
          onClick={() => setMode('edit')}
        >
          <strong>✏️ 이어서 편집 링크</strong>
          <span>다른 기기에서 내 곡을 이어서 수정하거나 리믹스해요</span>
        </button>
      </div>

      <div className="share-url-box">
        <label className="setting-label">공유 링크 ({shareUrl.length}자)</label>
        <div className="share-url-input-row">
          <input
            type="text"
            readOnly
            value={shareUrl}
            onFocus={(e) => e.target.select()}
          />
          <button type="button" className="btn-primary" onClick={() => void handleCopy()}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            <span>{copied ? '복사됨!' : '링크 복사'}</span>
          </button>
        </div>
      </div>

      <div className="share-padlet-guide">
        <strong>📌 패들렛(Padlet)에 올리는 방법</strong>
        <ol>
          <li>위에서 <b>링크 복사</b> 버튼을 누르세요.</li>
          <li>패들렛에서 <b>+ 글쓰기</b> → <b>링크(🔗)</b> 아이콘을 누르고 붙여 넣기 하세요.</li>
          <li>친구들이 링크를 누르면 <b>{song.title || '내 노래'}</b> 악보와 실제 악기 소리를 바로 감상할 수 있어요!</li>
        </ol>
        {shareUrl && (
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-link"
            style={{ marginTop: 6 }}
          >
            <ExternalLink size={14} /> 새 탭에서 공유 화면 미리 보기
          </a>
        )}
      </div>
    </ModalShell>
  );
};
