import { KEY_SIGNATURES } from '../data/musicConstants';
import { AccompanimentId, InstrumentId, KeySignatureId, Meter, SongProject } from '../types/music';
import { AnalyzedChord, analyzeSongHarmony } from '../utils/harmonizer';
import { getMeasureCapacityTicks } from '../utils/musicHelpers';

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Authentic FluidR3_GM Soundfont mapping for all 14 instruments.
 * Each instrument uses genuine sampled acoustic audio so all 14 instruments
 * sound unmistakably distinct and realistic.
 */
const SOUNDFONT_CONFIG: Record<
  InstrumentId,
  { gmName: string; octaveShift: number; gain: number; releaseSec: number }
> = {
  xylophone: { gmName: 'xylophone', octaveShift: 0, gain: 1.15, releaseSec: 0.25 },
  metallophone: { gmName: 'vibraphone', octaveShift: 0, gain: 1.05, releaseSec: 0.45 },
  piano: { gmName: 'acoustic_grand_piano', octaveShift: 0, gain: 1.05, releaseSec: 0.35 },
  violin: { gmName: 'violin', octaveShift: 0, gain: 0.95, releaseSec: 0.22 },
  viola: { gmName: 'viola', octaveShift: 0, gain: 1.0, releaseSec: 0.22 },
  cello: { gmName: 'cello', octaveShift: -12, gain: 1.05, releaseSec: 0.28 },
  contrabass: { gmName: 'contrabass', octaveShift: -12, gain: 1.2, releaseSec: 0.28 },
  flute: { gmName: 'flute', octaveShift: 0, gain: 1.0, releaseSec: 0.18 },
  oboe: { gmName: 'oboe', octaveShift: 0, gain: 0.95, releaseSec: 0.16 },
  clarinet: { gmName: 'clarinet', octaveShift: 0, gain: 0.95, releaseSec: 0.18 },
  recorder: { gmName: 'recorder', octaveShift: 0, gain: 1.0, releaseSec: 0.15 },
  trumpet: { gmName: 'trumpet', octaveShift: 0, gain: 0.92, releaseSec: 0.16 },
  guitar: { gmName: 'acoustic_guitar_nylon', octaveShift: 0, gain: 1.15, releaseSec: 0.4 },
  harp: { gmName: 'orchestral_harp', octaveShift: 0, gain: 1.15, releaseSec: 0.55 },
};

const NOTE_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

function midiToSoundfontKey(midi: number): string {
  const clamped = Math.max(24, Math.min(108, Math.round(midi)));
  const octave = Math.floor(clamped / 12) - 1;
  const name = NOTE_NAMES_FLAT[((clamped % 12) + 12) % 12];
  return `${name}${octave}`;
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Soundfont cache: stores raw base64 map per GM instrument name and decoded AudioBuffers.
 * Decoded AudioBuffers work across BOTH live AudioContext and OfflineAudioContext!
 */
const rawFontCache = new Map<string, Record<string, string>>();
const decodedBufferCache = new Map<string, Map<string, AudioBuffer>>();
const pendingFontLoads = new Map<string, Promise<Map<string, AudioBuffer> | null>>();

const CDN_BASES = [
  'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM',
  'https://cdn.jsdelivr.net/gh/gleitz/midi-js-soundfonts@gh-pages/FluidR3_GM',
];

async function fetchRawSoundfont(gmName: string): Promise<Record<string, string> | null> {
  const existing = rawFontCache.get(gmName);
  if (existing) return existing;

  for (const base of CDN_BASES) {
    try {
      const res = await fetch(`${base}/${gmName}-mp3.js`);
      if (!res.ok) continue;
      const text = await res.text();
      // Extract key: "data:audio/mp3;base64,..." pairs safely without eval()
      const map: Record<string, string> = {};
      const regex = /"([A-G]b?\d)"\s*:\s*"data:audio\/[^;]+;base64,([^"]+)"/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        map[match[1]] = match[2];
      }
      if (Object.keys(map).length > 10) {
        rawFontCache.set(gmName, map);
        return map;
      }
    } catch {
      // try next CDN mirror
    }
  }
  return null;
}

