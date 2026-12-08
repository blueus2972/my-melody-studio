import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Compass,
  Copy,
  Dices,
  Disc3,
  Download,
  FileAudio,
  FileImage,
  FileMusic,
  FolderOpen,
  Layers,
  Link2,
  Maximize,
  MessageSquareHeart,
  Minimize,
  Minus,
  Music2,
  PenLine,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  Volume2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { soundEngine } from './audio/soundEngine';
import { InstrumentStage } from './components/InstrumentStage';
import { ListeningRoom } from './components/ListeningRoom';
import { MascotCoach } from './components/MascotCoach';
import { NoteGlyph, TiriPatternGlyph } from './components/NoteIcons';
import { StaffScore } from './components/StaffScore';
import {
  AccompanimentModal,
  GuideModal,
  InstrumentPickerModal,
  IntentModal,
  KeyModal,
  LyricsModal,
  MeterTempoModal,
  NewSongModal,
  ShareLinkModal,
  SubmitModal,
} from './components/StudioModals';
import { TourOverlay } from './components/TourOverlay';
import { parseShareFromLocation, syncLiveSong } from './utils/shareLink';
import {
  ACCOMPANIMENTS,
  BASIC_RHYTHM_CARDS,
  INSTRUMENTS,
  INSTRUMENT_MAP,
  KEY_SIGNATURES,
  PLAYABLE_KEYS,
  REQUIRED_RHYTHM_BY_METER,
  REST_CHOICES,
  TIRI_BUNDLES,
  createBlankSong,
  createInitialWorkspaceSong,
  createStarterTemplates,
  makeNoteId,
} from './data/musicConstants';
import {
  InstrumentId,
  LabelMode,
  Measure,
  NoteItem,
  SelectionState,
  SongProject,
} from './types/music';
import { exportSongAsMidi, exportSongAsMp3, exportSongAsPng, importSongFromFile } from './utils/exporters';
import {
  cloneMeasureWithNewIds,
  createPlaceholderNotes,
  evaluateCompletion,
  generateMozartDiceNotes,
  getContextRhythmSuggestions,
  getMeasureCapacityTicks,
  getMeasureTicks,
  getSmartHarmonyPitch,
  getSolfegeInfo,
  matchesRequiredPattern,
  nudgePitch,
} from './utils/musicHelpers';

const DRAFT_STORAGE_KEY = 'pureunwoori_studio_v4_draft';
const LIBRARY_STORAGE_KEY = 'pureunwoori_studio_v3_library';

type ActiveModal =
  | null
  | 'instrument'
  | 'key'
  | 'meter'
  | 'accompaniment'
  | 'lyrics'
  | 'intent'
  | 'guide'
  | 'newSong'
  | 'share'
  | 'submit';

function loadInitialSong(): SongProject {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SongProject;
      if (parsed && Array.isArray(parsed.measures) && parsed.measures.length >= 8) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupted draft
  }
  return createBlankSong();
}

