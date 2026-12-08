import {
  KEY_SIGNATURES,
  PLAYABLE_KEYS,
  REQUIRED_RHYTHM_BY_METER,
  RHYTHM_SUGGESTIONS,
  SOLFEGE_COLORS,
  makeNoteId,
} from '../data/musicConstants';
import {
  CheckItem,
  CompletionReport,
  KeySignatureId,
  Measure,
  Meter,
  NoteItem,
  RhythmSuggestion,
  SongProject,
} from '../types/music';

export function getMeasureCapacityTicks(meter: Meter): number {
  if (meter === '2/4') return 8;
  if (meter === '3/4' || meter === '6/8') return 12;
  return 16;
}

export function getMeasureTicks(measure: Measure): number {
  return measure.notes.reduce((sum, n) => sum + n.ticks, 0);
}

export function formatBeatFraction(ticks: number, capacityTicks: number, meter?: Meter): string {
  const unit = meter === '6/8' ? 2 : 4;
  const beats = ticks / unit;
  const capBeats = capacityTicks / unit;
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/\.?0+$/, ''));
  return `${fmt(beats)}/${capBeats}박`;
}

export function isInScale(midi: number, keyId: KeySignatureId): boolean {
  const key = KEY_SIGNATURES[keyId];
  return key.scalePcs.includes(((midi % 12) + 12) % 12);
}

export function isTonic(midi: number, keyId: KeySignatureId): boolean {
  const key = KEY_SIGNATURES[keyId];
  return ((midi % 12) + 12) % 12 === key.tonicPc;
}

export interface SolfegeResult {
  base: string;
  accidental: '' | '♯' | '♭';
  label: string;
  color: { bg: string; dark: string; light: string; text: string };
  isTonic: boolean;
  isInScale: boolean;
}

const FIXED_DO_SHARP: { base: string; acc: '' | '♯' | '♭' }[] = [
  { base: '도', acc: '' },
  { base: '도', acc: '♯' },
  { base: '레', acc: '' },
  { base: '레', acc: '♯' },
  { base: '미', acc: '' },
  { base: '파', acc: '' },
  { base: '파', acc: '♯' },
  { base: '솔', acc: '' },
  { base: '솔', acc: '♯' },
  { base: '라', acc: '' },
  { base: '라', acc: '♯' },
  { base: '시', acc: '' },
];

const FIXED_DO_FLAT: { base: string; acc: '' | '♯' | '♭' }[] = [
  { base: '도', acc: '' },
  { base: '레', acc: '♭' },
  { base: '레', acc: '' },
  { base: '미', acc: '♭' },
  { base: '미', acc: '' },
  { base: '파', acc: '' },
  { base: '파', acc: '♯' },
  { base: '솔', acc: '' },
  { base: '라', acc: '♭' },
  { base: '라', acc: '' },
  { base: '시', acc: '♭' },
  { base: '시', acc: '' },
];

export function getSolfegeInfo(midi: number, keyId: KeySignatureId): SolfegeResult {
  const key = KEY_SIGNATURES[keyId];
  const pc = ((midi % 12) + 12) % 12;
  const useFlat = key.accidentals.type === 'flat' && key.accidentals.count > 0;
  const entry = useFlat ? FIXED_DO_FLAT[pc] : FIXED_DO_SHARP[pc];
  const color = SOLFEGE_COLORS[entry.base] || SOLFEGE_COLORS['도'];
  return {
    base: entry.base,
    accidental: entry.acc,
    label: `${entry.base}${entry.acc}`,
    color,
    isTonic: pc === key.tonicPc,
    isInScale: key.scalePcs.includes(pc),
  };
}

export function getKoreanPitchName(midi: number, keyId: KeySignatureId): string {
  const key = KEY_SIGNATURES[keyId];
  const pc = ((midi % 12) + 12) % 12;
  const useFlat = key.accidentals.type === 'flat' && key.accidentals.count > 0;
  const sharpMap = ['다', '다♯', '라', '라♯', '마', '바', '바♯', '사', '사♯', '가', '가♯', '나'];
  const flatMap = ['다', '라♭', '라', '마♭', '마', '바', '사♭', '사', '가♭', '가', '나♭', '나'];
  return useFlat ? flatMap[pc] : sharpMap[pc];
}

