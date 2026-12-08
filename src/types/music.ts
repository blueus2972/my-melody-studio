export type KeySignatureId = 'C' | 'G' | 'F' | 'Am' | 'Em' | 'Dm';

export type Meter = '2/4' | '3/4' | '4/4' | '6/8';

/** Flexible measure count in multiples of 4 (1 line = 4 measures, up to 8 lines = 32 measures) */
export type MeasureCount = number;

export type InstrumentId =
  | 'xylophone'
  | 'metallophone'
  | 'piano'
  | 'violin'
  | 'viola'
  | 'cello'
  | 'contrabass'
  | 'flute'
  | 'oboe'
  | 'clarinet'
  | 'recorder'
  | 'trumpet'
  | 'guitar'
  | 'harp';

export type InstrumentCategory = 'percussion' | 'strings' | 'winds' | 'plucked';

export type AccompanimentId =
  | 'none'
  | 'alberti'
  | 'piano_arpeggio'
  | 'march'
  | 'waltz'
  | 'pop_bounce'
  | 'warm_strings';

export type LabelMode = 'solfege' | 'pitch' | 'keyboard' | 'hidden';

export type LyricsDisplayMode = 'solfege' | 'lyrics' | 'both';

export interface NoteItem {
  id: string;
  /** MIDI note numbers (e.g., [60] or [60, 64] for chord). Empty when isRest or isPlaceholder is true. */
  pitches: number[];
  /** Duration in 16th-note ticks: 1=16th, 2=8th, 3=dotted 8th, 4=quarter, 6=dotted quarter, 8=half, 12=dotted half, 16=whole */
  ticks: number;
  isRest?: boolean;
  isPlaceholder?: boolean;
}

export interface Measure {
  notes: NoteItem[];
  isRequiredRhythm?: boolean;
  requiredLabel?: string;
}

export interface SongProject {
  id: string;
  version: number;
  title: string;
  studentId: string;
  studentName: string;
  keyId: KeySignatureId;
  meter: Meter;
  measureCount: MeasureCount;
  bpm: number;
  instrument: InstrumentId;
  accompaniment: AccompanimentId;
  requireRhythmRule: boolean;
  measures: Measure[];
  lyricsLines: string[];
  lyricsDisplay: LyricsDisplayMode;
  intent: string;
  updatedAt: string;
  /** Live Padlet cloud share metadata (if synced to Vercel KV/Upstash) */
  liveShareId?: string;
  liveEditToken?: string;
}

export interface SelectionState {
  measureIndex: number;
  /** null means cursor is at the end of the measure (append mode) */
  noteIndex: number | null;
}

export interface CheckItem {
  id: string;
  label: string;
  detail: string;
  passed: boolean;
  required: boolean;
}

export interface CompletionReport {
  percent: number;
  completedMeasures: number;
  totalMeasures: number;
  placeholderCount: number;
  isReadyToSubmit: boolean;
  checks: CheckItem[];
  nextHint: string;
  mascotMood: 'happy' | 'encourage' | 'celebrate' | 'thinking';
}

export interface RhythmSuggestion {
  id: string;
  title: string;
  syllables: string;
  ticksList: number[];
  badge?: string;
}
