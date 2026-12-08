import { KEY_SIGNATURES } from '../data/musicConstants';
import { KeySignatureId, Measure } from '../types/music';

/**
 * Viterbi Dynamic Programming Classical Harmony Engine
 * (Adapted from nado-mozart-v2 to support ANY measure count 4..32 and ALL 6 major/minor keys!)
 *
 * Analyzes each measure's melody notes (weighting strong beats higher) and computes
 * the globally optimal chord progression with idiomatic voice-leading transitions.
 */

export interface AnalyzedChord {
  symbol: string; // e.g. 'C', 'Dm', 'G7', 'Am', 'F', 'Bb', 'D7'
  rootMidi: number; // Octave 3 root MIDI (e.g., 48 = C3)
  tonesMidi: number[]; // Voicing [root, third, fifth, octave/seventh]
  quality: 'maj' | 'min' | 'dom7';
}

interface DegreeDef {
  id: string;
  semitoneOffset: number; // offset from tonic pitch class
  quality: 'maj' | 'min' | 'dom7';
  pcsRel: number[]; // pitch classes relative to tonic
}

const MAJOR_DEGREES: DegreeDef[] = [
  { id: 'I', semitoneOffset: 0, quality: 'maj', pcsRel: [0, 4, 7] },
  { id: 'ii', semitoneOffset: 2, quality: 'min', pcsRel: [2, 5, 9] },
  { id: 'iii', semitoneOffset: 4, quality: 'min', pcsRel: [4, 7, 11] },
  { id: 'IV', semitoneOffset: 5, quality: 'maj', pcsRel: [5, 9, 0] },
  { id: 'V', semitoneOffset: 7, quality: 'maj', pcsRel: [7, 11, 2] },
  { id: 'V7', semitoneOffset: 7, quality: 'dom7', pcsRel: [7, 11, 2, 5] },
  { id: 'vi', semitoneOffset: 9, quality: 'min', pcsRel: [9, 0, 4] },
];

const MINOR_DEGREES: DegreeDef[] = [
  { id: 'i', semitoneOffset: 0, quality: 'min', pcsRel: [0, 3, 7] },
  { id: 'III', semitoneOffset: 3, quality: 'maj', pcsRel: [3, 7, 10] },
  { id: 'iv', semitoneOffset: 5, quality: 'min', pcsRel: [5, 8, 0] },
  { id: 'V', semitoneOffset: 7, quality: 'maj', pcsRel: [7, 11, 2] },
  { id: 'V7', semitoneOffset: 7, quality: 'dom7', pcsRel: [7, 11, 2, 5] },
  { id: 'VI', semitoneOffset: 8, quality: 'maj', pcsRel: [8, 0, 3] },
  { id: 'VII', semitoneOffset: 10, quality: 'maj', pcsRel: [10, 2, 5] },
];

const MAJOR_TRANSITIONS: Record<string, Record<string, number>> = {
  I: { I: 0.4, ii: 1.0, iii: 0.8, IV: 1.4, V: 1.4, V7: 1.0, vi: 1.3 },
  ii: { I: 0.4, ii: 0.3, iii: 0.5, IV: 0.7, V: 1.6, V7: 1.7, vi: 0.5 },
  iii: { I: 0.6, ii: 0.9, iii: 0.2, IV: 1.4, V: 0.7, V7: 0.6, vi: 1.5 },
  IV: { I: 1.2, ii: 1.1, iii: 0.5, IV: 0.3, V: 1.6, V7: 1.5, vi: 0.8 },
  V: { I: 1.8, ii: 0.3, iii: 0.8, IV: 0.5, V: 0.4, V7: 1.0, vi: 1.2 },
  V7: { I: 2.0, ii: 0.2, iii: 0.4, IV: 0.3, V: 0.3, V7: 0.3, vi: 1.1 },
  vi: { I: 0.7, ii: 1.6, iii: 0.7, IV: 1.5, V: 1.1, V7: 0.9, vi: 0.3 },
};

const MINOR_TRANSITIONS: Record<string, Record<string, number>> = {
  i: { i: 0.4, III: 1.2, iv: 1.5, V: 1.3, V7: 1.1, VI: 1.3, VII: 1.1 },
  III: { i: 0.7, III: 0.3, iv: 1.1, V: 0.9, V7: 0.8, VI: 1.5, VII: 1.1 },
  iv: { i: 1.2, III: 0.7, iv: 0.3, V: 1.7, V7: 1.8, VI: 0.8, VII: 1.0 },
  V: { i: 1.9, III: 0.4, iv: 0.5, V: 0.4, V7: 1.0, VI: 1.2, VII: 0.4 },
  V7: { i: 2.1, III: 0.3, iv: 0.4, V: 0.3, V7: 0.3, VI: 1.1, VII: 0.3 },
  VI: { i: 0.7, III: 1.1, iv: 1.5, V: 1.2, V7: 1.1, VI: 0.3, VII: 1.4 },
  VII: { i: 1.1, III: 1.5, iv: 0.8, V: 0.9, V7: 0.7, VI: 0.8, VII: 0.3 },
};

const PC_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PC_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