/**
 * Staff diatonic step relative to E4 = 0 (bottom line of treble clef).
 * F4=1, G4=2, A4=3, B4=4 (middle line), C5=5, D5=6, E5=7, F5=8 (top line).
 * C4=-2 (middle C ledger line), G3=-5, A5=10.
 */
export function getStaffPosition(
  midi: number,
  keyId: KeySignatureId
): { step: number; accidental: '' | '♯' | '♭' | '♮' } {
  const key = KEY_SIGNATURES[keyId];
  const octave = Math.floor(midi / 12) - 1;
  const pc = ((midi % 12) + 12) % 12;
  const isFlatKey = key.accidentals.type === 'flat' && key.accidentals.count > 0;
  const isSharpKey = key.accidentals.type === 'sharp' && key.accidentals.count > 0;

  // Map pitch class to diatonic letter index (C=0, D=1, E=2, F=3, G=4, A=5, B=6) + accidental
  const sharpSpelling: [number, '' | '♯' | '♭'][] = [
    [0, ''],
    [0, '♯'],
    [1, ''],
    [1, '♯'],
    [2, ''],
    [3, ''],
    [3, '♯'],
    [4, ''],
    [4, '♯'],
    [5, ''],
    [5, '♯'],
    [6, ''],
  ];
  const flatSpelling: [number, '' | '♯' | '♭'][] = [
    [0, ''],
    [1, '♭'],
    [1, ''],
    [2, '♭'],
    [2, ''],
    [3, ''],
    [4, '♭'],
    [4, ''],
    [5, '♭'],
    [5, ''],
    [6, '♭'],
    [6, ''],
  ];

  const [letterIdx, rawAcc] = isFlatKey ? flatSpelling[pc] : sharpSpelling[pc];
  // C4 is octave 4, letterIdx 0 -> step = -2. E4 is octave 4, letterIdx 2 -> step = 0.
  const step = (octave - 4) * 7 + letterIdx - 2;

  // Determine displayed accidental relative to key signature
  let displayedAcc: '' | '♯' | '♭' | '♮' = rawAcc;
  if (isSharpKey && letterIdx === 3) {
    // Key signature has F#
    if (rawAcc === '♯') displayedAcc = '';
    else if (rawAcc === '') displayedAcc = '♮';
  } else if (isFlatKey && letterIdx === 6) {
    // Key signature has Bb
    if (rawAcc === '♭') displayedAcc = '';
    else if (rawAcc === '') displayedAcc = '♮';
  }

  return { step, accidental: displayedAcc };
}

/** Suggest a pleasant diatonic 3rd harmony note within playable G3-A5 range */
export function getSmartHarmonyPitch(baseMidi: number, keyId: KeySignatureId): number {
  const scaleMidis = PLAYABLE_KEYS.map((k) => k.midi).filter((m) => isInScale(m, keyId));
  const idx = scaleMidis.indexOf(baseMidi);
  if (idx !== -1) {
    // Prefer diatonic 3rd above if within comfortable range, otherwise 3rd below
    if (idx + 2 < scaleMidis.length && scaleMidis[idx + 2] <= 79) {
      return scaleMidis[idx + 2];
    }
    if (idx - 2 >= 0) {
      return scaleMidis[idx - 2];
    }
  }
  // Fallback: major 3rd (+4 semitones) or minor 3rd (-3 semitones)
  return baseMidi + 4 <= 81 ? baseMidi + 4 : baseMidi - 3;
}