async function decodeInstrumentBuffers(
  ctx: BaseAudioContext,
  gmName: string
): Promise<Map<string, AudioBuffer> | null> {
  const cached = decodedBufferCache.get(gmName);
  if (cached && cached.size > 0) return cached;

  const inflight = pendingFontLoads.get(gmName);
  if (inflight) return inflight;

  const job = (async () => {
    const rawMap = await fetchRawSoundfont(gmName);
    if (!rawMap) return null;

    const noteMap = new Map<string, AudioBuffer>();
    // Decode playable + accompaniment range (MIDI 36 C2 to MIDI 88 E6) in parallel batches
    const keysToDecode: string[] = [];
    for (let m = 36; m <= 88; m += 1) {
      const k = midiToSoundfontKey(m);
      if (rawMap[k]) keysToDecode.push(k);
    }

    const batchSize = 12;
    for (let i = 0; i < keysToDecode.length; i += batchSize) {
      const slice = keysToDecode.slice(i, i + batchSize);
      await Promise.all(
        slice.map(async (noteKey) => {
          try {
            const ab = base64ToArrayBuffer(rawMap[noteKey]);
            const buf = await ctx.decodeAudioData(ab);
            noteMap.set(noteKey, buf);
          } catch {
            // skip individual decode glitch
          }
        })
      );
    }

    if (noteMap.size > 0) {
      decodedBufferCache.set(gmName, noteMap);
      return noteMap;
    }
    return null;
  })();

  pendingFontLoads.set(gmName, job);
  try {
    return await job;
  } finally {
    pendingFontLoads.delete(gmName);
  }
}

/**
 * Fallback physical-modeling Web Audio synthesizer (used only while offline or before a soundfont finishes loading).
 */
