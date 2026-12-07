import { KEY_SIGNATURES } from '../data/musicConstants';
import { AccompanimentId, InstrumentId, KeySignatureId, Meter, SongProject } from '../types/music';
import { getMeasureCapacityTicks } from '../utils/musicHelpers';

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Pure Web Audio API multi-instrument synthesizer.
 * Renders expressive acoustic timbres for all 14 instruments + metronome + auto-accompaniment,
 * working both in real-time (AudioContext) and offline (OfflineAudioContext for MP3/WAV export).
 */
export function scheduleInstrumentNote(
  ctx: BaseAudioContext,
  destination: AudioNode,
  midi: number,
  instrument: InstrumentId,
  startTime: number,
  durationSec: number,
  velocity = 0.72
): void {
  const freq = midiToFreq(midi);
  const safeDur = Math.max(0.08, durationSec);
  const masterGain = ctx.createGain();
  masterGain.connect(destination);

  switch (instrument) {
    case 'xylophone': {
      // Resonant wooden marimba/xylophone bar: warm fundamental + 3x woody overtone + mallet transient
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 3, startTime);

      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      const decay = Math.min(0.65, Math.max(0.28, safeDur * 0.85));

      g1.gain.setValueAtTime(0.0001, startTime);
      g1.gain.linearRampToValueAtTime(velocity * 0.85, startTime + 0.006);
      g1.gain.exponentialRampToValueAtTime(0.0001, startTime + decay);

      g2.gain.setValueAtTime(0.0001, startTime);
      g2.gain.linearRampToValueAtTime(velocity * 0.24, startTime + 0.004);
      g2.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.09);

      osc1.connect(g1).connect(masterGain);
      osc2.connect(g2).connect(masterGain);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + decay + 0.05);
      osc2.stop(startTime + 0.14);
      break;
    }

    case 'metallophone': {
      // Shimmering metal glockenspiel/metallophone: pure sine + 2.756x bell overtone + long ring
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc3.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2.756, startTime);
      osc3.frequency.setValueAtTime(freq * 5.4, startTime);

      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      const g3 = ctx.createGain();
      const ring = Math.max(0.9, safeDur + 0.5);

      g1.gain.setValueAtTime(0.0001, startTime);
      g1.gain.linearRampToValueAtTime(velocity * 0.72, startTime + 0.005);
      g1.gain.exponentialRampToValueAtTime(0.0001, startTime + ring);

      g2.gain.setValueAtTime(0.0001, startTime);
      g2.gain.linearRampToValueAtTime(velocity * 0.22, startTime + 0.004);
      g2.gain.exponentialRampToValueAtTime(0.0001, startTime + ring * 0.45);

      g3.gain.setValueAtTime(0.0001, startTime);
      g3.gain.linearRampToValueAtTime(velocity * 0.09, startTime + 0.003);
      g3.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.15);

      osc1.connect(g1).connect(masterGain);
      osc2.connect(g2).connect(masterGain);
      osc3.connect(g3).connect(masterGain);
      osc1.start(startTime);
      osc2.start(startTime);
      osc3.start(startTime);
      osc1.stop(startTime + ring + 0.05);
      osc2.stop(startTime + ring * 0.5 + 0.05);
      osc3.stop(startTime + 0.2);
      break;
    }

    case 'piano': {
      // Warm acoustic studio piano: layered harmonics through velocity-tracking lowpass filter
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(7200, freq * 8), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(900, freq * 2.2), startTime + safeDur + 0.4);
      filter.Q.value = 1.2;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      osc2.detune.setValueAtTime(2.5, startTime);

      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      g1.gain.value = 0.72;
      g2.gain.value = 0.18;

      const release = Math.max(0.45, safeDur + 0.35);
      masterGain.gain.setValueAtTime(0.0001, startTime);
      masterGain.gain.linearRampToValueAtTime(velocity * 0.78, startTime + 0.008);
      masterGain.gain.exponentialRampToValueAtTime(velocity * 0.32, startTime + Math.min(0.28, safeDur));
      masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + release);

      osc1.connect(g1).connect(filter);
      osc2.connect(g2).connect(filter);
      filter.connect(masterGain);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + release + 0.05);
      osc2.stop(startTime + release + 0.05);
      break;
    }

    case 'violin':
    case 'viola':
    case 'cello':
    case 'contrabass': {
      // Bowed strings: octave register + warm resonant lowpass + soft vibrato
      const octaveShift = instrument === 'contrabass' ? -12 : instrument === 'cello' ? -12 : instrument === 'viola' ? -5 : 0;
      const playFreq = midiToFreq(midi + octaveShift);
      const filterFreq =
        instrument === 'violin' ? 3200 : instrument === 'viola' ? 2200 : instrument === 'cello' ? 1400 : 850;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(playFreq, startTime);
      osc2.frequency.setValueAtTime(playFreq, startTime);
      osc2.detune.setValueAtTime(6, startTime);

      // Gentle vibrato
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = instrument === 'violin' ? 5.6 : 4.8;
      lfoGain.gain.value = playFreq * 0.006;
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq, startTime);
      filter.Q.value = 1.6;

      const attack = Math.min(0.12, safeDur * 0.25);
      const end = startTime + safeDur + 0.14;
      masterGain.gain.setValueAtTime(0.0001, startTime);
      masterGain.gain.linearRampToValueAtTime(velocity * 0.44, startTime + attack);
      masterGain.gain.setValueAtTime(velocity * 0.4, startTime + safeDur * 0.85);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(masterGain);
      osc1.start(startTime);
      osc2.start(startTime);
      lfo.start(startTime);
      osc1.stop(end + 0.04);
      osc2.stop(end + 0.04);
      lfo.stop(end + 0.04);
      break;
    }

    case 'flute':
    case 'recorder': {
      // Pure woody/airy flute or school recorder
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      g1.gain.value = 0.85;
      g2.gain.value = instrument === 'recorder' ? 0.16 : 0.09;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 5.0;
      lfoGain.gain.value = freq * (instrument === 'flute' ? 0.005 : 0.002);
      lfo.connect(lfoGain).connect(osc1.frequency);

      const attack = 0.05;
      const end = startTime + safeDur + 0.1;
      masterGain.gain.setValueAtTime(0.0001, startTime);
      masterGain.gain.linearRampToValueAtTime(velocity * 0.65, startTime + attack);
      masterGain.gain.setValueAtTime(velocity * 0.58, startTime + safeDur * 0.85);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc1.connect(g1).connect(masterGain);
      osc2.connect(g2).connect(masterGain);
      osc1.start(startTime);
      osc2.start(startTime);
      lfo.start(startTime);
      osc1.stop(end + 0.04);
      osc2.stop(end + 0.04);
      lfo.stop(end + 0.04);
      break;
    }

    case 'oboe':
    case 'clarinet': {
      // Woodwind reeds: clarinet emphasizes odd harmonics (square), oboe double-reed (sawtooth + nasal bandpass)
      const osc = ctx.createOscillator();
      osc.type = instrument === 'clarinet' ? 'square' : 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);

      const filter = ctx.createBiquadFilter();
      filter.type = instrument === 'oboe' ? 'bandpass' : 'lowpass';
      filter.frequency.setValueAtTime(instrument === 'oboe' ? Math.max(1100, freq * 2.4) : Math.max(1200, freq * 3.2), startTime);
      filter.Q.value = instrument === 'oboe' ? 2.4 : 1.4;

      const end = startTime + safeDur + 0.09;
      masterGain.gain.setValueAtTime(0.0001, startTime);
      masterGain.gain.linearRampToValueAtTime(velocity * (instrument === 'oboe' ? 0.55 : 0.42), startTime + 0.04);
      masterGain.gain.setValueAtTime(velocity * (instrument === 'oboe' ? 0.5 : 0.36), startTime + safeDur * 0.85);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(filter).connect(masterGain);
      osc.start(startTime);
      osc.stop(end + 0.04);
      break;
    }

    case 'trumpet': {
      // Bright brass envelope sweep
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(freq * 1.4, startTime);
      filter.frequency.linearRampToValueAtTime(Math.min(5200, freq * 6.5), startTime + 0.06);
      filter.frequency.exponentialRampToValueAtTime(Math.max(1400, freq * 3.2), startTime + safeDur);
      filter.Q.value = 1.8;

      const end = startTime + safeDur + 0.08;
      masterGain.gain.setValueAtTime(0.0001, startTime);
      masterGain.gain.linearRampToValueAtTime(velocity * 0.48, startTime + 0.035);
      masterGain.gain.setValueAtTime(velocity * 0.44, startTime + safeDur * 0.85);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(filter).connect(masterGain);
      osc.start(startTime);
      osc.stop(end + 0.04);
      break;
    }

    case 'guitar':
    case 'harp': {
      // Warm acoustic pluck with quick brightness decay
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc2.type = instrument === 'guitar' ? 'sawtooth' : 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(5500, freq * 7), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(700, freq * 1.8), startTime + 0.35);

      const g2 = ctx.createGain();
      g2.gain.value = instrument === 'guitar' ? 0.25 : 0.16;

      const ring = instrument === 'harp' ? Math.max(1.1, safeDur + 0.6) : Math.max(0.65, safeDur + 0.3);
      masterGain.gain.setValueAtTime(0.0001, startTime);
      masterGain.gain.linearRampToValueAtTime(velocity * 0.72, startTime + 0.006);
      masterGain.gain.exponentialRampToValueAtTime(0.0001, startTime + ring);

      osc1.connect(filter);
      osc2.connect(g2).connect(filter);
      filter.connect(masterGain);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + ring + 0.05);
      osc2.stop(startTime + ring + 0.05);
      break;
    }
  }
}