/** Transpose a note up or down by one diatonic step (if in scale) or semitone */
export function nudgePitch(midi: number, direction: 1 | -1, keyId: KeySignatureId, snapToScale = true): number {
  const minMidi = PLAYABLE_KEYS[0].midi;
  const maxMidi = PLAYABLE_KEYS[PLAYABLE_KEYS.length - 1].midi;
  if (snapToScale) {
    const scaleMidis = PLAYABLE_KEYS.map((k) => k.midi).filter((m) => isInScale(m, keyId));
    if (direction === 1) {
      const next = scaleMidis.find((m) => m > midi);
      return next ?? Math.min(maxMidi, midi + 1);
    } else {
      const prev = [...scaleMidis].reverse().find((m) => m < midi);
      return prev ?? Math.max(minMidi, midi - 1);
    }
  }
  return Math.max(minMidi, Math.min(maxMidi, midi + direction));
}

export function getContextRhythmSuggestions(
  meter: Meter,
  measureIndex: number,
  measureCount: number,
  rotationOffset: number
): RhythmSuggestion[] {
  const all = RHYTHM_SUGGESTIONS[meter];
  const isPhraseEnd = (measureIndex + 1) % 4 === 0 || measureIndex === measureCount - 1;
  const endings = all.filter((s) => s.badge === '마무리 추천');
  const normals = all.filter((s) => !s.badge);

  const pool = isPhraseEnd ? [...endings, ...normals] : [...normals, ...endings];
  if (pool.length <= 3) return pool;
  const start = (rotationOffset * 2) % pool.length;
  const out: RhythmSuggestion[] = [];
  for (let i = 0; i < 3; i += 1) {
    out.push(pool[(start + i) % pool.length]);
  }
  return out;
}

export function createPlaceholderNotes(ticksList: number[]): NoteItem[] {
  return ticksList.map((ticks) => ({
    id: makeNoteId(),
    pitches: [],
    ticks,
    isPlaceholder: true,
  }));
}

/**
 * Mozart Dice Melody Inspiration (inspired by nado-mozart-v2):
 * Generates a musical scale-degree motif for the selected measure in any key and meter!
 */