function buildAnalyzedChord(deg: DegreeDef, keyId: KeySignatureId): AnalyzedChord {
  const key = KEY_SIGNATURES[keyId];
  const rootPc = (key.tonicPc + deg.semitoneOffset) % 12;
  const useFlat = key.accidentals.type === 'flat' && key.accidentals.count > 0;
  const rootName = useFlat ? PC_NAMES_FLAT[rootPc] : PC_NAMES_SHARP[rootPc];
  const suffix = deg.quality === 'min' ? 'm' : deg.quality === 'dom7' ? '7' : '';
  // Place root comfortably between E2 (40) and Eb3 (51)
  const rootMidi = rootPc >= 4 ? 36 + rootPc : 48 + rootPc;
  const third = rootMidi + (deg.quality === 'min' ? 3 : 4);
  const fifth = rootMidi + 7;
  const top = deg.quality === 'dom7' ? rootMidi + 10 : rootMidi + 12;

  return {
    symbol: `${rootName}${suffix}`,
    rootMidi,
    tonesMidi: [rootMidi, third, fifth, top],
    quality: deg.quality,
  };
}

function positionalBonus(degId: string, idx: number, total: number, isMinor: boolean): number {
  const tonic = isMinor ? 'i' : 'I';
  const subdom = isMinor ? 'iv' : 'IV';
  if (idx === 0) return degId === tonic ? 2.4 : 0;
  if (idx === total - 1) return degId === tonic ? 3.8 : 0;
  if (idx === total - 2) return degId === 'V7' ? 2.2 : degId === 'V' ? 1.8 : 0;
  if ((idx + 1) % 4 === 0) return degId === 'V' ? 1.5 : degId === 'V7' ? 1.1 : degId === tonic ? 0.7 : 0;
  if (idx % 4 === 0) return degId === tonic ? 1.1 : degId === subdom ? 0.9 : 0;
  return 0;
}

function scoreMeasure(measure: Measure | undefined, deg: DegreeDef, tonicPc: number, idx: number, total: number, isMinor: boolean): number {
  let score = positionalBonus(deg.id, idx, total, isMinor);
  if (!measure || measure.notes.length === 0) return score;

  let tickPos = 0;
  for (const note of measure.notes) {
    if (!note.isRest && !note.isPlaceholder && note.pitches.length > 0) {
      const isDownbeat = tickPos === 0;
      const isStrongBeat = tickPos % 4 === 0;
      const weight = (note.ticks / 4) * (isDownbeat ? 2.2 : isStrongBeat ? 1.5 : 0.85);

      for (const midi of note.pitches) {
        const relPc = (((midi % 12) - tonicPc) + 12) % 12;
        if (deg.pcsRel.includes(relPc)) {
          score += weight * 1.45;
          if (isDownbeat && relPc === deg.pcsRel[0]) score += 0.45;
        } else {
          score -= weight * (isStrongBeat ? 1.2 : 0.4);
        }
      }
    }
    tickPos += note.ticks;
  }

  return score;
}

/**
 * Runs Viterbi dynamic programming across all active measures to determine the
 * most musical chord progression for the student's actual melody.
 */
export function analyzeSongHarmony(measures: Measure[], measureCount: number, keyId: KeySignatureId): AnalyzedChord[] {
  const key = KEY_SIGNATURES[keyId];
  const isMinor = key.mode === 'minor';
  const degrees = isMinor ? MINOR_DEGREES : MAJOR_DEGREES;
  const transitions = isMinor ? MINOR_TRANSITIONS : MAJOR_TRANSITIONS;
  const count = Math.max(1, measureCount);

  const dp: Record<string, number>[] = Array.from({ length: count }, () => ({}));
  const back: Record<string, string | null>[] = Array.from({ length: count }, () => ({}));

  for (const deg of degrees) {
    dp[0][deg.id] = scoreMeasure(measures[0], deg, key.tonicPc, 0, count, isMinor);
    back[0][deg.id] = null;
  }

  for (let i = 1; i < count; i += 1) {
    for (const curr of degrees) {
      const emit = scoreMeasure(measures[i], curr, key.tonicPc, i, count, isMinor);
      let bestVal = -Infinity;
      let bestPrev = degrees[0].id;
      for (const prev of degrees) {
        const tr = transitions[prev.id]?.[curr.id] ?? 0.5;
        const val = dp[i - 1][prev.id] + tr + emit;
        if (val > bestVal) {
          bestVal = val;
          bestPrev = prev.id;
        }
      }
      dp[i][curr.id] = bestVal;
      back[i][curr.id] = bestPrev;
    }
  }

  let lastId = degrees[0].id;
  let bestFinal = -Infinity;
  for (const deg of degrees) {
    if (dp[count - 1][deg.id] > bestFinal) {
      bestFinal = dp[count - 1][deg.id];
      lastId = deg.id;
    }
  }

  const chosenIds: string[] = new Array(count);
  let cur = lastId;
  for (let i = count - 1; i >= 0; i -= 1) {
    chosenIds[i] = cur;
    cur = back[i][cur] || degrees[0].id;
  }

  const degMap = new Map(degrees.map((d) => [d.id, d]));
  return chosenIds.map((id) => buildAnalyzedChord(degMap.get(id) || degrees[0], keyId));
}
