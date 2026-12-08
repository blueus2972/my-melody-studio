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
import { generateQrMatrix } from '../utils/qrCode';
import { createSmartShareUrl } from '../utils/shareLink';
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
    const safe = Math.max(4, Math.min(32, Math.round(cnt / 4) * 4));
    setDraftCount(safe);
  };

  const lineCount = Math.round(draftCount / 4);

  return (
    <ModalShell
      title="곡 길이 · 박자 · 빠르기 설정"
      subtitle="1줄(4마디)부터 최대 8줄(32마디)까지 원하는 길이로 자유롭게 늘릴 수 있어요"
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
        <label className="setting-label">
          곡 길이: {lineCount}줄 ({draftCount}마디)
        </label>
        <div className="tempo-presets">
          {[4, 8, 12, 16, 20, 24, 32].map((cnt) => (
            <button
              key={cnt}
              type="button"
              className={`mini-pill ${draftCount === cnt ? 'active' : ''}`}
              onClick={() => handleCountChange(cnt)}
            >
              {cnt / 4}줄 ({cnt}마디)
            </button>
          ))}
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
        <div className="meter-grid meter-grid-4">
          {(
            [
              ['2/4', '2/4박자', '씩씩한 행진곡 느낌'],
              ['3/4', '3/4박자', '우아한 궁정 미뉴에트·왈츠'],
              ['4/4', '4/4박자', '밝고 친숙한 동요·소나타'],
              ['6/8', '6/8박자', '물결치듯 낭만적인 6박자'],
            ] as [Meter, string, string][]
          ).map(([m, label, desc]) => (
            <div key={m} className={`meter-card ${draftMeter === m ? 'active' : ''}`}>
              <strong>{label}</strong>
              <p>{desc}</p>
              <div className="meter-card-actions">
                <button
                  type="button"
                  className="btn-tiny"
                  onClick={() => soundEngine.previewMeter(m, draftBpm)}
                >
                  <Volume2 size={13} /> 듣기
                </button>
                <button
                  type="button"
                  className={`btn-tiny ${draftMeter === m ? 'selected' : ''}`}
                  onClick={() => setDraftMeter(m)}
                >
                  {draftMeter === m ? '선택됨' : '고르기'}
                </button>
              </div>
            </div>
          ))}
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

/* 10. Padlet / URL Link + QR Share Modal */
export const ShareLinkModal: React.FC<{
  song: SongProject;
  onLiveLinked: (id: string, editToken: string) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({ song, onLiveLinked, onNotify, onClose }) => {
  const [mode, setMode] = useState<'listen' | 'edit'>('listen');
  const [shareUrl, setShareUrl] = useState<string>('');
  const [isLive, setIsLive] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void createSmartShareUrl(song, mode).then((res) => {
      if (!active) return;
      setShareUrl(res.url);
      setIsLive(res.isLive);
      setLoading(false);
      setCopied(false);
      if (res.isLive && res.id && res.editToken) {
        onLiveLinked(res.id, res.editToken);
      }
    });
    return () => {
      active = false;
    };
  }, [song, mode, onLiveLinked]);

  const qrMatrix = shareUrl ? generateQrMatrix(shareUrl) : null;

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
      title="🔗 내 음악 링크 · QR 공유하기 (패들렛용)"
      subtitle="링크나 QR 코드로 친구들에게 바로 내 작품을 들려줄 수 있어요"
      onClose={onClose}
      wide
    >
      <div className="share-mode-row">
        <button
          type="button"
          className={`choice-pill ${mode === 'listen' ? 'active' : ''}`}
          onClick={() => setMode('listen')}
        >
          <strong>🎧 단독 감상 링크 (패들렛 추천)</strong>
          <span>링크를 열면 딱 이 곡 하나만 악보와 함께 열려요</span>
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

      {/* Live vs Snapshot Sync Status Banner */}
      {!loading && (
        <div className={`share-sync-banner ${isLive ? 'live' : 'snapshot'}`}>
          {isLive ? (
            <>
              <strong>☁️ 실시간 자동 반영 링크 활성화!</strong>
              <span>
                이 링크를 패들렛에 한 번만 올려 두면, 나중에 곡을 수정해도 <b>다시 공유할 필요 없이</b> 자동으로 최신 버전이 반영돼요.
              </span>
            </>
          ) : (
            <>
              <strong>📌 스냅샷 링크 안내 (수정 후 다시 공유 필요)</strong>
              <span>
                현재는 서버 저장소 없이 링크 안에 곡을 담는 방식이라, 패들렛에 올린 뒤 곡을 고치면 <b>새 링크를 다시 복사해 올려야</b> 수정 내용이 반영돼요.
                (선생님이 Vercel 대시보드 → Storage에서 무료 Upstash Redis를 연결하면 수정 시 자동 반영됩니다!)
              </span>
            </>
          )}
        </div>
      )}

      <div className="share-body-split">
        <div className="share-left-col">
          <div className="share-url-box">
            <label className="setting-label">
              {loading ? '공유 링크 만드는 중...' : `공유 링크 (${shareUrl.length}자)`}
            </label>
            <div className="share-url-input-row">
              <input
                type="text"
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
              />
              <button type="button" className="btn-primary" disabled={!shareUrl} onClick={() => void handleCopy()}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                <span>{copied ? '복사됨!' : '링크 복사'}</span>
              </button>
            </div>
          </div>

          <div className="share-padlet-guide">
            <strong>📌 패들렛(Padlet)에 올리는 방법</strong>
            <ol>
              <li>위에서 <b>링크 복사</b> 버튼을 누르세요.</li>
              <li>패들렛에서 <b>+ 글쓰기</b> → <b>링크(🔗)</b> 아이콘에 붙여 넣으세요.</li>
              <li>친구들이 링크를 누르면 <b>{song.title || '내 노래'}</b> 한 곡만 깔끔하게 열려 바로 들을 수 있어요!</li>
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
        </div>

        {/* Client-side QR Code (from nado-mozart-v2) */}
        {qrMatrix && (
          <div className="share-qr-card">
            <svg
              width="148"
              height="148"
              viewBox={`-2 -2 ${qrMatrix.length + 4} ${qrMatrix.length + 4}`}
              shapeRendering="crispEdges"
              aria-label="공유 링크 QR 코드"
            >
              <rect x={-2} y={-2} width={qrMatrix.length + 4} height={qrMatrix.length + 4} fill="#ffffff" />
              {qrMatrix.map((row, r) =>
                row.map((dark, c) => (dark ? <rect key={`${r}_${c}`} x={c} y={r} width={1} height={1} fill="#1F1A14" /> : null))
              )}
            </svg>
            <span>📱 태블릿·폰 카메라로 스캔</span>
          </div>
        )}
      </div>
    </ModalShell>
  );
};