export function generateMozartDiceNotes(
  meter: Meter,
  keyId: KeySignatureId,
  measureIndex: number,
  measureCount: number
): NoteItem[] {
  const key = KEY_SIGNATURES[keyId];
  // Build comfortable scale degree MIDI ladder starting near C4..G4
  const baseRoot = key.tonicPc >= 7 ? 55 + (key.tonicPc - 7) : 60 + key.tonicPc;
  const intervals = key.mode === 'minor' ? [0, 2, 3, 5, 7, 8, 10, 12, 14, 15] : [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
  const deg = (d: number) => {
    const idx = Math.max(0, Math.min(intervals.length - 1, d));
    const midi = baseRoot + intervals[idx];
    return Math.max(55, Math.min(81, midi));
  };

  const isFinal = measureIndex === measureCount - 1;
  const isHalfCadence = !isFinal && (measureIndex + 1) % 4 === 0;
  const isOpening = measureIndex % 4 === 0;

  type MotifSpec = [number, number][]; // [scaleDegreeIndex, ticks]
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

  let motifs: MotifSpec[];
  if (meter === '4/4') {
    if (isFinal) {
      motifs = [
        [[2, 4], [1, 4], [0, 8]],
        [[4, 4], [2, 4], [0, 8]],
        [[2, 2], [4, 2], [2, 4], [0, 8]],
        [[1, 4], [4, 4], [0, 8]],
      ];
    } else if (isHalfCadence) {
      motifs = [
        [[5, 4], [4, 4], [4, 8]],
        [[2, 4], [1, 4], [4, 8]],
        [[4, 6], [2, 2], [1, 8]],
      ];
    } else if (isOpening) {
      motifs = [
        [[0, 4], [2, 2], [4, 2], [4, 4], [2, 4]],
        [[0, 4], [2, 4], [4, 4], [5, 4]],
        [[4, 6], [2, 2], [0, 4], [2, 4]],
        [[0, 2], [1, 2], [2, 2], [3, 2], [4, 4], [2, 4]],
      ];
    } else {
      motifs = [
        [[5, 4], [4, 2], [3, 2], [2, 4], [1, 4]],
        [[3, 4], [4, 4], [5, 4], [4, 4]],
        [[2, 2], [3, 2], [4, 4], [5, 4], [4, 4]],
        [[4, 6], [3, 2], [2, 4], [1, 4]],
      ];
    }
  } else if (meter === '3/4') {
    if (isFinal) {
      motifs = [
        [[2, 4], [1, 4], [0, 4]],
        [[4, 4], [0, 8]],
        [[1, 4], [0, 8]],
      ];
    } else if (isHalfCadence) {
      motifs = [
        [[2, 4], [1, 8]],
        [[4, 6], [2, 2], [1, 4]],
      ];
    } else {
      motifs = [
        [[0, 4], [2, 4], [4, 4]],
        [[4, 6], [2, 2], [0, 4]],
        [[2, 2], [3, 2], [4, 4], [2, 4]],
        [[5, 4], [4, 4], [2, 4]],
      ];
    }
  } else if (meter === '6/8') {
    if (isFinal) {
      motifs = [
        [[2, 4], [1, 2], [0, 6]],
        [[4, 4], [2, 2], [0, 6]],
      ];
    } else if (isHalfCadence) {
      motifs = [
        [[2, 6], [1, 6]],
        [[5, 4], [4, 2], [4, 6]],
      ];
    } else {
      motifs = [
        [[0, 4], [2, 2], [4, 4], [2, 2]],
        [[4, 2], [3, 2], [2, 2], [4, 4], [2, 2]],
        [[0, 2], [2, 2], [4, 2], [5, 4], [4, 2]],
        [[5, 4], [4, 2], [2, 4], [1, 2]],
      ];
    }
  } else {
    // 2/4
    if (isFinal) {
      motifs = [
        [[1, 4], [0, 4]],
        [[2, 2], [1, 2], [0, 4]],
      ];
    } else {
      motifs = [
        [[0, 4], [2, 2], [4, 2]],
        [[4, 2], [2, 2], [0, 4]],
        [[2, 4], [4, 4]],
        [[5, 6], [4, 2]],
      ];
    }
  }

  return pick(motifs).map(([d, ticks]) => ({
    id: makeNoteId(),
    pitches: [deg(d)],
    ticks,
  }));
}

export function cloneMeasureWithNewIds(measure: Measure, preserveRequiredFlag = false): Measure {
  return {
    isRequiredRhythm: preserveRequiredFlag ? measure.isRequiredRhythm : false,
    requiredLabel: preserveRequiredFlag ? measure.requiredLabel : undefined,
    notes: measure.notes.map((n) => ({
      ...n,
      id: makeNoteId(),
      pitches: [...n.pitches],
    })),
  };
}

/**
 * Checks whether a measure's rhythm ticks match any of the textbook required rhythm patterns
 * for the current meter.
 */
export function matchesRequiredPattern(measure: Measure, meter: Meter): boolean {
  if (measure.notes.length === 0) return false;
  const reqPatterns = REQUIRED_RHYTHM_BY_METER[meter].patterns;
  const ticks = measure.notes.map((n) => n.ticks);
  return reqPatterns.some(
    (pat) => pat.length === ticks.length && pat.every((v, idx) => v === ticks[idx])
  );
}

/**
 * Evaluate completion progress & mascot guidance.
 * Fixes both original bugs:
 * 1) Never prompts "9번째 마디" in an 8-measure song.
 * 2) Progress never confusingly drops when filling notes; required-rhythm compliance is checked transparently.
 */
export function evaluateCompletion(song: SongProject): CompletionReport {
  const cap = getMeasureCapacityTicks(song.meter);
  const totalMeasures = song.measureCount;
  const activeMeasures = song.measures.slice(0, totalMeasures);

  let completedMeasures = 0;
  let placeholderCount = 0;
  let totalRealTicks = 0;
  let requiredReadyCount = 0;
  let firstPlaceholderMeasure = -1;
  let firstIncompleteMeasure = -1;

  activeMeasures.forEach((m, idx) => {
    const sum = getMeasureTicks(m);
    const hasPlaceholder = m.notes.some((n) => n.isPlaceholder);
    const phCount = m.notes.filter((n) => n.isPlaceholder).length;
    placeholderCount += phCount;

    const realTicks = m.notes.filter((n) => !n.isPlaceholder).reduce((s, n) => s + n.ticks, 0);
    totalRealTicks += Math.min(cap, realTicks);

    const isMeasureDone = sum === cap && !hasPlaceholder && m.notes.length > 0;
    if (isMeasureDone) {
      completedMeasures += 1;
    } else {
      if (hasPlaceholder && firstPlaceholderMeasure === -1) {
        firstPlaceholderMeasure = idx;
      }
      if (firstIncompleteMeasure === -1) {
        firstIncompleteMeasure = idx;
      }
    }

    if (m.isRequiredRhythm || matchesRequiredPattern(m, song.meter)) {
      if (isMeasureDone) {
        requiredReadyCount += 1;
      }
    }
  });

  // Check if the final note ends on the tonic (bonus star)
  let endsOnTonic = false;
  const lastMeasure = activeMeasures[totalMeasures - 1];
  if (lastMeasure) {
    const pitchedNotes = lastMeasure.notes.filter((n) => !n.isRest && !n.isPlaceholder && n.pitches.length > 0);
    if (pitchedNotes.length > 0) {
      const lastNote = pitchedNotes[pitchedNotes.length - 1];
      endsOnTonic = lastNote.pitches.some((p) => isTonic(p, song.keyId));
    }
  }

  const hasMeta =
    song.title.trim().length > 0 && song.studentId.trim().length > 0 && song.studentName.trim().length > 0;
  const hasIntent = song.intent.trim().length >= 10;
  const hasLyrics = song.lyricsLines.some((line) => line.trim().length > 0);
  const allMeasuresFilled = completedMeasures === totalMeasures;
  const noPlaceholders = placeholderCount === 0;
  const requiredPassed = !song.requireRhythmRule || requiredReadyCount >= 4;

  const checks: CheckItem[] = [];
  if (song.requireRhythmRule) {
    checks.push({
      id: 'required_rhythm',
      label: '꼭 넣을 리듬 4마디 완성하기',
      detail: `${Math.min(requiredReadyCount, 4)} / 4마디 완성`,
      passed: requiredPassed,
      required: true,
    });
  }
  checks.push(
    {
      id: 'all_measures',
      label: `${totalMeasures}마디 박자 딱 맞게 채우기`,
      detail: `${completedMeasures} / ${totalMeasures}마디 완성`,
      passed: allMeasuresFilled,
      required: true,
    },
    {
      id: 'no_placeholders',
      label: '물음표(?) 음표 모두 음정 채우기',
      detail: placeholderCount === 0 ? '모두 채웠어요!' : `남은 물음표 ${placeholderCount}개`,
      passed: noPlaceholders,
      required: true,
    },
    {
      id: 'meta',
      label: '곡 제목·학번·이름 적기',
      detail: hasMeta ? `${song.title} (${song.studentName})` : '위쪽 곡 정보를 채워 주세요',
      passed: hasMeta,
      required: true,
    },
    {
      id: 'intent',
      label: '작곡 의도 10자 이상 쓰기',
      detail: hasIntent ? `${song.intent.trim().length}자 작성 완료` : `${song.intent.trim().length} / 10자`,
      passed: hasIntent,
      required: true,
    },
    {
      id: 'tonic_end',
      label: `마지막 음을 으뜸음(${KEY_SIGNATURES[song.keyId].tonicSolfege}★)으로 끝내기`,
      detail: endsOnTonic ? '편안하게 마무리되었어요!' : '선택 보너스 (안정적인 끝맺음)',
      passed: endsOnTonic,
      required: false,
    },
    {
      id: 'lyrics',
      label: '노래 가사 붙여 보기',
      detail: hasLyrics ? '가사가 예쁘게 들어갔어요!' : '선택 보너스 (가사를 써 보세요)',
      passed: hasLyrics,
      required: false,
    }
  );

  // Smooth, intuitive monotonic percentage
  const musicRatio = totalRealTicks / (totalMeasures * cap);
  const reqWeight = song.requireRhythmRule ? 12 : 0;
  const musicWeight = 70 - reqWeight;
  const metaWeight = 15;
  const intentWeight = 15;

  let rawPercent =
    musicRatio * musicWeight +
    (song.requireRhythmRule ? (Math.min(requiredReadyCount, 4) / 4) * reqWeight : 0) +
    (hasMeta ? metaWeight : 0) +
    (Math.min(song.intent.trim().length, 10) / 10) * intentWeight;

  const isReadyToSubmit = checks.filter((c) => c.required).every((c) => c.passed);
  const percent = isReadyToSubmit ? 100 : Math.min(99, Math.round(rawPercent));

  // Accurate, never-overflowing nextHint
  let nextHint = '';
  let mascotMood: CompletionReport['mascotMood'] = 'happy';

  if (isReadyToSubmit) {
    nextHint = `짝짝짝! ${totalMeasures}마디 곡이 완성되었어요! ‘완성하고 내기’로 저장하거나 ‘감상실’에서 들어 볼까요?`;
    mascotMood = 'celebrate';
  } else if (firstPlaceholderMeasure !== -1) {
    nextHint = `${firstPlaceholderMeasure + 1}번째 마디에 회색 물음표(?)가 기다리고 있어요! 아래 악기 건반을 눌러 음정을 채워 보세요.`;
    mascotMood = 'encourage';
  } else if (firstIncompleteMeasure !== -1) {
    const mNum = firstIncompleteMeasure + 1;
    const isLast = mNum === totalMeasures;
    nextHint = isLast
      ? `드디어 마지막 ${mNum}번째 마디예요! 으뜸음 ‘${KEY_SIGNATURES[song.keyId].tonicSolfege}★’로 멋지게 마무리해 볼까요?`
      : `${mNum}번째 마디를 채울 차례예요. 왼쪽 ‘리듬 추천’이나 ‘리듬 카드’를 눌러 보세요!`;
    mascotMood = 'happy';
  } else if (!requiredPassed) {
    nextHint = `교과서 ‘⭐ 꼭 넣을 리듬’을 4마디 이상 완성해 보세요! 왼쪽 초록색 버튼으로 바로 넣을 수 있어요.`;
    mascotMood = 'thinking';
  } else if (!hasMeta) {
    nextHint = `악보가 다 채워졌어요! 위쪽 ‘곡 제목·학번·이름’을 멋지게 적어 볼까요?`;
    mascotMood = 'encourage';
  } else {
    nextHint = `거의 다 왔어요! 위쪽 ‘작곡 의도’ 버튼을 눌러 어떤 마음으로 만들었는지 10자 이상 적어 주세요.`;
    mascotMood = 'encourage';
  }

  return {
    percent,
    completedMeasures,
    totalMeasures,
    placeholderCount,
    isReadyToSubmit,
    checks,
    nextHint,
    mascotMood,
  };
}

/**
 * Maps line lyrics (whitespace-separated syllables, or per-Korean-character if typed without spaces)
 * to non-rest notes in each 4-measure staff line.
 */
export function mapLyricsToStaffLine(
  measures: Measure[],
  lineIndex: number,
  lyricText: string
): Map<string, string> {
  const result = new Map<string, string>();
  const trimmed = lyricText.trim();
  if (!trimmed) return result;

  // Support both space-separated syllables ("봄 바 람") and continuous Korean ("봄바람")
  let tokens: string[];
  if (trimmed.includes(' ')) {
    tokens = trimmed.split(/\s+/).filter(Boolean);
  } else {
    tokens = Array.from(trimmed);
  }

  const startM = lineIndex * 4;
  const endM = Math.min(measures.length, startM + 4);
  let tokenIdx = 0;

  for (let m = startM; m < endM; m += 1) {
    const measure = measures[m];
    if (!measure) continue;
    for (let n = 0; n < measure.notes.length; n += 1) {
      const note = measure.notes[n];
      if (note.isRest) continue;
      if (tokenIdx < tokens.length) {
        result.set(note.id, tokens[tokenIdx]);
        tokenIdx += 1;
      }
    }
  }
  return result;
}
