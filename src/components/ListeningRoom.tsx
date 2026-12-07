import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Disc3, Edit3, Music, Play, SkipForward, Square, Upload } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { ACCOMPANIMENTS, INSTRUMENTS, INSTRUMENT_MAP, KEY_SIGNATURES } from '../data/musicConstants';
import { AccompanimentId, InstrumentId, SongProject } from '../types/music';
import { importSongFromFile } from '../utils/exporters';
import { StaffScore } from './StaffScore';

interface ListeningRoomProps {
  currentSong: SongProject;
  library: SongProject[];
  onClose: () => void;
  onAddToLibrary: (song: SongProject) => void;
  onLoadIntoEditor: (song: SongProject) => void;
  onNotify: (msg: string) => void;
}

export const ListeningRoom: React.FC<ListeningRoomProps> = ({
  currentSong,
  library,
  onClose,
  onAddToLibrary,
  onLoadIntoEditor,
  onNotify,
}) => {
  const allSongs: SongProject[] = [
    { ...currentSong, id: '__current__', title: currentSong.title || '내 작업 중인 곡' },
    ...library.filter((s) => s.id !== currentSong.id),
  ];

  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [autoNext, setAutoNext] = useState(true);
  const [playingPos, setPlayingPos] = useState<{ measureIndex: number; noteIndex: number | null } | null>(null);
  const [previewInst, setPreviewInst] = useState<InstrumentId>(allSongs[0].instrument);
  const [previewAcc, setPreviewAcc] = useState<AccompanimentId>(allSongs[0].accompaniment);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeSong = allSongs[selectedIdx] || allSongs[0];

  useEffect(() => {
    setPreviewInst(activeSong.instrument);
    setPreviewAcc(activeSong.accompaniment);
  }, [activeSong.id]);

  useEffect(() => {
    return () => {
      soundEngine.stop();
    };
  }, []);

  const stopPlay = () => {
    soundEngine.stop();
    setIsPlaying(false);
    setPlayingPos(null);
  };

  const startPlay = (songToPlay: SongProject, instOverride?: InstrumentId, accOverride?: AccompanimentId) => {
    const merged: SongProject = {
      ...songToPlay,
      instrument: instOverride ?? previewInst,
      accompaniment: accOverride ?? previewAcc,
    };
    setIsPlaying(true);
    soundEngine.playSong(merged, {
      onProgress: (mIdx, nIdx) => setPlayingPos({ measureIndex: mIdx, noteIndex: nIdx }),
      onEnd: () => {
        setIsPlaying(false);
        setPlayingPos(null);
        if (autoNext && allSongs.length > 1) {
          const nextIdx = (selectedIdx + 1) % allSongs.length;
          setSelectedIdx(nextIdx);
          const nextSong = allSongs[nextIdx];
          window.setTimeout(() => {
            startPlay(nextSong, nextSong.instrument, nextSong.accompaniment);
          }, 450);
        }
      },
    });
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
            <h2>또롱이 감상실</h2>
            <p>내 곡과 친구들의 작품을 여러 악기와 반주로 감상해 보세요</p>
          </div>
        </div>
        <div className="lr-header-actions">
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
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              stopPlay();
              onClose();
            }}
          >
            <ArrowLeft size={16} />
            <span>만들기로 돌아가기</span>
          </button>
        </div>
      </div>

      <div className="listening-room-body">
        {/* Playlist Sidebar */}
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
                    {idx === 0 ? '⭐ ' : ''}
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
                  className="btn-primary btn-lg"
                  onClick={() => (isPlaying ? stopPlay() : startPlay(activeSong))}
                >
                  {isPlaying ? <Square size={18} /> : <Play size={18} />}
                  <span>{isPlaying ? '멈추기' : '감상하기'}</span>
                </button>
                <button
                  type="button"
                  className={`btn-toggle ${autoNext ? 'active' : ''}`}
                  onClick={() => setAutoNext((v) => !v)}
                  aria-pressed={autoNext}
                >
                  <SkipForward size={15} />
                  <span>다음 곡 이어서</span>
                </button>
                {selectedIdx !== 0 && (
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
                    <span>이 곡 편집하기</span>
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
                      onClick={() => {
                        setPreviewInst(inst.id);
                        soundEngine.playNote(67, inst.id, 0.35);
                        if (isPlaying) startPlay(activeSong, inst.id, previewAcc);
                      }}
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
                      onClick={() => {
                        setPreviewAcc(acc.id);
                        if (isPlaying) startPlay(activeSong, previewInst, acc.id);
                      }}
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
              interactive={false}
              zoom={1}
            />
          </div>
        </main>
      </div>
    </div>
  );
};