function scheduleSynthFallback(
  ctx: BaseAudioContext,
  destination: AudioNode,
  midi: number,
  instrument: InstrumentId,
  startTime: number,
  durationSec: number,
  velocity: number,
  trackNode?: (n: AudioScheduledSourceNode) => void
): void {
  const cfg = SOUNDFONT_CONFIG[instrument];
  const freq = midiToFreq(midi + cfg.octaveShift);
  const safeDur = Math.max(0.08, durationSec);
  const env = ctx.createGain();
  env.connect(destination);

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();

  if (instrument === 'xylophone') {
    osc.type = 'sine';
    filter.type = 'lowpass';
    filter.frequency.value = freq * 4;
    const end = startTime + Math.min(0.45, safeDur);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(velocity * 0.85, startTime + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.frequency.setValueAtTime(freq, startTime);
    osc.connect(filter).connect(env);
    osc.start(startTime);
    osc.stop(end + 0.04);
    trackNode?.(osc);
    return;
  }

  if (instrument === 'metallophone') {
    osc.type = 'sine';
    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    overtone.frequency.setValueAtTime(freq * 2.756, startTime);
    const og = ctx.createGain();
    og.gain.setValueAtTime(velocity * 0.25, startTime);
    og.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.35);
    const end = startTime + Math.max(0.85, safeDur + 0.45);
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(velocity * 0.72, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(env);
    overtone.connect(og).connect(env);
    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(end + 0.04);
    overtone.stop(startTime + 0.4);
    trackNode?.(osc);
    trackNode?.(overtone);
    return;
  }

  if (instrument === 'trumpet' || instrument === 'oboe' || instrument === 'clarinet') {
    osc.type = instrument === 'clarinet' ? 'square' : 'sawtooth';
    filter.type = instrument === 'oboe' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(instrument === 'trumpet' ? freq * 5 : freq * 2.6, startTime);
    filter.Q.value = instrument === 'oboe' ? 3.2 : 1.6;
  } else if (instrument === 'flute' || instrument === 'recorder') {
    osc.type = 'sine';
    filter.type = 'lowpass';
    filter.frequency.value = freq * 3;
  } else if (instrument === 'violin' || instrument === 'viola' || instrument === 'cello' || instrument === 'contrabass') {
    osc.type = 'sawtooth';
    filter.type = 'lowpass';
    filter.frequency.value = instrument === 'contrabass' ? 750 : instrument === 'cello' ? 1200 : 2600;
  } else {
    osc.type = 'triangle';
    filter.type = 'lowpass';
    filter.frequency.value = freq * 5;
  }

  osc.frequency.setValueAtTime(freq, startTime);
  const attack = ['violin', 'viola', 'cello', 'contrabass', 'flute'].includes(instrument) ? 0.08 : 0.01;
  const end = startTime + safeDur + 0.14;
  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(velocity * 0.55, startTime + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(filter).connect(env);
  osc.start(startTime);
  osc.stop(end + 0.04);
  trackNode?.(osc);
}

/**
 * Plays a single note using the loaded FluidR3_GM AudioBuffer (or fallback synth if unavailable).
 */
export function scheduleInstrumentNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  midi: number,
  instrument: InstrumentId,
  startTime: number,
  durationSec: number,
  velocity = 0.78,
  trackNode?: (n: AudioScheduledSourceNode) => void
): void {
  const cfg = SOUNDFONT_CONFIG[instrument];
  const noteMap = decodedBufferCache.get(cfg.gmName);
  const targetMidi = Math.max(36, Math.min(88, midi + cfg.octaveShift));
  const noteKey = midiToSoundfontKey(targetMidi);

  let buf = noteMap?.get(noteKey);
  let detuneSemitones = 0;

  // Nearest-neighbor pitch-shift if an extreme note isn't in the sample map
  if (!buf && noteMap && noteMap.size > 0) {
    for (let d = 1; d <= 12; d += 1) {
      const up = noteMap.get(midiToSoundfontKey(targetMidi + d));
      if (up) {
        buf = up;
        detuneSemitones = -d;
        break;
      }
      const down = noteMap.get(midiToSoundfontKey(targetMidi - d));
      if (down) {
        buf = down;
        detuneSemitones = d;
        break;
      }
    }
  }

  if (buf) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    if (detuneSemitones !== 0) {
      src.playbackRate.setValueAtTime(Math.pow(2, detuneSemitones / 12), startTime);
    }

    const gain = ctx.createGain();
    const peak = Math.min(1.4, velocity * cfg.gain);
    const safeDur = Math.max(0.09, durationSec);
    const isPercussive =
      instrument === 'xylophone' ||
      instrument === 'metallophone' ||
      instrument === 'piano' ||
      instrument === 'guitar' ||
      instrument === 'harp';

    const stopAt = isPercussive
      ? startTime + Math.max(safeDur + cfg.releaseSec, 0.45)
      : startTime + safeDur + cfg.releaseSec;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.006);

    if (!isPercussive) {
      // Sustained winds & strings: hold cleanly for note duration then smooth release
      gain.gain.setValueAtTime(peak, startTime + safeDur);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
    } else {
      // Natural ring then gentle fade at stopAt so notes don't clip abruptly
      const fadeStart = Math.max(startTime + 0.05, stopAt - 0.14);
      gain.gain.setValueAtTime(peak, fadeStart);
      gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
    }

    src.connect(gain).connect(destination);
    src.start(startTime);
    src.stop(stopAt + 0.04);
    trackNode?.(src);
    return;
  }

  scheduleSynthFallback(ctx, destination, midi, instrument, startTime, durationSec, velocity, trackNode);
}

export function scheduleMetronomeClick(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  isDownbeat: boolean,
  volume = 0.45,
  trackNode?: (n: AudioScheduledSourceNode) => void
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(isDownbeat ? 1180 : 820, startTime);
  osc.frequency.exponentialRampToValueAtTime(isDownbeat ? 720 : 520, startTime + 0.045);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(volume * (isDownbeat ? 0.65 : 0.42), startTime + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.06);

  osc.connect(gain).connect(destination);
  osc.start(startTime);
  osc.stop(startTime + 0.08);
  trackNode?.(osc);
}

function scheduleSoftDrum(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  type: 'kick' | 'rim',
  vol = 0.28,
  trackNode?: (n: AudioScheduledSourceNode) => void
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  if (type === 'kick') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, startTime);
    osc.frequency.exponentialRampToValueAtTime(46, startTime + 0.11);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.14);
    osc.connect(gain).connect(destination);
    osc.start(startTime);
    osc.stop(startTime + 0.16);
  } else {
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, startTime);
    osc.frequency.exponentialRampToValueAtTime(220, startTime + 0.04);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(vol * 0.55, startTime + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.055);
    osc.connect(gain).connect(destination);
    osc.start(startTime);
    osc.stop(startTime + 0.07);
  }
  trackNode?.(osc);
}