export function scheduleMetronomeClick(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  isDownbeat: boolean,
  volume = 0.45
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
}

function scheduleSoftDrum(
  ctx: BaseAudioContext,
  destination: AudioNode,
  startTime: number,
  type: 'kick' | 'rim',
  vol = 0.26
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  if (type === 'kick') {
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, startTime);
    osc.frequency.exponentialRampToValueAtTime(48, startTime + 0.11);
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
}

/**
 * Schedules musical auto-accompaniment for a single measure.
 */
export function scheduleMeasureAccompaniment(
  ctx: BaseAudioContext,
  destination: AudioNode,
  style: AccompanimentId,
  keyId: KeySignatureId,
  meter: Meter,
  measureIndex: number,
  measureStartTime: number,
  beatSec: number
): void {
  if (style === 'none') return;
  const key = KEY_SIGNATURES[keyId];
  const beats = getMeasureCapacityTicks(meter) / 4;
  // Classic 4-bar phrase progression: bar 0=I, bar 1=IV, bar 2=V, bar 3=I (bar 3 on 4th bar uses V if first half)
  const progIdx = measureIndex % 4;
  const root = key.progressionRoots[progIdx];
  const isMinor = key.progressionQualities[progIdx] === 'min';
  const third = root + (isMinor ? 3 : 4);
  const fifth = root + 7;
  const octave = root + 12;

  const backGain = ctx.createGain();
  backGain.gain.value = 0.42;
  backGain.connect(destination);

  if (style === 'piano_arpeggio') {
    const arp = [root, fifth, octave, third + 12, fifth + 12, third + 12, octave, fifth];
    const eighth = beatSec / 2;
    const steps = beats * 2;
    for (let i = 0; i < steps; i += 1) {
      scheduleInstrumentNote(ctx, backGain, arp[i % arp.length], 'piano', measureStartTime + i * eighth, eighth * 1.4, 0.42);
    }
  } else if (style === 'march') {
    for (let b = 0; b < beats; b += 1) {
      const t = measureStartTime + b * beatSec;
      if (b % 2 === 0) {
        scheduleSoftDrum(ctx, backGain, t, 'kick', 0.42);
        scheduleInstrumentNote(ctx, backGain, root, 'piano', t, beatSec * 0.7, 0.5);
      } else {
        scheduleSoftDrum(ctx, backGain, t, 'rim', 0.35);
        scheduleInstrumentNote(ctx, backGain, third + 12, 'piano', t, beatSec * 0.45, 0.34);
        scheduleInstrumentNote(ctx, backGain, fifth + 12, 'piano', t, beatSec * 0.45, 0.34);
      }
    }
  } else if (style === 'waltz') {
    for (let b = 0; b < beats; b += 1) {
      const t = measureStartTime + b * beatSec;
      if (b === 0) {
        scheduleInstrumentNote(ctx, backGain, root, 'harp', t, beatSec * 1.3, 0.55);
      } else {
        scheduleInstrumentNote(ctx, backGain, third + 12, 'harp', t, beatSec * 0.7, 0.34);
        scheduleInstrumentNote(ctx, backGain, fifth + 12, 'harp', t, beatSec * 0.7, 0.34);
      }
    }
  } else if (style === 'pop_bounce') {
    const eighth = beatSec / 2;
    for (let b = 0; b < beats; b += 1) {
      const t = measureStartTime + b * beatSec;
      if (b === 0 || (beats === 4 && b === 2)) {
        scheduleSoftDrum(ctx, backGain, t, 'kick', 0.38);
        scheduleInstrumentNote(ctx, backGain, root, 'guitar', t, beatSec * 0.85, 0.45);
      } else {
        scheduleSoftDrum(ctx, backGain, t, 'rim', 0.32);
        scheduleInstrumentNote(ctx, backGain, third + 12, 'guitar', t, beatSec * 0.55, 0.34);
        scheduleInstrumentNote(ctx, backGain, fifth + 12, 'guitar', t + eighth, beatSec * 0.45, 0.25);
      }
    }
  } else if (style === 'warm_strings') {
    const dur = beats * beatSec;
    scheduleInstrumentNote(ctx, backGain, root + 12, 'cello', measureStartTime, dur * 0.96, 0.38);
    scheduleInstrumentNote(ctx, backGain, third + 12, 'viola', measureStartTime, dur * 0.96, 0.26);
    scheduleInstrumentNote(ctx, backGain, fifth + 12, 'violin', measureStartTime, dur * 0.96, 0.22);
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.8;
  private activeTimers: number[] = [];
  private isPlaying = false;
  private stopCallback: (() => void) | null = null;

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

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public playNote(midi: number, instrument: InstrumentId, durationSec = 0.45): void {
    const { ctx, out } = this.ensureContext();
    scheduleInstrumentNote(ctx, out, midi, instrument, ctx.currentTime + 0.01, durationSec, 0.78);
  }

  public playChord(midis: number[], instrument: InstrumentId, durationSec = 0.65): void {
    const { ctx, out } = this.ensureContext();
    const vel = midis.length > 1 ? 0.62 : 0.78;
    midis.forEach((m) => scheduleInstrumentNote(ctx, out, m, instrument, ctx.currentTime + 0.01, durationSec, vel));
  }

  public previewKeySignature(keyId: KeySignatureId, instrument: InstrumentId): void {
    const { ctx, out } = this.ensureContext();
    const key = KEY_SIGNATURES[keyId];
    // Play ascending arpeggio of tonic triad + octave
    const base = key.tonicPc >= 7 ? 55 + (key.tonicPc - 7) : 60 + key.tonicPc;
    const isMin = key.mode === 'minor';
    const notes = [base, base + (isMin ? 3 : 4), base + 7, base + 12];
    const now = ctx.currentTime + 0.02;
    notes.forEach((midi, idx) => {
      scheduleInstrumentNote(ctx, out, midi, instrument, now + idx * 0.14, 0.45, 0.68);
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

  public stop(): void {
    this.activeTimers.forEach((id) => window.clearTimeout(id));
    this.activeTimers = [];
    this.isPlaying = false;
    if (this.stopCallback) {
      const cb = this.stopCallback;
      this.stopCallback = null;
      cb();
    }
  }

  public playSong(
    song: SongProject,
    options: {
      startMeasure?: number;
      endMeasure?: number;
      metronome?: boolean;
      overrideInstrument?: InstrumentId;
      onProgress?: (measureIndex: number, noteIndex: number | null, activePitches: number[]) => void;
      onEnd?: () => void;
    }
  ): void {
    this.stop();
    const { ctx, out } = this.ensureContext();
    const startM = options.startMeasure ?? 0;
    const endM = Math.min(song.measureCount, options.endMeasure ?? song.measureCount);
    const inst = options.overrideInstrument ?? song.instrument;
    const capTicks = getMeasureCapacityTicks(song.meter);
    const beatSec = 60 / song.bpm;
    const tickSec = beatSec / 4;
    const beatsPerMeasure = capTicks / 4;

    this.isPlaying = true;
    this.stopCallback = options.onEnd ?? null;

    const baseTime = ctx.currentTime + 0.06;
    let cursorSec = 0;

    for (let mIdx = startM; mIdx < endM; mIdx += 1) {
      const measure = song.measures[mIdx];
      const measureStart = baseTime + cursorSec;

      if (options.metronome) {
        for (let b = 0; b < beatsPerMeasure; b += 1) {
          scheduleMetronomeClick(ctx, out, measureStart + b * beatSec, b === 0, 0.48);
        }
      }

      if (song.accompaniment !== 'none') {
        scheduleMeasureAccompaniment(ctx, out, song.accompaniment, song.keyId, song.meter, mIdx, measureStart, beatSec);
      }

      if (!measure || measure.notes.length === 0) {
        const delayMs = cursorSec * 1000;
        const timerId = window.setTimeout(() => {
          if (!this.isPlaying) return;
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
        const delayMs = (cursorSec + noteTickOffset * tickSec) * 1000;

        if (!note.isRest && !note.isPlaceholder && note.pitches.length > 0) {
          const vel = note.pitches.length > 1 ? 0.62 : 0.78;
          note.pitches.forEach((midi) => {
            scheduleInstrumentNote(ctx, out, midi, inst, noteStart, noteDur * 0.94, vel);
          });
        } else if (note.isPlaceholder) {
          // Soft gentle wood tap for unfilled ? placeholder so student hears the rhythm
          scheduleMetronomeClick(ctx, out, noteStart, false, 0.18);
        }

        const timerId = window.setTimeout(() => {
          if (!this.isPlaying) return;
          options.onProgress?.(mIdx, nIdx, note.isRest || note.isPlaceholder ? [] : note.pitches);
        }, delayMs);
        this.activeTimers.push(timerId);

        noteTickOffset += note.ticks;
      });

      cursorSec += Math.max(capTicks, noteTickOffset) * tickSec;
    }

    const endTimer = window.setTimeout(() => {
      if (!this.isPlaying) return;
      this.isPlaying = false;
      this.activeTimers = [];
      const cb = this.stopCallback;
      this.stopCallback = null;
      cb?.();
    }, cursorSec * 1000 + 250);
    this.activeTimers.push(endTimer);
  }

  public async renderSongToAudioBuffer(
    song: SongProject,
    overrideInstrument?: InstrumentId
  ): Promise<AudioBuffer> {
    const sampleRate = 44100;
    const capTicks = getMeasureCapacityTicks(song.meter);
    const beatSec = 60 / song.bpm;
    const tickSec = beatSec / 4;
    const inst = overrideInstrument ?? song.instrument;

    let totalSec = 0;
    for (let mIdx = 0; mIdx < song.measureCount; mIdx += 1) {
      const m = song.measures[mIdx];
      const ticks = m ? Math.max(capTicks, m.notes.reduce((s, n) => s + n.ticks, 0)) : capTicks;
      totalSec += ticks * tickSec;
    }

    const renderDuration = Math.max(1, totalSec + 1.4);
    const offline = new OfflineAudioContext(2, Math.ceil(renderDuration * sampleRate), sampleRate);
    const master = offline.createGain();
    master.gain.value = 0.85;
    master.connect(offline.destination);

    let cursorSec = 0.08;
    for (let mIdx = 0; mIdx < song.measureCount; mIdx += 1) {
      const measure = song.measures[mIdx];
      const measureStart = cursorSec;
      if (song.accompaniment !== 'none') {
        scheduleMeasureAccompaniment(offline, master, song.accompaniment, song.keyId, song.meter, mIdx, measureStart, beatSec);
      }
      let noteTickOffset = 0;
      if (measure) {
        measure.notes.forEach((note) => {
          const noteStart = measureStart + noteTickOffset * tickSec;
          const noteDur = note.ticks * tickSec;
          if (!note.isRest && !note.isPlaceholder && note.pitches.length > 0) {
            const vel = note.pitches.length > 1 ? 0.62 : 0.78;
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