function loadInitialLibrary(): SongProject[] {
  try {
    const raw = localStorage.getItem(LIBRARY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SongProject[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return createStarterTemplates();
}

export function App() {
  const [song, setSong] = useState<SongProject>(loadInitialSong);
  const [undoStack, setUndoStack] = useState<SongProject[]>([]);
  const [redoStack, setRedoStack] = useState<SongProject[]>([]);
  const [library, setLibrary] = useState<SongProject[]>(loadInitialLibrary);

  const [selection, setSelection] = useState<SelectionState>({ measureIndex: 0, noteIndex: null });
  const [selectedRhythmTicks, setSelectedRhythmTicks] = useState<number>(4);
  const [insertToScore, setInsertToScore] = useState<boolean>(true);
  const [harmonyMode, setHarmonyMode] = useState<boolean>(false);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(false);
  const [volume, setVolume] = useState<number>(80);
  const [labelMode, setLabelMode] = useState<LabelMode>('solfege');
  const [scaleHelper, setScaleHelper] = useState<boolean>(true);
  const [showChords, setShowChords] = useState<boolean>(true);
  const [liveSyncStatus, setLiveSyncStatus] = useState<'idle' | 'syncing' | 'synced'>('idle');
  const [isFocusMode, setIsFocusMode] = useState<boolean>(false);
  const [scoreZoom, setScoreZoom] = useState<number>(1);
  const [suggestionOffset, setSuggestionOffset] = useState<number>(0);

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [showListeningRoom, setShowListeningRoom] = useState<boolean>(false);
  const [sharedSong, setSharedSong] = useState<SongProject | null>(null);
  const [sharedOnlyMode, setSharedOnlyMode] = useState<boolean>(false);
  const [showTour, setShowTour] = useState<boolean>(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState<boolean>(false);
  const [showTiriDrawer, setShowTiriDrawer] = useState<boolean>(false);
  const [showRestDrawer, setShowRestDrawer] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState<boolean>(false);
  const [playingPos, setPlayingPos] = useState<{ measureIndex: number; noteIndex: number | null } | null>(null);
  const [activePitches, setActivePitches] = useState<number[]>([]);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const playingRangeRef = useRef<{ start: number; end: number; currentMeasure: number }>({
    start: 0,
    end: 8,
    currentMeasure: 0,
  });

  const scoreRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Persist draft & library
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(song));
    } catch {
      // storage full
    }
  }, [song]);

  // Auto-sync edits to Live Cloud Share URL (?song=<id>) whenever student edits a live-shared song
  useEffect(() => {
    if (!song.liveShareId || !song.liveEditToken) return;
    setLiveSyncStatus('syncing');
    const timer = window.setTimeout(() => {
      void syncLiveSong(song).then((res) => {
        if (res.live) setLiveSyncStatus('synced');
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [song]);

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(library));
    } catch {
      // storage full
    }
  }, [library]);

  useEffect(() => {
    soundEngine.setVolume(volume / 100);
  }, [volume]);

  // Preload current real FluidR3_GM instrument sample in background when selected
  useEffect(() => {
    void soundEngine.preloadInstrument(song.instrument);
  }, [song.instrument]);

  // Open shared song from Padlet/URL link (?share=...) without overwriting local draft
  useEffect(() => {
    let active = true;
    void parseShareFromLocation().then((parsed) => {
      if (!active || !parsed) return;
      if (parsed.mode === 'edit') {
        setSong(parsed.song);
        setSelection({ measureIndex: 0, noteIndex: null });
        notify(`공유받은 ‘${parsed.song.title}’을 편집기로 열었어요!`);
      } else {
        setSharedSong(parsed.song);
        setSharedOnlyMode(true);
        setShowListeningRoom(true);
        notify(`🔗 공유받은 ‘${parsed.song.title}’을 열었어요! ‘감상하기’를 눌러 들어 보세요.`);
      }
      // Clean URL so refresh doesn't unexpectedly re-trigger
      const clean = new URL(window.location.href);
      clean.searchParams.delete('share');
      clean.searchParams.delete('song');
      clean.searchParams.delete('mode');
      window.history.replaceState({}, '', clean.toString());
    });
    return () => {
      active = false;
    };
  }, [notify]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = () => {
      setShowDownloadMenu(false);
    };
    if (showDownloadMenu) {
      window.addEventListener('click', onDocClick);
      return () => window.removeEventListener('click', onDocClick);
    }
  }, [showDownloadMenu]);

  const commitSong = useCallback((updater: (prev: SongProject) => SongProject) => {
    setSong((prev) => {
      const next = { ...updater(prev), updatedAt: new Date().toISOString() };
      setUndoStack((stack) => [...stack.slice(-39), prev]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setSong((cur) => {
        setRedoStack((r) => [...r.slice(-39), cur]);
        return previous;
      });
      notify('이전 상태로 되돌렸어요.');
      return stack.slice(0, -1);
    });
  }, [notify]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setSong((cur) => {
        setUndoStack((u) => [...u.slice(-39), cur]);
        return next;
      });
      notify('다시 실행했어요.');
      return stack.slice(0, -1);
    });
  }, [notify]);

  const report = useMemo(() => evaluateCompletion(song), [song]);
  const capTicks = useMemo(() => getMeasureCapacityTicks(song.meter), [song.meter]);
  const keyInfo = KEY_SIGNATURES[song.keyId];
  const instInfo = INSTRUMENT_MAP[song.instrument];
  const accInfo = ACCOMPANIMENTS.find((a) => a.id === song.accompaniment) || ACCOMPANIMENTS[0];

  const rhythmSuggestions = useMemo(
    () => getContextRhythmSuggestions(song.meter, selection.measureIndex, song.measureCount, suggestionOffset),
    [song.meter, selection.measureIndex, song.measureCount, suggestionOffset]
  );

  // Selected note helper
  const selectedMeasure = song.measures[selection.measureIndex];
  const selectedNote: NoteItem | null =
    selectedMeasure && selection.noteIndex !== null
      ? selectedMeasure.notes[selection.noteIndex] ?? null
      : null;

  const stopPlayback = useCallback(() => {
    soundEngine.stop();
    setIsPlaying(false);
    setIsLoadingAudio(false);
    setPlayingPos(null);
    setActivePitches([]);
  }, []);

  const playRange = useCallback(
    (startMeasure: number, endMeasure: number, forceRestart = false, songOverride?: SongProject) => {
      if (isPlaying && !forceRestart) {
        stopPlayback();
        return;
      }
      const targetSong = songOverride ?? song;
      playingRangeRef.current = { start: startMeasure, end: endMeasure, currentMeasure: startMeasure };
      setIsPlaying(true);
      void soundEngine.playSong(targetSong, {
        startMeasure,
        endMeasure,
        metronome: metronomeOn,
        onLoadingChange: (loading) => setIsLoadingAudio(loading),
        onProgress: (mIdx, nIdx, pitches) => {
          playingRangeRef.current.currentMeasure = mIdx;
          setPlayingPos({ measureIndex: mIdx, noteIndex: nIdx });
          setActivePitches(pitches);
        },
        onNaturalEnd: () => {
          setIsPlaying(false);
          setPlayingPos(null);
          setActivePitches([]);
        },
      });
    },
    [isPlaying, metronomeOn, song, stopPlayback]
  );

  /** Advance selection cleanly after editing/filling a note */
  const advanceAfterNote = useCallback(
    (measures: Measure[], mIdx: number, nIdx: number) => {
      const m = measures[mIdx];
      if (m) {
        // 1) Look for next placeholder after current note in the SAME measure
        for (let i = nIdx + 1; i < m.notes.length; i += 1) {
          if (m.notes[i].isPlaceholder) {
            setSelection({ measureIndex: mIdx, noteIndex: i });
            return;
          }
        }
        // 2) Look for any remaining earlier placeholder in the SAME measure
        for (let i = 0; i < nIdx; i += 1) {
          if (m.notes[i].isPlaceholder) {
            setSelection({ measureIndex: mIdx, noteIndex: i });
            return;
          }
        }
        // 3) If measure still has remaining space and no placeholders left, put cursor at end of SAME measure
        if (getMeasureTicks(m) < capTicks) {
          setSelection({ measureIndex: mIdx, noteIndex: null });
          return;
        }
      }
      // 4) Current measure is complete — move to next measure if available
      if (mIdx + 1 < song.measureCount) {
        const nextM = measures[mIdx + 1];
        const firstPh = nextM?.notes.findIndex((n) => n.isPlaceholder) ?? -1;
        setSelection({
          measureIndex: mIdx + 1,
          noteIndex: firstPh !== -1 ? firstPh : null,
        });
      } else {
        setSelection({ measureIndex: mIdx, noteIndex: nIdx });
      }
    },
    [capTicks, song.measureCount]
  );

  /** Handle pressing an instrument bar or piano key */
  const handlePressKey = useCallback(
    (midi: number) => {
      soundEngine.playNote(midi, song.instrument, 0.48);

      if (!insertToScore) return;

      const mIdx = Math.min(selection.measureIndex, song.measureCount - 1);
      const measure = song.measures[mIdx] || { notes: [] };

      // 1) Harmony stacking mode on an existing pitched note
      if (harmonyMode && selection.noteIndex !== null) {
        const target = measure.notes[selection.noteIndex];
        if (target && !target.isRest && !target.isPlaceholder) {
          const exists = target.pitches.includes(midi);
          let nextPitches: number[];
          if (exists) {
            if (target.pitches.length <= 1) {
              notify('기본 음표 1개는 남겨 두어야 해요.');
              return;
            }
            nextPitches = target.pitches.filter((p) => p !== midi);
          } else {
            if (target.pitches.length >= 3) {
              notify('화음은 한 음표에 최대 3음까지 쌓을 수 있어요.');
              return;
            }
            nextPitches = [...target.pitches, midi].sort((a, b) => a - b);
          }
          soundEngine.playChord(nextPitches, song.instrument, 0.65);
          commitSong((prev) => {
            const measures = prev.measures.map((m, i) =>
              i !== mIdx
                ? m
                : {
                    ...m,
                    notes: m.notes.map((n, j) =>
                      j === selection.noteIndex ? { ...n, pitches: nextPitches } : n
                    ),
                  }
            );
            return { ...prev, measures };
          });
          return;
        }
      }

      // 2) Replace selected '?' placeholder or selected note
      if (selection.noteIndex !== null && measure.notes[selection.noteIndex]) {
        const targetIdx = selection.noteIndex;
        const wasPlaceholder = Boolean(measure.notes[targetIdx].isPlaceholder);
        const nextMeasures: Measure[] = song.measures.map((m, i) =>
          i !== mIdx
            ? m
            : {
                ...m,
                notes: m.notes.map((n, j) =>
                  j === targetIdx
                    ? { ...n, pitches: [midi], isPlaceholder: false, isRest: false }
                    : n
                ),
              }
        );
        commitSong((prev) => ({ ...prev, measures: nextMeasures }));
        if (wasPlaceholder) {
          advanceAfterNote(nextMeasures, mIdx, targetIdx);
        }
        return;
      }

      // 3) Append new note at end of selected measure
      const currentTicks = getMeasureTicks(measure);
      const remaining = capTicks - currentTicks;
      if (remaining <= 0) {
        // Auto-advance to next measure if there's room
        if (mIdx + 1 < song.measureCount) {
          const nextMeasure = song.measures[mIdx + 1];
          const nextRem = capTicks - getMeasureTicks(nextMeasure);
          if (nextRem >= selectedRhythmTicks) {
            const newNote: NoteItem = {
              id: makeNoteId(),
              pitches: [midi],
              ticks: selectedRhythmTicks,
            };
            commitSong((prev) => {
              const measures = prev.measures.map((m, i) =>
                i === mIdx + 1 ? { ...m, notes: [...m.notes, newNote] } : m
              );
              return { ...prev, measures };
            });
            setSelection({ measureIndex: mIdx + 1, noteIndex: null });
            return;
          }
        }
        notify(`${mIdx + 1}번째 마디의 박자가 가득 찼어요! 다음 마디를 선택하거나 음표를 고쳐 보세요.`);
        return;
      }

      const ticksToUse = selectedRhythmTicks <= remaining ? selectedRhythmTicks : remaining;
      if (selectedRhythmTicks > remaining) {
        notify(`남은 박자에 맞춰 자동으로 길이를 조절해 넣었어요.`);
      }
      const newNote: NoteItem = {
        id: makeNoteId(),
        pitches: [midi],
        ticks: ticksToUse,
      };
      const nextMeasures: Measure[] = song.measures.map((m, i) =>
        i === mIdx ? { ...m, notes: [...m.notes, newNote] } : m
      );
      commitSong((prev) => ({ ...prev, measures: nextMeasures }));
      if (currentTicks + ticksToUse >= capTicks && mIdx + 1 < song.measureCount) {
        const nextM = nextMeasures[mIdx + 1];
        const firstPh = nextM?.notes.findIndex((n) => n.isPlaceholder) ?? -1;
        setSelection({ measureIndex: mIdx + 1, noteIndex: firstPh !== -1 ? firstPh : null });
      }
    },
    [
      advanceAfterNote,
      capTicks,
      commitSong,
      harmonyMode,
      insertToScore,
      notify,
      selectedRhythmTicks,
      selection,
      song.instrument,
      song.measureCount,
      song.measures,
    ]
  );

  /** Insert rest into selected measure */
  const handleInsertRest = (ticks: number) => {
    const mIdx = selection.measureIndex;
    const measure = song.measures[mIdx] || { notes: [] };
    const actualTicks = ticks === 16 ? capTicks : ticks;

    // If replacing a placeholder or selected note
    if (selection.noteIndex !== null && measure.notes[selection.noteIndex]) {
      const targetIdx = selection.noteIndex;
      const wasPlaceholder = Boolean(measure.notes[targetIdx].isPlaceholder);
      const nextMeasures: Measure[] = song.measures.map((m, i) =>
        i !== mIdx
          ? m
          : {
              ...m,
              notes: m.notes.map((n, j) =>
                j === targetIdx ? { ...n, pitches: [], isRest: true, isPlaceholder: false } : n
              ),
            }
      );
      commitSong((prev) => ({ ...prev, measures: nextMeasures }));
      if (wasPlaceholder) {
        advanceAfterNote(nextMeasures, mIdx, targetIdx);
      }
      setShowRestDrawer(false);
      return;
    }

    const rem = capTicks - getMeasureTicks(measure);
    if (rem <= 0) {
      notify('이 마디는 박자가 가득 찼어요! 음표를 클릭해 바꾸거나 다음 마디를 선택하세요.');
      return;
    }
    const useTicks = Math.min(actualTicks, rem);
    const restNote: NoteItem = { id: makeNoteId(), pitches: [], ticks: useTicks, isRest: true };
    commitSong((prev) => {
      const measures = prev.measures.map((m, i) =>
        i === mIdx ? { ...m, notes: [...m.notes, restNote] } : m
      );
      return { ...prev, measures };
    });
    setShowRestDrawer(false);
  };

  /** Insert 16th-note Tiri bundle (1 beat = 4 ticks) */
  const handleInsertTiriBundle = (ticksList: number[]) => {
    const mIdx = selection.measureIndex;
    const measure = song.measures[mIdx] || { notes: [] };
    const rem = capTicks - getMeasureTicks(measure);
    if (rem < 4) {
      notify('티리 묶음(1박)을 넣으려면 마디에 최소 1박이 남아 있어야 해요.');
      return;
    }
    const startIdx = measure.notes.length;
    const bundle = createPlaceholderNotes(ticksList);
    commitSong((prev) => {
      const measures = prev.measures.map((m, i) =>
        i === mIdx ? { ...m, notes: [...m.notes, ...bundle] } : m
      );
      return { ...prev, measures };
    });
    setSelection({ measureIndex: mIdx, noteIndex: startIdx });
    setShowTiriDrawer(false);
    notify('티리 리듬 묶음이 들어갔어요! 악기를 눌러 음정을 채워 보세요.');
  };

  /** Apply a full-measure rhythm recommendation */
  const handleApplySuggestion = (ticksList: number[]) => {
    const mIdx = selection.measureIndex;
    const existing = song.measures[mIdx];
    const oldPitches = existing?.notes.filter((n) => !n.isRest && !n.isPlaceholder).map((n) => n.pitches) ?? [];

    const newNotes: NoteItem[] = ticksList.map((ticks, idx) => {
      if (oldPitches[idx] && oldPitches[idx].length > 0) {
        return { id: makeNoteId(), pitches: [...oldPitches[idx]], ticks };
      }
      return { id: makeNoteId(), pitches: [], ticks, isPlaceholder: true };
    });

    const isReqMatch = matchesRequiredPattern({ notes: newNotes }, song.meter);
    commitSong((prev) => {
      const measures = prev.measures.map((m, i) =>
        i === mIdx
          ? { ...m, notes: newNotes, isRequiredRhythm: m.isRequiredRhythm && isReqMatch }
          : m
      );
      return { ...prev, measures };
    });
    const firstPh = newNotes.findIndex((n) => n.isPlaceholder);
    setSelection({ measureIndex: mIdx, noteIndex: firstPh !== -1 ? firstPh : 0 });
  };

  /** Insert textbook Required Rhythm across a 4-measure block */
  const handleInsertRequiredRhythm = () => {
    const blockStart = Math.floor(selection.measureIndex / 4) * 4;
    const patterns = REQUIRED_RHYTHM_BY_METER[song.meter].patterns;
    commitSong((prev) => {
      const measures = prev.measures.map((m, idx) => {
        if (idx >= blockStart && idx < blockStart + 4) {
          const pat = patterns[idx - blockStart];
          return {
            isRequiredRhythm: true,
            requiredLabel: `필수 리듬 ${idx - blockStart + 1}`,
            notes: createPlaceholderNotes(pat),
          };
        }
        return m;
      });
      return { ...prev, measures };
    });
    setSelection({ measureIndex: blockStart, noteIndex: 0 });
    notify(`${blockStart + 1}~${blockStart + 4}마디에 ⭐ 꼭 넣을 리듬을 넣었어요! 건반으로 음정을 채워 보세요.`);
  };

  /** Add or remove a 4-measure staff line (supports 1..8 lines = 4..32 measures) */
  const handleChangeLineCount = (deltaLines: 1 | -1) => {
    const nextCount = Math.max(4, Math.min(32, song.measureCount + deltaLines * 4));
    if (nextCount === song.measureCount) {
      notify(deltaLines > 0 ? '최대 8줄(32마디)까지 늘릴 수 있어요.' : '최소 1줄(4마디)은 남겨 두어야 해요.');
      return;
    }
    commitSong((prev) => {
      const nextMeasures = [...prev.measures];
      while (nextMeasures.length < nextCount) nextMeasures.push({ notes: [] });
      const nextLyrics = [...prev.lyricsLines];
      while (nextLyrics.length < nextCount / 4) nextLyrics.push('');
      return {
        ...prev,
        measureCount: nextCount,
        measures: nextMeasures.slice(0, nextCount),
        lyricsLines: nextLyrics.slice(0, nextCount / 4),
      };
    });
    setSelection((sel) => ({
      measureIndex: Math.min(sel.measureIndex, nextCount - 1),
      noteIndex: sel.measureIndex >= nextCount ? null : sel.noteIndex,
    }));
    notify(
      deltaLines > 0
        ? `악보를 ${nextCount / 4}줄(${nextCount}마디)로 늘렸어요!`
        : `악보를 ${nextCount / 4}줄(${nextCount}마디)로 줄였어요.`
    );
  };

  /** Mozart Dice Melody Inspiration for the selected measure */
  const handleMozartDiceMeasure = () => {
    const mIdx = selection.measureIndex;
    const diceNotes = generateMozartDiceNotes(song.meter, song.keyId, mIdx, song.measureCount);
    commitSong((prev) => ({
      ...prev,
      measures: prev.measures.map((m, i) =>
        i === mIdx ? { ...m, notes: diceNotes, isRequiredRhythm: m.isRequiredRhythm && matchesRequiredPattern({ notes: diceNotes }, prev.meter) } : m
      ),
    }));
    // Preview the first note of the rolled motif
    if (diceNotes[0]?.pitches[0]) {
      soundEngine.playNote(diceNotes[0].pitches[0], song.instrument, 0.4);
    }
    setSelection({ measureIndex: mIdx, noteIndex: 0 });
    notify(`🎲 ${mIdx + 1}번째 마디에 어울리는 모차르트 가락 아이디어를 넣었어요!`);
  };

  /** Copy previous measure cleanly (fixes Bug 2 by explaining required-rhythm status) */
  const handleCopyPrevMeasure = () => {
    const mIdx = selection.measureIndex;
    if (mIdx === 0) {
      notify('1번째 마디에는 따라 할 앞 마디가 없어요.');
      return;
    }
    const src = song.measures[mIdx - 1];
    if (!src || src.notes.length === 0) {
      notify(`${mIdx}번째 마디가 비어 있어요.`);
      return;
    }
    const targetWasReq = Boolean(song.measures[mIdx]?.isRequiredRhythm);
    const srcMatchesReq = matchesRequiredPattern(src, song.meter);
    commitSong((prev) => {
      const measures = prev.measures.map((m, i) =>
        i === mIdx ? cloneMeasureWithNewIds(src, srcMatchesReq) : m
      );
      return { ...prev, measures };
    });
    if (targetWasReq && !srcMatchesReq && song.requireRhythmRule) {
      notify(`${mIdx}번째 마디를 복사했어요. (참고: 꼭 넣을 리듬 마디가 일반 리듬으로 바뀌었어요)`);
    } else {
      notify(`${mIdx}번째 마디를 ${mIdx + 1}번째 마디로 그대로 복사했어요!`);
    }
  };

  /** Copy previous 4-measure line */
  const handleCopyPrevLine = () => {
    const curLine = Math.floor(selection.measureIndex / 4);
    if (curLine === 0) {
      notify('1번째 줄에는 따라 할 앞 줄이 없어요. 2번째 줄(5~8마디)에서 사용해 보세요!');
      return;
    }
    const srcStart = (curLine - 1) * 4;
    const dstStart = curLine * 4;
    commitSong((prev) => {
      const measures = [...prev.measures];
      for (let i = 0; i < 4; i += 1) {
        if (measures[srcStart + i]) {
          const src = measures[srcStart + i];
          measures[dstStart + i] = cloneMeasureWithNewIds(src, matchesRequiredPattern(src, prev.meter));
        }
      }
      return { ...prev, measures };
    });
    notify(`${curLine}번째 줄을 ${curLine + 1}번째 줄로 그대로 복사했어요!`);
  };

  /** Selected note pitch nudge / auto-harmony / delete */
  const handleNudgeSelected = (dir: 1 | -1) => {
    if (!selectedNote || selectedNote.isRest || selectedNote.isPlaceholder || selection.noteIndex === null) return;
    const nextPitches = selectedNote.pitches.map((p) => nudgePitch(p, dir, song.keyId, scaleHelper));
    soundEngine.playChord(nextPitches, song.instrument, 0.45);
    commitSong((prev) => ({
      ...prev,
      measures: prev.measures.map((m, i) =>
        i !== selection.measureIndex
          ? m
          : {
              ...m,
              notes: m.notes.map((n, j) => (j === selection.noteIndex ? { ...n, pitches: nextPitches } : n)),
            }
      ),
    }));
  };

  const handleAutoHarmonySelected = () => {
    if (!selectedNote || selectedNote.isRest || selectedNote.isPlaceholder || selection.noteIndex === null) return;
    const base = selectedNote.pitches[0];
    const harm = getSmartHarmonyPitch(base, song.keyId);
    const alreadyHas = selectedNote.pitches.includes(harm);
    const nextPitches = alreadyHas
      ? selectedNote.pitches.length > 1
        ? [base]
        : selectedNote.pitches
      : [...selectedNote.pitches.slice(0, 2), harm].sort((a, b) => a - b);
    soundEngine.playChord(nextPitches, song.instrument, 0.6);
    commitSong((prev) => ({
      ...prev,
      measures: prev.measures.map((m, i) =>
        i !== selection.measureIndex
          ? m
          : {
              ...m,
              notes: m.notes.map((n, j) => (j === selection.noteIndex ? { ...n, pitches: nextPitches } : n)),
            }
      ),
    }));
    notify(alreadyHas ? '화음을 해제했어요.' : '어울리는 3도 화음을 자동으로 쌓았어요!');
  };

  const handleDeleteSelected = useCallback(() => {
    const mIdx = selection.measureIndex;
    const m = song.measures[mIdx];
    if (!m || m.notes.length === 0) return;
    const removeIdx = selection.noteIndex !== null ? selection.noteIndex : m.notes.length - 1;
    commitSong((prev) => ({
      ...prev,
      measures: prev.measures.map((meas, i) =>
        i !== mIdx ? meas : { ...meas, notes: meas.notes.filter((_, j) => j !== removeIdx) }
      ),
    }));
    setSelection({ measureIndex: mIdx, noteIndex: null });
    setHarmonyMode(false);
  }, [commitSong, selection, song.measures]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || activeModal || showListeningRoom) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        playRange(0, song.measureCount);
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleNudgeSelected(1);
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleNudgeSelected(-1);
        return;
      }

      const upper = e.key.toUpperCase();
      const matched = PLAYABLE_KEYS.find((k) => k.keyboardKey === upper || k.keyboardKey === e.key);
      if (matched) {
        e.preventDefault();
        handlePressKey(matched.midi);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeModal,
    handleDeleteSelected,
    handlePressKey,
    handleRedo,
    handleUndo,
    playRange,
    showListeningRoom,
    song.measureCount,
  ]);

  // Exporters & Importers
  const handleExportMp3 = async (isPractice: boolean) => {
    setIsExporting(true);
    try {
      const filename = await exportSongAsMp3(song, isPractice);
      notify(`MP3 파일(${filename})을 저장했어요!`);
    } catch (err) {
      notify('MP3 생성 중 오류가 발생했어요.');
      console.error(err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportPng = async (isPractice: boolean) => {
    setIsExporting(true);
    try {
      const svgs = Array.from(scoreRef.current?.querySelectorAll('svg.score-line-svg') ?? []) as SVGSVGElement[];
      if (svgs.length === 0) throw new Error('악보를 찾을 수 없어요.');
      const filename = await exportSongAsPng(song, svgs, isPractice);
      notify(`고화질 악보 그림(${filename})을 저장했어요!`);
    } catch (err) {
      notify('악보 PNG 저장 중 오류가 발생했어요.');
      console.error(err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportMidi = (isPractice: boolean) => {
    const filename = exportSongAsMidi(song, isPractice);
    notify(`MIDI 파일(${filename})을 저장했어요!`);
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const loaded = await importSongFromFile(file);
      commitSong(() => loaded);
      setSelection({ measureIndex: 0, noteIndex: null });
      notify(`‘${loaded.title || '불러온 곡'}’을 성공적으로 열었어요!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : '파일을 불러오지 못했어요.');
    }
  };

  const handleSaveToLibrary = () => {
    setLibrary((prev) => {
      const copy: SongProject = { ...song, id: song.id || `song_${Date.now()}`, updatedAt: new Date().toISOString() };
      const exists = prev.some((s) => s.id === copy.id);
      return exists ? prev.map((s) => (s.id === copy.id ? copy : s)) : [copy, ...prev];
    });
    notify('내 작품을 감상실 보관함에 저장했어요!');
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  // Current selected note human description
  const selectedLabel = useMemo(() => {
    if (!selectedNote) return `${selection.measureIndex + 1}마디 끝`;
    if (selectedNote.isPlaceholder) return `${selection.measureIndex + 1}마디 물음표(?)`;
    if (selectedNote.isRest) return `${selection.measureIndex + 1}마디 쉼표`;
    const names = selectedNote.pitches.map((p) => getSolfegeInfo(p, song.keyId).label).join('+');
    return `${selection.measureIndex + 1}마디 · ${names}`;
  }, [selectedNote, selection.measureIndex, song.keyId]);

  const lyricsFilledCount = song.lyricsLines.slice(0, song.measureCount / 4).filter((l) => l.trim().length > 0).length;
  const quickInstruments: InstrumentId[] = ['xylophone', 'metallophone', 'piano'];
  const activeLineIndex = Math.floor(selection.measureIndex / 4);

  return (
    <div className={`studio-shell ${isFocusMode ? 'focus-mode' : ''} ${isFullscreen ? 'is-fullscreen' : ''}`}>
      {/* Hidden file input for MP3/JSON import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.json"
        hidden
        onChange={(e) => {
          void handleImportFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* TOP NAVIGATION BAR */}
      {!isFocusMode && (
        <header className="studio-topbar">
          <div className="topbar-left">
            <div className="brand-lockup">
              <div className="brand-icon-badge" aria-hidden="true">
                <Music2 size={20} />
              </div>
              <div className="brand-text">
                <h1>푸른우리 작곡교실</h1>
                <span>Melody Studio</span>
              </div>
            </div>

            {/* Clean Instrument Selector: Pill opens all 14 categorized + quick favorites on wide screens */}
            <div className="topbar-inst-zone" data-tour="instrument-picker">
              <button
                type="button"
                className="inst-all-btn"
                onClick={() => setActiveModal('instrument')}
                title="14가지 전체 악기 보기"
              >
                <span>{instInfo.emoji}</span>
                <strong>{instInfo.name}</strong>
                <span className="inst-count-chip">14종</span>
                <ChevronDown size={15} />
              </button>

              <div className="quick-inst-strip" aria-label="자주 쓰는 악기 바로 선택">
                {quickInstruments.map((id) => {
                  const item = INSTRUMENT_MAP[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`quick-inst-chip ${song.instrument === id ? 'active' : ''}`}
                      onClick={() => {
                        const updated = { ...song, instrument: id };
                        commitSong((prev) => ({ ...prev, instrument: id }));
                        if (isPlaying) {
                          playRange(playingRangeRef.current.currentMeasure, playingRangeRef.current.end, true, updated);
                        } else {
                          void soundEngine.preloadInstrument(id).then(() => soundEngine.playNote(67, id, 0.42));
                        }
                      }}
                    >
                      <span>{item.emoji}</span>
                      <span>{item.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="topbar-right">
            <div className="volume-pill" title={`소리 크기 ${volume}%`}>
              <Volume2 size={16} />
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                aria-label="소리 크기"
                onChange={(e) => setVolume(Number(e.target.value))}
              />
            </div>

            <button type="button" className="nav-btn accent-amber" onClick={() => setActiveModal('newSong')}>
              <RotateCcw size={15} />
              <span>새로 · 예제곡</span>
            </button>

            {song.liveShareId && (
              <span className="live-sync-pill" title="수정하면 패들렛에 올린 공유 링크에 자동 반영됩니다">
                <Cloud size={14} />
                <span>{liveSyncStatus === 'syncing' ? '동기화 중...' : '공유 자동반영'}</span>
              </span>
            )}

            <button type="button" className="nav-btn" onClick={() => setShowTour(true)}>
              <Compass size={15} />
              <span>사용방법</span>
            </button>

            <button type="button" className="nav-btn" onClick={() => setActiveModal('guide')}>
              <BookOpen size={15} />
              <span>작곡 도우미</span>
            </button>

            <button
              type="button"
              className="nav-btn accent-indigo"
              onClick={() => {
                stopPlayback();
                setSharedOnlyMode(false);
                setShowListeningRoom(true);
              }}
            >
              <Disc3 size={15} />
              <span>감상실</span>
            </button>

            {/* Download Dropdown */}
            <div className="dropdown-anchor" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="nav-btn accent-emerald"
                onClick={() => setShowDownloadMenu((v) => !v)}
                aria-expanded={showDownloadMenu}
              >
                <Download size={15} />
                <span>공유 · 받기</span>
                <ChevronDown size={14} />
              </button>

              {showDownloadMenu && (
                <div className="dropdown-panel" role="menu">
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      setActiveModal('share');
                    }}
                  >
                    <Link2 size={17} color="#D97706" />
                    <div>
                      <strong>링크로 공유 (패들렛용)</strong>
                      <span>클릭 한 번으로 친구들과 감상 공유</span>
                    </div>
                  </button>
                  <div className="dropdown-divider" />
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      void handleExportMp3(!report.isReadyToSubmit);
                    }}
                  >
                    <FileAudio size={17} color="#4F46E5" />
                    <div>
                      <strong>소리 파일 (MP3)</strong>
                      <span>듣기·제출·다시 열기 지원</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      void handleExportPng(!report.isReadyToSubmit);
                    }}
                  >
                    <FileImage size={17} color="#10B981" />
                    <div>
                      <strong>악보 그림 (PNG)</strong>
                      <span>인쇄용 고화질 악보 카드</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      handleExportMidi(!report.isReadyToSubmit);
                    }}
                  >
                    <FileMusic size={17} color="#F59E0B" />
                    <div>
                      <strong>MIDI 파일 (.mid)</strong>
                      <span>음악 프로그램에서 이어 편집</span>
                    </div>
                  </button>
                  <div className="dropdown-divider" />
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      handleSaveToLibrary();
                    }}
                  >
                    <Save size={17} color="#0EA5E9" />
                    <div>
                      <strong>감상실 보관함에 저장</strong>
                      <span>이 브라우저에 안전하게 보관</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="dropdown-item"
                    onClick={() => {
                      setShowDownloadMenu(false);
                      fileInputRef.current?.click();
                    }}
                  >
                    <FolderOpen size={17} color="#6366F1" />
                    <div>
                      <strong>MP3 불러와 이어 하기</strong>
                      <span>저장해 둔 내 곡 다시 열기</span>
                    </div>
                  </button>
                  {!report.isReadyToSubmit && (
                    <div className="dropdown-note">아직 완성 전이라 파일 이름에 ‘연습’이 붙어요.</div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className="icon-btn"
              onClick={toggleFullscreen}
              title={isFullscreen ? '전체 화면 종료' : '전체 화면'}
              aria-label="전체 화면"
            >
              {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
            </button>
          </div>
        </header>
      )}

      {/* SONG METADATA RIBBON */}
      {!isFocusMode && (
        <section className="song-info-ribbon" data-tour="song-info" aria-label="곡 정보">
          <div className="meta-inputs-group">
            <input
              type="text"
              className="title-input"
              value={song.title}
              placeholder="곡 제목을 지어 주세요"
              aria-label="곡 제목"
              onChange={(e) => setSong((prev) => ({ ...prev, title: e.target.value }))}
            />
            <input
              type="text"
              className="short-input"
              value={song.studentId}
              placeholder="학번"
              aria-label="학번"
              onChange={(e) => setSong((prev) => ({ ...prev, studentId: e.target.value }))}
            />
            <input
              type="text"
              className="short-input"
              value={song.studentName}
              placeholder="이름"
              aria-label="이름"
              onChange={(e) => setSong((prev) => ({ ...prev, studentName: e.target.value }))}
            />
          </div>

          <div className="meta-pills-group">
            <button type="button" className="meta-pill" onClick={() => setActiveModal('key')}>
              <span className="pill-label">조성</span>
              <strong>{keyInfo.name}</strong>
              <ChevronDown size={13} />
            </button>

            <button type="button" className="meta-pill" onClick={() => setActiveModal('meter')}>
              <SlidersHorizontal size={13} />
              <strong>
                {song.meter} · {song.measureCount}마디 · ♩={song.bpm}
              </strong>
              <ChevronDown size={13} />
            </button>

            <button
              type="button"
              className={`meta-pill ${song.accompaniment !== 'none' ? 'highlighted' : ''}`}
              onClick={() => setActiveModal('accompaniment')}
            >
              <span>{accInfo.emoji}</span>
              <strong>반주: {accInfo.name}</strong>
              <ChevronDown size={13} />
            </button>

            <button type="button" className="meta-pill" onClick={() => setActiveModal('lyrics')}>
              <PenLine size={13} />
              <strong>
                가사 {lyricsFilledCount}/{song.measureCount / 4}줄
              </strong>
            </button>

            <button
              type="button"
              className={`meta-pill ${song.intent.trim().length >= 10 ? 'done' : ''}`}
              onClick={() => setActiveModal('intent')}
            >
              <MessageSquareHeart size={13} />
              <strong>작곡 의도 {song.intent.trim().length}/500</strong>
            </button>
          </div>
        </section>
      )}

      {/* MAIN SCORE PAPER CARD */}
      <main className="studio-main">
        <section className="score-stage-card" data-tour="score-stage" aria-label="내 악보">
          <div ref={scoreRef} className="score-viewport-wrap">
            <StaffScore
              song={song}
              selection={selection}
              playingPosition={playingPos}
              zoom={scoreZoom}
              showChords={showChords}
              onSelectMeasure={(mIdx) => {
                setHarmonyMode(false);
                const m = song.measures[mIdx];
                const phIdx = m?.notes.findIndex((n) => n.isPlaceholder) ?? -1;
                setSelection({ measureIndex: mIdx, noteIndex: phIdx !== -1 ? phIdx : null });
              }}
              onSelectNote={(mIdx, nIdx) => {
                setSelection({ measureIndex: mIdx, noteIndex: nIdx });
                const n = song.measures[mIdx]?.notes[nIdx];
                if (n && !n.isRest && !n.isPlaceholder && n.pitches.length > 0) {
                  soundEngine.playChord(n.pitches, song.instrument, 0.45);
                }
              }}
            />
          </div>

          {/* PLAYBACK, SELECTED-NOTE TOOLBAR & PROGRESS BAR */}
          <div className="score-toolbar" data-tour="playback-bar">
            <div className="toolbar-group transport-group">
              <button
                type="button"
                className={`btn-primary ${isPlaying ? 'playing' : ''}`}
                onClick={() => playRange(0, song.measureCount)}
              >
                {isPlaying ? <Square size={15} /> : <Play size={15} />}
                <span>{isLoadingAudio ? '악기 준비 중...' : isPlaying ? '멈추기' : '처음부터 듣기'}</span>
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => playRange(activeLineIndex * 4, activeLineIndex * 4 + 4)}
              >
                <Play size={14} />
                <span>{activeLineIndex + 1}줄만</span>
              </button>

              <button
                type="button"
                className={`btn-toggle ${metronomeOn ? 'active' : ''}`}
                onClick={() => setMetronomeOn((v) => !v)}
                aria-pressed={metronomeOn}
              >
                <span>박자</span>
              </button>

              <button
                type="button"
                className={`btn-toggle ${showChords ? 'active' : ''}`}
                onClick={() => setShowChords((v) => !v)}
                aria-pressed={showChords}
                title="멜로디 분석 자동 화음 코드(C, F, G7 등) 표시"
              >
                <span>코드</span>
              </button>
            </div>

            <div className="toolbar-group note-edit-group" role="group" aria-label="고른 음표 고치기">
              <span className="selected-note-chip">{selectedLabel}</span>
              <button
                type="button"
                className="tool-chip-btn"
                disabled={!selectedNote || selectedNote.isRest || selectedNote.isPlaceholder}
                onClick={() => handleNudgeSelected(1)}
                title="선택한 음을 한 칸 높게 (위 화살표)"
              >
                <ArrowUp size={14} /> 높게
              </button>
              <button
                type="button"
                className="tool-chip-btn"
                disabled={!selectedNote || selectedNote.isRest || selectedNote.isPlaceholder}
                onClick={() => handleNudgeSelected(-1)}
                title="선택한 음을 한 칸 낮게 (아래 화살표)"
              >
                <ArrowDown size={14} /> 낮게
              </button>
              <button
                type="button"
                className={`tool-chip-btn ${harmonyMode ? 'active' : ''}`}
                disabled={!selectedNote || selectedNote.isRest || selectedNote.isPlaceholder}
                onClick={() => setHarmonyMode((v) => !v)}
                title="건반을 눌러 직접 화음 음을 쌓거나 뺍니다"
              >
                <Layers size={14} /> {harmonyMode ? '화음 끝' : '화음'}
              </button>
              <button
                type="button"
                className="tool-chip-btn accent-spark"
                disabled={!selectedNote || selectedNote.isRest || selectedNote.isPlaceholder}
                onClick={handleAutoHarmonySelected}
                title="현재 조성에 어울리는 3도 화음을 자동으로 쌓아 줍니다"
              >
                <Wand2 size={14} /> 자동 화음
              </button>
              <button
                type="button"
                className="tool-chip-btn danger"
                disabled={!selectedMeasure || selectedMeasure.notes.length === 0}
                onClick={handleDeleteSelected}
                title="선택한 음표 또는 마지막 음표 지우기 (Delete)"
              >
                <Trash2 size={14} /> 지우기
              </button>
            </div>

            <div className="toolbar-group progress-submit-group">
              <div className="line-count-controls" title="악보 줄 수 늘리기/줄이기 (1~8줄)">
                <button
                  type="button"
                  className="zoom-btn"
                  disabled={song.measureCount <= 4}
                  onClick={() => handleChangeLineCount(-1)}
                  aria-label="악보 1줄 줄이기"
                  title="악보 1줄(4마디) 줄이기"
                >
                  <Minus size={13} />
                </button>
                <span className="line-count-label">{song.measureCount / 4}줄</span>
                <button
                  type="button"
                  className="zoom-btn"
                  disabled={song.measureCount >= 32}
                  onClick={() => handleChangeLineCount(1)}
                  aria-label="악보 1줄 추가"
                  title="악보 1줄(4마디) 추가"
                >
                  <Plus size={13} />
                </button>
              </div>

              <div className="score-zoom-controls">
                <button
                  type="button"
                  className="zoom-btn"
                  onClick={() => setScoreZoom((z) => Math.max(0.85, Number((z - 0.1).toFixed(2))))}
                  aria-label="악보 축소"
                  title="악보 축소"
                >
                  <ZoomOut size={13} />
                </button>
                <span className="zoom-label">{Math.round(scoreZoom * 100)}%</span>
                <button
                  type="button"
                  className="zoom-btn"
                  onClick={() => setScoreZoom((z) => Math.min(1.35, Number((z + 0.1).toFixed(2))))}
                  aria-label="악보 확대"
                  title="악보 확대"
                >
                  <ZoomIn size={13} />
                </button>
              </div>
              <div className="progress-box">
                <div className="progress-text">
                  <strong>
                    {report.isReadyToSubmit ? (
                      <>
                        <CheckCircle2 size={14} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                        완성! 낼 수 있어요
                      </>
                    ) : (
                      `완성까지 ${report.percent}%`
                    )}
                  </strong>
                  <span>
                    마디 {report.completedMeasures}/{report.totalMeasures}
                  </span>
                </div>
                <div className="progress-track">
                  <div
                    className={`progress-fill ${report.isReadyToSubmit ? 'complete' : ''}`}
                    style={{ width: `${report.percent}%` }}
                  />
                </div>
              </div>

              <button
                type="button"
                className={`submit-cta-btn ${report.isReadyToSubmit ? 'ready' : ''}`}
                data-tour="submit-btn"
                onClick={() => setActiveModal('submit')}
              >
                <Send size={15} />
                <span>완성하고 내기</span>
              </button>
            </div>
          </div>
        </section>

        {/* LOWER STUDIO DESK: LEFT RHYTHM STUDIO + RIGHT INSTRUMENT & MASCOT */}
        <div className={`studio-desk ${isFocusMode ? 'desk-focus' : ''}`}>
          {!isFocusMode && (
            <section className="rhythm-studio-card" data-tour="rhythm-panel" aria-label="리듬 및 편집 도구">
              {/* Required Rhythm Banner */}
              <button type="button" className="required-rhythm-banner" onClick={handleInsertRequiredRhythm}>
                <div className="req-banner-left">
                  <Sparkles size={16} />
                  <div>
                    <strong>⭐ 꼭 넣을 리듬 넣기</strong>
                    <span>
                      {Math.floor(selection.measureIndex / 4) * 4 + 1}~{Math.floor(selection.measureIndex / 4) * 4 + 4}마디에 교과서 필수 리듬 채우기
                    </span>
                  </div>
                </div>
                <Plus size={16} />
              </button>

              {/* Context-aware Rhythm Recommendations + Mozart Dice Melody Inspiration */}
              <div className="rhythm-section">
                <div className="rhythm-section-head">
                  <span>{selection.measureIndex + 1}번째 마디 리듬 추천</span>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="tiny-dice-btn"
                      onClick={handleMozartDiceMeasure}
                      title="모차르트 주사위처럼 이 마디에 어울리는 가락을 추천받아요"
                    >
                      <Dices size={12} /> 가락 아이디어
                    </button>
                    <button
                      type="button"
                      className="tiny-refresh-btn"
                      onClick={() => setSuggestionOffset((o) => o + 1)}
                    >
                      <RefreshCw size={12} /> 다른 추천
                    </button>
                  </div>
                </div>
                <div className="suggestion-grid">
                  {rhythmSuggestions.map((sug) => (
                    <button
                      key={sug.id}
                      type="button"
                      className="suggestion-card"
                      onClick={() => handleApplySuggestion(sug.ticksList)}
                    >
                      <span className="sug-title">{sug.title}</span>
                      <strong className="sug-syllables">{sug.syllables}</strong>
                    </button>
                  ))}
                </div>
              </div>

              {/* Rhythm Note Cards */}
              <div className="rhythm-section">
                <div className="rhythm-section-head">
                  <span>리듬 카드 (음표 길이)</span>
                  <span className="rhythm-hint-sub">고른 뒤 악기 건반을 누르세요</span>
                </div>
                <div className="rhythm-cards-grid">
                  {BASIC_RHYTHM_CARDS.map((card) => {
                    const disabled = card.ticks > capTicks;
                    const active = selectedRhythmTicks === card.ticks;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        disabled={disabled}
                        className={`rhythm-card ${active ? 'active' : ''}`}
                        onClick={() => {
                          setSelectedRhythmTicks(card.ticks);
                          setShowTiriDrawer(false);
                          setShowRestDrawer(false);
                        }}
                      >
                        <NoteGlyph ticks={card.ticks} size={22} />
                        <strong>{card.label}</strong>
                        <span>{card.sublabel}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    className={`rhythm-card special ${showTiriDrawer ? 'active' : ''}`}
                    onClick={() => {
                      setShowTiriDrawer((v) => !v);
                      setShowRestDrawer(false);
                    }}
                  >
                    <TiriPatternGlyph ticksList={[1, 1, 1, 1]} width={46} height={24} />
                    <strong>티리</strong>
                    <span>16분 묶음</span>
                  </button>

                  <button
                    type="button"
                    className={`rhythm-card special ${showRestDrawer ? 'active' : ''}`}
                    onClick={() => {
                      setShowRestDrawer((v) => !v);
                      setShowTiriDrawer(false);
                    }}
                  >
                    <NoteGlyph ticks={4} isRest size={22} />
                    <strong>쉼표</strong>
                    <span>골라 쓰기</span>
                  </button>
                </div>

                {/* Inline Tiri Drawer */}
                {showTiriDrawer && (
                  <div className="inline-drawer">
                    <div className="inline-drawer-title">티리 16분 음표 묶음 (1박)</div>
                    <div className="drawer-grid">
                      {TIRI_BUNDLES.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className="drawer-item"
                          onClick={() => handleInsertTiriBundle(b.ticksList)}
                        >
                          <TiriPatternGlyph ticksList={b.ticksList} width={56} height={22} />
                          <strong>{b.label}</strong>
                          <span>{b.sublabel}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Inline Rest Drawer */}
                {showRestDrawer && (
                  <div className="inline-drawer">
                    <div className="inline-drawer-title">쉼표 넣기</div>
                    <div className="drawer-grid">
                      {REST_CHOICES.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          className="drawer-item"
                          onClick={() => handleInsertRest(r.ticks)}
                        >
                          <NoteGlyph ticks={r.ticks} isRest size={24} />
                          <strong>{r.label}</strong>
                          <span>{r.sublabel}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Edit Actions Row */}
              <div className="edit-actions-row">
                <button type="button" className="edit-mini-btn" onClick={handleCopyPrevMeasure}>
                  <Copy size={14} /> 앞 마디 따라
                </button>
                <button type="button" className="edit-mini-btn" onClick={handleCopyPrevLine}>
                  <Copy size={14} /> 앞 줄 따라
                </button>
                <button
                  type="button"
                  className="edit-mini-btn"
                  disabled={undoStack.length === 0}
                  onClick={handleUndo}
                  title="되돌리기 (Ctrl+Z)"
                >
                  <Undo2 size={14} /> 되돌리기
                </button>
                <button
                  type="button"
                  className="edit-mini-btn"
                  disabled={redoStack.length === 0}
                  onClick={handleRedo}
                  title="다시 실행 (Ctrl+Y)"
                >
                  <Redo2 size={14} /> 다시 실행
                </button>
                <button
                  type="button"
                  className="edit-mini-btn featured-new-btn"
                  onClick={() => setActiveModal('newSong')}
                >
                  <RotateCcw size={14} /> 새로 · 예제곡
                </button>
                <button
                  type="button"
                  className={`edit-mini-btn insert-toggle ${insertToScore ? 'active' : ''}`}
                  onClick={() => setInsertToScore((v) => !v)}
                  aria-pressed={insertToScore}
                >
                  <PenLine size={14} /> {insertToScore ? '악보에 넣기 켜짐' : '연습 연주만'}
                </button>
              </div>
            </section>
          )}

          {/* RIGHT COLUMN: INSTRUMENT STAGE + MASCOT COACH */}
          <div className="instrument-column">
            <InstrumentStage
              instrument={song.instrument}
              keyId={song.keyId}
              labelMode={labelMode}
              scaleHelper={scaleHelper}
              isFocusMode={isFocusMode}
              activePitches={activePitches}
              harmonyMode={harmonyMode}
              onChangeLabelMode={setLabelMode}
              onToggleScaleHelper={() => setScaleHelper((v) => !v)}
              onToggleFocusMode={() => setIsFocusMode((v) => !v)}
              onPressKey={handlePressKey}
              onOpenInstrumentPicker={() => setActiveModal('instrument')}
            />

            <MascotCoach
              hint={report.nextHint}
              mood={report.mascotMood}
              isPlaying={isPlaying}
              onClickHint={() => notify(report.nextHint)}
            />
          </div>
        </div>
      </main>

      {/* MODALS */}
      {activeModal === 'instrument' && (
        <InstrumentPickerModal
          current={song.instrument}
          onSelect={(id) => {
            const updated = { ...song, instrument: id };
            commitSong((prev) => ({ ...prev, instrument: id }));
            if (isPlaying) {
              playRange(playingRangeRef.current.currentMeasure, playingRangeRef.current.end, true, updated);
            }
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'key' && (
        <KeyModal
          current={song.keyId}
          instrument={song.instrument}
          onSelect={(id) => commitSong((prev) => ({ ...prev, keyId: id }))}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'meter' && (
        <MeterTempoModal
          meter={song.meter}
          measureCount={song.measureCount}
          bpm={song.bpm}
          requireRhythmRule={song.requireRhythmRule}
          onApply={({ meter, measureCount, bpm, requireRhythmRule }) => {
            commitSong((prev) => {
              const nextMeasures = [...prev.measures];
              while (nextMeasures.length < measureCount) {
                nextMeasures.push({ notes: [] });
              }
              const nextLyrics = [...prev.lyricsLines];
              while (nextLyrics.length < measureCount / 4) nextLyrics.push('');
              return {
                ...prev,
                meter,
                measureCount,
                bpm,
                requireRhythmRule,
                measures: nextMeasures.slice(0, measureCount),
                lyricsLines: nextLyrics.slice(0, measureCount / 4),
              };
            });
            setSelection((sel) => ({
              measureIndex: Math.min(sel.measureIndex, measureCount - 1),
              noteIndex: null,
            }));
            notify(`설정을 적용했어요 (${meter}박자 · ${measureCount}마디 · ♩=${bpm})`);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'accompaniment' && (
        <AccompanimentModal
          current={song.accompaniment}
          onSelect={(id) => {
            const updated = { ...song, accompaniment: id };
            commitSong((prev) => ({ ...prev, accompaniment: id }));
            if (isPlaying) {
              playRange(playingRangeRef.current.currentMeasure, playingRangeRef.current.end, true, updated);
            }
            notify(`자동 반주를 ‘${ACCOMPANIMENTS.find((a) => a.id === id)?.name}’(으)로 바꿨어요!`);
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'lyrics' && (
        <LyricsModal
          song={song}
          onSave={(lines, display) => {
            commitSong((prev) => ({ ...prev, lyricsLines: lines, lyricsDisplay: display }));
            notify('가사를 악보에 반영했어요!');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'intent' && (
        <IntentModal
          intent={song.intent}
          onSave={(intent) => {
            commitSong((prev) => ({ ...prev, intent }));
            notify('작곡 의도를 저장했어요!');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'guide' && (
        <GuideModal onStartTour={() => setShowTour(true)} onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'newSong' && (
        <NewSongModal
          onClearScoreOnly={() => {
            commitSong((prev) => ({
              ...prev,
              measures: Array.from({ length: prev.measureCount }, () => ({ notes: [] })),
            }));
            setSelection({ measureIndex: 0, noteIndex: null });
            notify('악보를 깨끗하게 비웠어요.');
          }}
          onResetAll={() => {
            const blank = createBlankSong();
            commitSong(() => blank);
            setSelection({ measureIndex: 0, noteIndex: null });
            notify('제목·학번·이름과 악보를 모두 비우고 새로 시작해요!');
          }}
          onLoadTemplate={(tpl) => {
            commitSong(() => ({ ...tpl, id: `song_${Date.now().toString(36)}` }));
            setSelection({ measureIndex: 0, noteIndex: 0 });
            notify(`‘${tpl.title}’ 예제 곡을 불러왔어요! 재생해서 들어 보세요.`);
          }}
          onTriggerImport={() => fileInputRef.current?.click()}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'share' && (
        <ShareLinkModal
          song={song}
          onLiveLinked={(id, editToken) => {
            setSong((prev) =>
              prev.liveShareId === id && prev.liveEditToken === editToken
                ? prev
                : { ...prev, liveShareId: id, liveEditToken: editToken }
            );
            setLiveSyncStatus('synced');
          }}
          onNotify={notify}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'submit' && (
        <SubmitModal
          report={report}
          isExporting={isExporting}
          onExportMp3={handleExportMp3}
          onExportPng={handleExportPng}
          onExportMidi={handleExportMidi}
          onOpenShareLink={() => setActiveModal('share')}
          onPrint={() => window.print()}
          onTriggerImport={() => fileInputRef.current?.click()}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* LISTENING ROOM */}
      {showListeningRoom && (
        <ListeningRoom
          currentSong={song}
          sharedSong={sharedSong}
          sharedOnlyMode={sharedOnlyMode}
          library={library}
          onClose={() => {
            setShowListeningRoom(false);
            setSharedOnlyMode(false);
          }}
          onAddToLibrary={(imported) => setLibrary((prev) => [imported, ...prev])}
          onLoadIntoEditor={(loaded) => {
            commitSong(() => ({ ...loaded, id: `song_${Date.now().toString(36)}` }));
            setSelection({ measureIndex: 0, noteIndex: null });
            notify(`‘${loaded.title}’을 편집기로 불러왔어요!`);
          }}
          onNotify={notify}
        />
      )}

      {/* INTERACTIVE TOUR */}
      {showTour && <TourOverlay onClose={() => setShowTour(false)} />}

      {/* TOAST */}
      {toast && (
        <div className="studio-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
