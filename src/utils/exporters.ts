import { Mp3Encoder } from '@breezystack/lamejs';
import { soundEngine } from '../audio/soundEngine';
import { ACCOMPANIMENTS, INSTRUMENT_MAP, KEY_SIGNATURES } from '../data/musicConstants';
import { SongProject } from '../types/music';
import { analyzeSongHarmony } from './harmonizer';
import { getMeasureCapacityTicks } from './musicHelpers';

const MAGIC_START = '<!--TTORONG_SONG_V2_START-->';
const MAGIC_END = '<!--TTORONG_SONG_V2_END-->';

function sanitizeFilename(raw: string): string {
  return raw.trim().replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_') || '내노래';
}

export function buildExportFilename(song: SongProject, ext: string, isPractice: boolean): string {
  const parts = [
    song.studentId.trim() ? sanitizeFilename(song.studentId) : '',
    song.studentName.trim() ? sanitizeFilename(song.studentName) : '',
    sanitizeFilename(song.title || '나의작곡'),
  ].filter(Boolean);
  const suffix = isPractice ? '_연습' : '';
  return `${parts.join('_')}${suffix}.${ext}`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/**
 * Exports song to real MP3 with embedded JSON project metadata trailer,
 * enabling seamless round-trip re-import into the editor or Listening Room.
 */
export async function exportSongAsMp3(song: SongProject, isPractice: boolean): Promise<string> {
  const audioBuffer = await soundEngine.renderSongToAudioBuffer(song);
  const sampleRate = audioBuffer.sampleRate;
  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;

  const toInt16 = (floats: Float32Array): Int16Array => {
    const out = new Int16Array(floats.length);
    for (let i = 0; i < floats.length; i += 1) {
      const s = Math.max(-1, Math.min(1, floats[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  };

  const left16 = toInt16(left);
  const right16 = toInt16(right);
  const encoder = new Mp3Encoder(2, sampleRate, 128);
  const blockSize = 1152;
  const mp3Parts: Uint8Array[] = [];

  for (let i = 0; i < left16.length; i += blockSize) {
    const leftChunk = left16.subarray(i, i + blockSize);
    const rightChunk = right16.subarray(i, i + blockSize);
    const encoded = encoder.encodeBuffer(leftChunk, rightChunk);
    if (encoded.length > 0) {
      mp3Parts.push(new Uint8Array(encoded));
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Parts.push(new Uint8Array(flushed));
  }

  // Append embedded project JSON trailer
  const payload = `${MAGIC_START}${JSON.stringify(song)}${MAGIC_END}`;
  const trailerBytes = new TextEncoder().encode(payload);
  mp3Parts.push(trailerBytes);

  const blob = new Blob(mp3Parts as BlobPart[], { type: 'audio/mpeg' });
  const filename = buildExportFilename(song, 'mp3', isPractice);
  triggerDownload(blob, filename);
  return filename;
}

/**
 * Parses an exported MP3 (with embedded project trailer) or a .json project file.
 */
export async function importSongFromFile(file: File): Promise<SongProject> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);

  const startIdx = text.lastIndexOf(MAGIC_START);
  const endIdx = text.lastIndexOf(MAGIC_END);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const jsonStr = text.slice(startIdx + MAGIC_START.length, endIdx);
    const parsed = JSON.parse(jsonStr) as SongProject;
    if (parsed && Array.isArray(parsed.measures)) {
      return parsed;
    }
  }

  // Fallback: direct JSON file
  if (file.name.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(text) as SongProject;
    if (parsed && Array.isArray(parsed.measures)) {
      return parsed;
    }
  }

  throw new Error('이 파일에는 푸른우리 작곡교실 프로젝트 데이터가 들어 있지 않아요.');
}

/**
 * Generates a Standard Multi-Track MIDI File (SMF Format 1: Conductor + Melody + Viterbi Accompaniment)
 * inspired by nado-mozart-v2, ready for GarageBand / MuseScore / DAWs.
 */
export function exportSongAsMidi(song: SongProject, isPractice: boolean): string {
  const ppq = 480;
  const ticksPer16th = ppq / 4; // 120 MIDI ticks per 16th-note tick
  const capTicks = getMeasureCapacityTicks(song.meter);
  const inst = INSTRUMENT_MAP[song.instrument];
  const [meterTop, meterBottom] = song.meter.split('/').map(Number);

  const writeVarLen = (val: number): number[] => {
    let buffer = val & 0x7f;
    const out: number[] = [];
    while ((val >>= 7) > 0) {
      buffer <<= 8;
      buffer |= (val & 0x7f) | 0x80;
    }
    while (true) {
      out.push(buffer & 0xff);
      if (buffer & 0x80) buffer >>= 8;
      else break;
    }
    return out;
  };

  interface MidiEvent {
    time: number;
    order: number;
    bytes: number[];
  }

  const buildTrackChunk = (evts: MidiEvent[]): number[] => {
    evts.sort((a, b) => a.time - b.time || a.order - b.order);
    const data: number[] = [];
    let prev = 0;
    evts.forEach((ev) => {
      const delta = Math.max(0, ev.time - prev);
      prev = ev.time;
      data.push(...writeVarLen(delta), ...ev.bytes);
    });
    data.push(0x00, 0xff, 0x2f, 0x00);
    const len = data.length;
    return [0x4d, 0x54, 0x72, 0x6b, (len >> 24) & 0xff, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff, ...data];
  };

  // Track 0: Conductor (Tempo + Time Signature)
  const mpqn = Math.round(60000000 / song.bpm);
  const denomPow = Math.round(Math.log2(meterBottom));
  const track0 = buildTrackChunk([
    { time: 0, order: 0, bytes: [0xff, 0x58, 0x04, meterTop, denomPow, 24, 8] },
    { time: 0, order: 1, bytes: [0xff, 0x51, 0x03, (mpqn >> 16) & 0xff, (mpqn >> 8) & 0xff, mpqn & 0xff] },
  ]);

  // Track 1: Melody (Channel 0)
  const melodyEvts: MidiEvent[] = [{ time: 0, order: 0, bytes: [0xc0, inst.gmProgram & 0x7f] }];
  const measureStartTicks: number[] = [];
  let cursorTicks = 0;
  for (let mIdx = 0; mIdx < song.measureCount; mIdx += 1) {
    measureStartTicks.push(cursorTicks * ticksPer16th);
    const measure = song.measures[mIdx];
    let localTicks = 0;
    if (measure) {
      measure.notes.forEach((note) => {
        const start = (cursorTicks + localTicks) * ticksPer16th;
        const dur = Math.max(1, note.ticks * ticksPer16th - 12);
        if (!note.isRest && !note.isPlaceholder && note.pitches.length > 0) {
          note.pitches.forEach((midi) => {
            melodyEvts.push({ time: start, order: 2, bytes: [0x90, midi & 0x7f, 96] });
            melodyEvts.push({ time: start + dur, order: 1, bytes: [0x80, midi & 0x7f, 0] });
          });
        }
        localTicks += note.ticks;
      });
    }
    cursorTicks += Math.max(capTicks, localTicks);
  }
  const track1 = buildTrackChunk(melodyEvts);

  const tracks = [track0, track1];

  // Track 2: Viterbi-Harmonized Accompaniment (Channel 1) when accompaniment is active
  if (song.accompaniment !== 'none') {
    const chords = analyzeSongHarmony(song.measures, song.measureCount, song.keyId);
    const accEvts: MidiEvent[] = [{ time: 0, order: 0, bytes: [0xc1, 0] }]; // Acoustic Grand Piano
    const beats = capTicks / 4;
    const eighthTicks = ppq / 2;

    for (let mIdx = 0; mIdx < song.measureCount; mIdx += 1) {
      const ch = chords[mIdx];
      if (!ch) continue;
      const mStart = measureStartTicks[mIdx];
      const [root, third, fifth] = ch.tonesMidi;
      const steps = Math.round(beats * 2);
      const pattern = [root + 12, fifth + 12, third + 12, fifth + 12];
      for (let k = 0; k < steps; k += 1) {
        const t = mStart + k * eighthTicks;
        const note = pattern[k % 4];
        accEvts.push({ time: t, order: 2, bytes: [0x91, note & 0x7f, k === 0 ? 68 : 52] });
        accEvts.push({ time: t + Math.round(eighthTicks * 0.85), order: 1, bytes: [0x81, note & 0x7f, 0] });
      }
    }
    tracks.push(buildTrackChunk(accEvts));
  }

  const header = [
    0x4d, 0x54, 0x68, 0x64,
    0x00, 0x00, 0x00, 0x06,
    0x00, 0x01, // Format 1 (multi-track)
    0x00, tracks.length,
    (ppq >> 8) & 0xff, ppq & 0xff,
  ];

  const midiBytes = new Uint8Array([...header, ...tracks.flat()]);
  const blob = new Blob([midiBytes], { type: 'audio/midi' });
  const filename = buildExportFilename(song, 'mid', isPractice);
  triggerDownload(blob, filename);
  return filename;
}

/**
 * Exports a crisp, print-ready PNG score card using the rendered SVG staff lines.
 */
export async function exportSongAsPng(
  song: SongProject,
  svgElements: SVGSVGElement[],
  isPractice: boolean
): Promise<string> {
  const width = 1480;
  const headerH = 195;
  const lineDrawH = 225;
  const staffBlockH = svgElements.length * lineDrawH;
  const footerH = 185;
  const height = headerH + staffBlockH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Warm ivory music paper background
  ctx.fillStyle = '#FDFBF7';
  ctx.fillRect(0, 0, width, height);

  // Decorative studio border
  ctx.strokeStyle = '#E5DDD0';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Top accent bar
  ctx.fillStyle = '#4F46E5';
  ctx.fillRect(24, 24, width - 48, 10);

  // Title
  ctx.fillStyle = '#1F1A14';
  ctx.font = 'bold 46px "Jua", "Noto Sans KR", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(song.title || '제목 없는 노래', width / 2, 102);

  // Student info
  ctx.fillStyle = '#5C5346';
  ctx.font = '600 22px "Noto Sans KR", sans-serif';
  const authorText = [song.studentId, song.studentName].filter(Boolean).join(' · ') || '작곡가';
  ctx.fillText(`작곡: ${authorText}`, width / 2, 140);

  // Metadata badges line
  const keyName = KEY_SIGNATURES[song.keyId].name;
  const instName = INSTRUMENT_MAP[song.instrument].name;
  const accName = ACCOMPANIMENTS.find((a) => a.id === song.accompaniment)?.name || '반주 없음';
  ctx.fillStyle = '#4F46E5';
  ctx.font = '700 18px "Noto Sans KR", sans-serif';
  ctx.fillText(
    `${keyName}  •  ${song.meter}박자 (${song.measureCount}마디)  •  ♩=${song.bpm}  •  ${instName}  •  ${accName}`,
    width / 2,
    174
  );

  // Render each SVG line onto canvas
  const serializer = new XMLSerializer();
  for (let i = 0; i < svgElements.length; i += 1) {
    const svg = svgElements[i];
    const cloned = svg.cloneNode(true) as SVGSVGElement;
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const svgStr = serializer.serializeToString(cloned);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 54, headerH + i * lineDrawH, width - 108, lineDrawH - 12);
        URL.revokeObjectURL(url);
        resolve();
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });
  }

  // Composition intent box
  const boxY = headerH + staffBlockH + 14;
  ctx.fillStyle = '#F5F0E6';
  ctx.beginPath();
  ctx.roundRect(56, boxY, width - 112, 118, 16);
  ctx.fill();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#4F46E5';
  ctx.font = '700 18px "Noto Sans KR", sans-serif';
  ctx.fillText('작곡 의도와 느낌', 80, boxY + 34);

  ctx.fillStyle = '#2E2821';
  ctx.font = '500 18px "Noto Sans KR", sans-serif';
  const intentText = song.intent.trim() || '나만의 멜로디를 자유롭게 표현해 보았어요.';
  // Simple line wrap
  const maxChars = 64;
  const line1 = intentText.slice(0, maxChars);
  const line2 = intentText.slice(maxChars, maxChars * 2);
  ctx.fillText(line1, 80, boxY + 68);
  if (line2) ctx.fillText(line2 + (intentText.length > maxChars * 2 ? '…' : ''), 80, boxY + 96);

  // Date stamp
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8A7F71';
  ctx.font = '500 15px "Noto Sans KR", sans-serif';
  const dateStr = new Date().toLocaleDateString('ko-KR');
  ctx.fillText(`푸른우리 작곡교실 Studio  •  ${dateStr}`, width - 56, height - 34);

  const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
  const filename = buildExportFilename(song, 'png', isPractice);
  triggerDownload(blob, filename);
  return filename;
}