function getAccompanimentInstruments(style: AccompanimentId): InstrumentId[] {
  if (style === 'alberti' || style === 'piano_arpeggio' || style === 'march') return ['piano'];
  if (style === 'waltz') return ['harp'];
  if (style === 'pop_bounce') return ['guitar'];
  if (style === 'warm_strings') return ['cello', 'viola', 'violin'];
  return [];
}

/**
 * Schedules musical auto-accompaniment for a single measure using Viterbi-analyzed chords.
 */
export function scheduleMeasureAccompaniment(
  ctx: BaseAudioContext,
  destination: AudioNode,
  style: AccompanimentId,
  keyId: KeySignatureId,
  meter: Meter,
  measureIndex: number,
  measureStartTime: number,
  beatSec: number,
  analyzedChord?: AnalyzedChord,
  trackNode?: (n: AudioScheduledSourceNode) => void
): void {
  if (style === 'none') return;
  const key = KEY_SIGNATURES[keyId];
  const capTicks = getMeasureCapacityTicks(meter);
  const beats = capTicks / 4; // 2, 3 (3/4 & 6/8), or 4
  const progIdx = measureIndex % 4;

  const fallbackRoot = key.progressionRoots[progIdx];
  const fallbackMin = key.progressionQualities[progIdx] === 'min';
  const root = analyzedChord ? analyzedChord.rootMidi : fallbackRoot;
  const third = analyzedChord ? analyzedChord.tonesMidi[1] : fallbackRoot + (fallbackMin ? 3 : 4);
  const fifth = analyzedChord ? analyzedChord.tonesMidi[2] : fallbackRoot + 7;
  const top = analyzedChord ? analyzedChord.tonesMidi[3] : fallbackRoot + 12;

  const backGain = ctx.createGain();
  backGain.gain.value = 0.42;
  backGain.connect(destination);

  if (style === 'alberti') {
    // Classic Mozart Alberti Bass (root - fifth - third - fifth)
    const eighth = beatSec / 2;
    const steps = Math.round(beats * 2);
    const pattern = [root + 12, fifth + 12, third + 12, fifth + 12];
    for (let i = 0; i < steps; i += 1) {
      const vel = i === 0 ? 0.5 : 0.36;
      scheduleInstrumentNote(ctx, backGain, pattern[i % 4], 'piano', measureStartTime + i * eighth, eighth * 1.15, vel, trackNode);
    }
    // Gentle warm bass root on beat 1
    scheduleInstrumentNote(ctx, backGain, root, 'piano', measureStartTime, beatSec * 1.5, 0.46, trackNode);
  } else if (style === 'piano_arpeggio') {
    const arp = [root, fifth, top, third + 12, fifth + 12, third + 12, top, fifth];
    const eighth = beatSec / 2;
    const steps = Math.round(beats * 2);
    for (let i = 0; i < steps; i += 1) {
      scheduleInstrumentNote(ctx, backGain, arp[i % arp.length], 'piano', measureStartTime + i * eighth, eighth * 1.35, 0.46, trackNode);
    }
  } else if (style === 'march') {
    for (let b = 0; b < beats; b += 1) {
      const t = measureStartTime + b * beatSec;
      if (b % 2 === 0) {
        scheduleSoftDrum(ctx, backGain, t, 'kick', 0.44, trackNode);
        scheduleInstrumentNote(ctx, backGain, root, 'piano', t, beatSec * 0.72, 0.54, trackNode);
      } else {
        scheduleSoftDrum(ctx, backGain, t, 'rim', 0.36, trackNode);
        scheduleInstrumentNote(ctx, backGain, third + 12, 'piano', t, beatSec * 0.48, 0.38, trackNode);
        scheduleInstrumentNote(ctx, backGain, fifth + 12, 'piano', t, beatSec * 0.48, 0.38, trackNode);
      }
    }
  } else if (style === 'waltz') {
    if (meter === '6/8') {
      // Flowing 6/8 Siciliano lilting harp (1-2-3, 4-5-6)
      const eighth = beatSec / 2;
      const notes = [root, fifth, third + 12, root, fifth, top];
      for (let i = 0; i < 6; i += 1) {
        const vel = i === 0 ? 0.56 : i === 3 ? 0.48 : 0.34;
        scheduleInstrumentNote(ctx, backGain, notes[i], 'harp', measureStartTime + i * eighth, eighth * 1.4, vel, trackNode);
      }
    } else {
      for (let b = 0; b < beats; b += 1) {
        const t = measureStartTime + b * beatSec;
        if (b === 0) {
          scheduleInstrumentNote(ctx, backGain, root, 'harp', t, beatSec * 1.3, 0.56, trackNode);
        } else {
          scheduleInstrumentNote(ctx, backGain, third + 12, 'harp', t, beatSec * 0.7, 0.36, trackNode);
          scheduleInstrumentNote(ctx, backGain, fifth + 12, 'harp', t, beatSec * 0.7, 0.36, trackNode);
        }
      }
    }
  } else if (style === 'pop_bounce') {
    const eighth = beatSec / 2;
    for (let b = 0; b < beats; b += 1) {
      const t = measureStartTime + b * beatSec;
      if (b === 0 || (beats === 4 && b === 2)) {
        scheduleSoftDrum(ctx, backGain, t, 'kick', 0.4, trackNode);
        scheduleInstrumentNote(ctx, backGain, root, 'guitar', t, beatSec * 0.85, 0.48, trackNode);
      } else {
        scheduleSoftDrum(ctx, backGain, t, 'rim', 0.34, trackNode);
        scheduleInstrumentNote(ctx, backGain, third + 12, 'guitar', t, beatSec * 0.55, 0.36, trackNode);
        scheduleInstrumentNote(ctx, backGain, fifth + 12, 'guitar', t + eighth, beatSec * 0.45, 0.28, trackNode);
      }
    }
  } else if (style === 'warm_strings') {
    const dur = beats * beatSec;
    scheduleInstrumentNote(ctx, backGain, root + 12, 'cello', measureStartTime, dur * 0.94, 0.38, trackNode);
    scheduleInstrumentNote(ctx, backGain, third + 12, 'viola', measureStartTime, dur * 0.94, 0.28, trackNode);
    scheduleInstrumentNote(ctx, backGain, fifth + 12, 'violin', measureStartTime, dur * 0.94, 0.22, trackNode);
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private songBus: GainNode | null = null;
  private volume = 0.8;
  private activeTimers: number[] = [];
  private activeNodes: AudioScheduledSourceNode[] = [];
  private playbackSessionId = 0;
  private isPlaying = false;

  private ensureContext(): { ctx: AudioContext; out: GainNode } {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return { ctx: this.ctx, out: this.masterGain! };
  }

  public isInstrumentLoaded(instrument: InstrumentId): boolean {
    const gmName = SOUNDFONT_CONFIG[instrument].gmName;
    const map = decodedBufferCache.get(gmName);
    return Boolean(map && map.size > 0);
  }

  public async preloadInstrument(instrument: InstrumentId): Promise<void> {
    const { ctx } = this.ensureContext();
    const gmName = SOUNDFONT_CONFIG[instrument].gmName;
    await decodeInstrumentBuffers(ctx, gmName);
  }

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public playNote(midi: number, instrument: InstrumentId, durationSec = 0.45): void {
    const { ctx, out } = this.ensureContext();
    // Kick off background soundfont load if not cached yet
    if (!this.isInstrumentLoaded(instrument)) {
      void this.preloadInstrument(instrument);
    }
    scheduleInstrumentNote(ctx, out, midi, instrument, ctx.currentTime + 0.01, durationSec, 0.82);
  }

  public playChord(midis: number[], instrument: InstrumentId, durationSec = 0.65): void {
    const { ctx, out } = this.ensureContext();
    if (!this.isInstrumentLoaded(instrument)) {
      void this.preloadInstrument(instrument);
    }
    const vel = midis.length > 1 ? 0.65 : 0.82;
    midis.forEach((m) => scheduleInstrumentNote(ctx, out, m, instrument, ctx.currentTime + 0.01, durationSec, vel));
  }

  public previewKeySignature(keyId: KeySignatureId, instrument: InstrumentId): void {
    const { ctx, out } = this.ensureContext();
    if (!this.isInstrumentLoaded(instrument)) {
      void this.preloadInstrument(instrument);
    }
    const key = KEY_SIGNATURES[keyId];
    const base = key.tonicPc >= 7 ? 55 + (key.tonicPc - 7) : 60 + key.tonicPc;
    const isMin = key.mode === 'minor';
    const notes = [base, base + (isMin ? 3 : 4), base + 7, base + 12];
    const now = ctx.currentTime + 0.02;
    notes.forEach((midi, idx) => {
      scheduleInstrumentNote(ctx, out, midi, instrument, now + idx * 0.14, 0.45, 0.72);
    });
  }

  public previewMeter(meter: Meter, bpm: number): void {
    const { ctx, out } = this.ensureContext();
    const beats = getMeasureCapacityTicks(meter) / 4;
    const beatSec = 60 / bpm;
    const now = ctx.currentTime + 0.02;
    for (let i = 0; i < beats * 2; i += 1) {
      scheduleMetronomeClick(ctx, out, now + i * beatSec, i % beats === 0, 0.55);
    }
  }

  /**
   * Immediately halts ALL scheduled audio nodes, disconnects the playback bus,
   * and cancels ALL timers — ZERO overlapping audio or ghost callbacks!
   */
  public stop(): void {
    this.playbackSessionId += 1;
    this.isPlaying = false;

    this.activeTimers.forEach((id) => window.clearTimeout(id));
    this.activeTimers = [];

    if (this.songBus && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.songBus.gain.cancelScheduledValues(now);
        this.songBus.gain.setValueAtTime(0, now);
        this.songBus.disconnect();
      } catch {
        // ignore disconnect errors
      }
      this.songBus = null;
    }

    this.activeNodes.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // already stopped
      }
    });
    this.activeNodes = [];
  }

  public async playSong(
    song: SongProject,
    options: {
      startMeasure?: number;
      endMeasure?: number;
      metronome?: boolean;
      overrideInstrument?: InstrumentId;
      overrideAccompaniment?: AccompanimentId;
      onLoadingChange?: (loading: boolean) => void;
      onProgress?: (measureIndex: number, noteIndex: number | null, activePitches: number[]) => void;
      /** Called ONLY when playback finishes naturally (never called on manual stop or restart!) */
      onNaturalEnd?: () => void;
    }
  ): Promise<void> {
    this.stop();
    const mySession = this.playbackSessionId;
    const { ctx, out } = this.ensureContext();

    const inst = options.overrideInstrument ?? song.instrument;
    const accStyle = options.overrideAccompaniment ?? song.accompaniment;
    const neededInsts = Array.from(new Set<InstrumentId>([inst, ...getAccompanimentInstruments(accStyle)]));
    const needsDownload = neededInsts.some((id) => !this.isInstrumentLoaded(id));

    if (needsDownload) {
      options.onLoadingChange?.(true);
      await Promise.all(neededInsts.map((id) => this.preloadInstrument(id)));
      options.onLoadingChange?.(false);
    }

    // Abort cleanly if stop() or another playSong() was called while loading samples
    if (mySession !== this.playbackSessionId) return;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1, ctx.currentTime);
    bus.connect(out);
    this.songBus = bus;
    this.isPlaying = true;

    const track = (node: AudioScheduledSourceNode) => {
      this.activeNodes.push(node);
    };

    const startM = Math.max(0, options.startMeasure ?? 0);
    const endM = Math.min(song.measureCount, options.endMeasure ?? song.measureCount);
    const capTicks = getMeasureCapacityTicks(song.meter);
    const beatSec = 60 / song.bpm;
    const tickSec = beatSec / 4;
    const beatsPerMeasure = capTicks / 4;

    const baseTime = ctx.currentTime + 0.06;
    const analyzedChords = accStyle !== 'none' ? analyzeSongHarmony(song.measures, song.measureCount, song.keyId) : [];
    let cursorSec = 0;

    for (let mIdx = startM; mIdx < endM; mIdx += 1) {
      const measure = song.measures[mIdx];
      const measureStart = baseTime + cursorSec;

      if (options.metronome) {
        const clickCount = song.meter === '6/8' ? 6 : beatsPerMeasure;
        const clickStep = song.meter === '6/8' ? beatSec / 2 : beatSec;
        for (let b = 0; b < clickCount; b += 1) {
          scheduleMetronomeClick(ctx, bus, measureStart + b * clickStep, b === 0 || (song.meter === '6/8' && b === 3), 0.48, track);
        }
      }

      if (accStyle !== 'none') {
        scheduleMeasureAccompaniment(ctx, bus, accStyle, song.keyId, song.meter, mIdx, measureStart, beatSec, analyzedChords[mIdx], track);
      }

      if (!measure || measure.notes.length === 0) {
        const delayMs = Math.max(0, cursorSec * 1000);
        const timerId = window.setTimeout(() => {
          if (mySession !== this.playbackSessionId) return;
          options.onProgress?.(mIdx, null, []);
        }, delayMs);
        this.activeTimers.push(timerId);
        cursorSec += capTicks * tickSec;
        continue;
      }

      let noteTickOffset = 0;
      measure.notes.forEach((note, nIdx) => {
        const noteStart = measureStart + noteTickOffset * tickSec;
        const noteDur = note.ticks * tickSec;
        const delayMs = Math.max(0, (cursorSec + noteTickOffset * tickSec) * 1000);

        if (!note.isRest && !note.isPlaceholder && note.pitches.length > 0) {
          const vel = note.pitches.length > 1 ? 0.68 : 0.84;
          note.pitches.forEach((midi) => {
            scheduleInstrumentNote(ctx, bus, midi, inst, noteStart, noteDur * 0.94, vel, track);
          });
        } else if (note.isPlaceholder) {
          scheduleMetronomeClick(ctx, bus, noteStart, false, 0.18, track);
        }

        const timerId = window.setTimeout(() => {
          if (mySession !== this.playbackSessionId) return;
          options.onProgress?.(mIdx, nIdx, note.isRest || note.isPlaceholder ? [] : note.pitches);
        }, delayMs);
        this.activeTimers.push(timerId);

        noteTickOffset += note.ticks;
      });

      cursorSec += Math.max(capTicks, noteTickOffset) * tickSec;
    }

    const endTimer = window.setTimeout(() => {
      if (mySession !== this.playbackSessionId) return;
      this.isPlaying = false;
      this.activeTimers = [];
      this.activeNodes = [];
      options.onNaturalEnd?.();
    }, cursorSec * 1000 + 280);
    this.activeTimers.push(endTimer);
  }

  public async renderSongToAudioBuffer(
    song: SongProject,
    overrideInstrument?: InstrumentId
  ): Promise<AudioBuffer> {
    const inst = overrideInstrument ?? song.instrument;
    const neededInsts = Array.from(new Set<InstrumentId>([inst, ...getAccompanimentInstruments(song.accompaniment)]));
    await Promise.all(neededInsts.map((id) => this.preloadInstrument(id)));

    const sampleRate = 44100;
    const capTicks = getMeasureCapacityTicks(song.meter);
    const beatSec = 60 / song.bpm;
    const tickSec = beatSec / 4;

    let totalSec = 0;
    for (let mIdx = 0; mIdx < song.measureCount; mIdx += 1) {
      const m = song.measures[mIdx];
      const ticks = m ? Math.max(capTicks, m.notes.reduce((s, n) => s + n.ticks, 0)) : capTicks;
      totalSec += ticks * tickSec;
    }

    const renderDuration = Math.max(1, totalSec + 1.5);
    const offline = new OfflineAudioContext(2, Math.ceil(renderDuration * sampleRate), sampleRate);
    const master = offline.createGain();
    master.gain.value = 0.85;
    master.connect(offline.destination);

    const analyzedChords =
      song.accompaniment !== 'none' ? analyzeSongHarmony(song.measures, song.measureCount, song.keyId) : [];
    let cursorSec = 0.08;
    for (let mIdx = 0; mIdx < song.measureCount; mIdx += 1) {
      const measure = song.measures[mIdx];
      const measureStart = cursorSec;
      if (song.accompaniment !== 'none') {
        scheduleMeasureAccompaniment(offline, master, song.accompaniment, song.keyId, song.meter, mIdx, measureStart, beatSec, analyzedChords[mIdx]);
      }
      let noteTickOffset = 0;
      if (measure) {
        measure.notes.forEach((note) => {
          const noteStart = measureStart + noteTickOffset * tickSec;
          const noteDur = note.ticks * tickSec;
          if (!note.isRest && !note.isPlaceholder && note.pitches.length > 0) {
            const vel = note.pitches.length > 1 ? 0.68 : 0.84;
            note.pitches.forEach((midi) => {
              scheduleInstrumentNote(offline, master, midi, inst, noteStart, noteDur * 0.94, vel);
            });
          }
          noteTickOffset += note.ticks;
        });
      }
      cursorSec += Math.max(capTicks, noteTickOffset) * tickSec;
    }

    return offline.startRendering();
  }
}

export const soundEngine = new SoundEngine();
