import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Disc3, Edit3, Loader2, Music, Play, SkipForward, Square, Upload } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ACCOMPANIMENTS, INSTRUMENTS, INSTRUMENT_MAP, KEY_SIGNATURES } from '../data/musicConstants';
import { AccompanimentId, InstrumentId, SongProject } from '../types/music';
import { importSongFromFile } from '../utils/exporters';
import { StaffScore } from './StaffScore';

interface ListeningRoomProps {
  currentSong: SongProject;
  sharedSong?: SongProject | null;
  /** When true (opened from a Padlet/URL share link), show ONLY that single shared song with no playlist or auto-next */
  sharedOnlyMode?: boolean;
  library: SongProject[];
  onClose: () => void;
  onAddToLibrary: (song: SongProject) => void;
  onLoadIntoEditor: (song: SongProject) => void;
  onNotify: (msg: string) => void;
}

export const ListeningRoom: React.FC<ListeningRoomProps> = ({
  currentSong,
  sharedSong,
  sharedOnlyMode = false,
  library,
  onClose,
  onAddToLibrary,
  onLoadIntoEditor,
  onNotify,
}) => {
  const isSingleSharedView = Boolean(sharedOnlyMode && sharedSong);

  const allSongs: SongProject[] = useMemo(() => {
    if (isSingleSharedView && sharedSong) {
      return [{ ...sharedSong, id: '__shared__' }];
    }
    const list: SongProject[] = [];
    if (sharedSong) {
      list.push({ ...sharedSong, id: '__shared__' });
    }
    list.push({ ...currentSong, id: '__current__', title: currentSong.title || '내 작업 중인 곡' });
    library.forEach((s) => {
      if (s.id !== currentSong.id && s.id !== sharedSong?.id) {
        list.push(s);
      }
    });
    return list;
  }, [currentSong, isSingleSharedView, library, sharedSong]);

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [autoNext, setAutoNext] = useState(!isSingleSharedView);
  const [playingPos, setPlayingPos] = useState<{ measureIndex: number; noteIndex: number | null } | null>(null);
  const [previewInst, setPreviewInst] = useState<InstrumentId>(allSongs[0].instrument);
  const [previewAcc, setPreviewAcc] = useState<AccompanimentId>(allSongs[0].accompaniment);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const autoNextRef = useRef(autoNext);
  const selectedIdxRef = useRef(selectedIdx);
  const currentMeasureRef = useRef(0);
  const autoNextTimerRef = useRef<number | null>(null);

  autoNextRef.current = autoNext;
  selectedIdxRef.current = selectedIdx;

  const activeSong = allSongs[selectedIdx] || allSongs[0];

  const clearAutoNextTimer = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, []);

  const stopPlay = useCallback(() => {
    clearAutoNextTimer();
    soundEngine.stop();
    setIsPlaying(false);
    setIsLoadingAudio(false);
    setPlayingPos(null);
    currentMeasureRef.current = 0;
  }, [clearAutoNextTimer]);

  useEffect(() => {
    setPreviewInst(activeSong.instrument);
    setPreviewAcc(activeSong.accompaniment);
    void soundEngine.preloadInstrument(activeSong.instrument);
  }, [activeSong.id, activeSong.instrument, activeSong.accompaniment]);

  useEffect(() => {
    return () => {
      clearAutoNextTimer();
      soundEngine.stop();
    };
  }, [clearAutoNextTimer]);

  const startPlay = useCallback(
    (
      songToPlay: SongProject,
      instOverride: InstrumentId,
      accOverride: AccompanimentId,
      startMeasure = 0
    ) => {
      clearAutoNextTimer();
      setIsPlaying(true);
      currentMeasureRef.current = startMeasure;

      void soundEngine.playSong(songToPlay, {
        startMeasure,
        overrideInstrument: instOverride,
        overrideAccompaniment: accOverride,
        onLoadingChange: (loading) => setIsLoadingAudio(loading),
        onProgress: (mIdx, nIdx) => {
          currentMeasureRef.current = mIdx;
          setPlayingPos({ measureIndex: mIdx, noteIndex: nIdx });
        },
        onNaturalEnd: () => {
          setIsPlaying(false);
          setPlayingPos(null);
          currentMeasureRef.current = 0;

          if (!isSingleSharedView && autoNextRef.current && allSongs.length > 1) {
            const nextIdx = (selectedIdxRef.current + 1) % allSongs.length;
            autoNextTimerRef.current = window.setTimeout(() => {
              const nextSong = allSongs[nextIdx];
              if (!nextSong) return;
              setSelectedIdx(nextIdx);
              setPreviewInst(nextSong.instrument);
              setPreviewAcc(nextSong.accompaniment);
              startPlay(nextSong, nextSong.instrument, nextSong.accompaniment, 0);
            }, 500);
          }
        },
      });
    },
    [allSongs, clearAutoNextTimer, isSingleSharedView]
  );

  const handleSwitchInstrument = (instId: InstrumentId) => {
    setPreviewInst(instId);
    if (isPlaying) {
      // Cleanly restart from the current measure with the new instrument (zero overlap!)
      startPlay(activeSong, instId, previewAcc, currentMeasureRef.current);
    } else {
      void soundEngine.preloadInstrument(instId).then(() => {
        soundEngine.playNote(67, instId, 0.42);
      });
    }
  };

  const handleSwitchAccompaniment = (accId: AccompanimentId) => {
    setPreviewAcc(accId);
    if (isPlaying) {
      // Cleanly restart from the current measure with the new accompaniment (zero overlap!)
      startPlay(activeSong, previewInst, accId, currentMeasureRef.current);
    }
  };

  const handleImport = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      try {
        const imported = await importSongFromFile(file);
        onAddToLibrary(imported);
        onNotify(`‘${imported.title}’ 작품을 감상실에 불러왔어요!`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : '파일을 불러오지 못했어요.');
      }
    }
  };

  return (
    <div className="listening-room-overlay" role="dialog" aria-modal="true" aria-label="감상실">
      <div className="listening-room-header">
        <div className="lr-brand">
          <Disc3 size={24} className={isPlaying ? 'spin-slow' : ''} />
          <div>
            <h2>{isSingleSharedView ? '🔗 친구의 작품 감상하기' : '푸른우리 감상실'}</h2>
            <p>
              {isSingleSharedView
                ? '공유받은 곡을 악보와 함께 감상하고 다른 악기로도 들어 보세요'
                : '내 곡과 친구들의 작품을 14가지 실제 악기 소리와 반주로 감상해 보세요'}
            </p>
          </div>
        </div>
        <div className="lr-header-actions">
          {!isSingleSharedView && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,.json"
                multiple
                hidden
                onChange={(e) => {
                  void handleImport(e.target.files);
                  e.target.value = '';
                }}
              />
              <button type="button" className="btn-secondary" onClick={() => fileInputRef.current?.click()}>
                <Upload size={16} />
                <span>작품 불러오기 (MP3/JSON)</span>
              </button>
            </>
          )}
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              stopPlay();
              onClose();
            }}
          >
            <ArrowLeft size={16} />
            <span>{isSingleSharedView ? '나도 작곡하러 가기' : '만들기로 돌아가기'}</span>
          </button>
        </div>
      </div>

      <div className={`listening-room-body ${isSingleSharedView ? 'single-shared-view' : ''}`}>
        {/* Playlist Sidebar (hidden in single-song Padlet share link view) */}
        {!isSingleSharedView && (
          <aside className="lr-sidebar">
            <div className="lr-sidebar-title">
              <Music size={16} />
              <span>작품 목록 ({allSongs.length})</span>
            </div>
            <div className="lr-playlist">
              {allSongs.map((s, idx) => (
                <button
                  key={`${s.id}_${idx}`}
                  type="button"
                  className={`lr-track-card ${idx === selectedIdx ? 'active' : ''}`}
                  onClick={() => {
                    stopPlay();
                    setSelectedIdx(idx);
                  }}
                >
                  <div className="lr-track-top">
                    <span className="lr-track-title">
                      {s.id === '__shared__' ? '🔗 ' : s.id === '__current__' ? '⭐ ' : ''}
                      {s.title || '제목 없음'}
                    </span>
                    <span className="lr-track-badge">{KEY_SIGNATURES[s.keyId].name}</span>
                  </div>
                  <div className="lr-track-meta">
                    <span>{s.studentName || '작곡가'}</span>
                    <span>·</span>
                    <span>{INSTRUMENT_MAP[s.instrument].name}</span>
                    <span>·</span>
                    <span>
                      {s.meter} ({s.measureCount}마디)
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Main Showcase Stage */}
        <main className="lr-stage">
          <div className="lr-now-playing-card">
            <div className="lr-now-meta">
              <div>
                <span className="lr-now-chip">
                  {KEY_SIGNATURES[activeSong.keyId].name} · {activeSong.meter} · ♩={activeSong.bpm}
                </span>
                <h3>{activeSong.title || '제목 없는 노래'}</h3>
                <p className="lr-author">
                  작곡: {[activeSong.studentId, activeSong.studentName].filter(Boolean).join(' ') || '작곡가'}
                </p>
              </div>
              <div className="lr-play-controls">
                <button
                  type="button"
                  className={`btn-primary btn-lg ${isPlaying ? 'playing' : ''}`}
                  onClick={() => (isPlaying ? stopPlay() : startPlay(activeSong, previewInst, previewAcc, 0))}
                >
                  {isLoadingAudio ? (
                    <Loader2 size={18} className="spin-slow" />
                  ) : isPlaying ? (
                    <Square size={18} />
                  ) : (
                    <Play size={18} />
                  )}
                  <span>{isLoadingAudio ? '악기 준비 중...' : isPlaying ? '멈추기' : '감상하기'}</span>
                </button>
                {!isSingleSharedView && (
                  <button
                    type="button"
                    className={`btn-toggle ${autoNext ? 'active' : ''}`}
                    onClick={() => setAutoNext((v) => !v)}
                    aria-pressed={autoNext}
                  >
                    <SkipForward size={15} />
                    <span>다음 곡 이어서</span>
                  </button>
                )}
                {activeSong.id !== '__current__' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      stopPlay();
                      onLoadIntoEditor(activeSong);
                      onClose();
                    }}
                  >
                    <Edit3 size={15} />
                    <span>{isSingleSharedView ? '이 곡 리믹스하기' : '이 곡 편집하기'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Composer's Story */}
            <div className="lr-story-box">
              <strong>작곡가의 이야기</strong>
              <p>{activeSong.intent.trim() || '작곡 의도가 아직 작성되지 않았어요.'}</p>
            </div>

            {/* Instrument & Accompaniment live remix bar */}
            <div className="lr-remix-row">
              <div className="lr-remix-group">
                <label>다른 악기로 들어 보기</label>
                <div className="lr-pill-scroll">
                  {INSTRUMENTS.map((inst) => (
                    <button
                      key={inst.id}
                      type="button"
                      className={`mini-pill ${previewInst === inst.id ? 'active' : ''}`}
                      onClick={() => handleSwitchInstrument(inst.id)}
                    >
                      {inst.emoji} {inst.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="lr-remix-group">
                <label>자동 반주 바꿔 듣기</label>
                <div className="lr-pill-scroll">
                  {ACCOMPANIMENTS.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      className={`mini-pill ${previewAcc === acc.id ? 'active' : ''}`}
                      onClick={() => handleSwitchAccompaniment(acc.id)}
                    >
                      {acc.emoji} {acc.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="lr-score-paper">
            <StaffScore
              song={activeSong}
              selection={null}
              playingPosition={playingPos}
              showChords={previewAcc !== 'none'}
              interactive={false}
              zoom={1}
            />
          </div>
        </main>
      </div>
    </div>
  );
};
