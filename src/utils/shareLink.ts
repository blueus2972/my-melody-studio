import { makeNoteId } from '../data/musicConstants';
import {
  AccompanimentId,
  InstrumentId,
  KeySignatureId,
  LyricsDisplayMode,
  Measure,
  MeasureCount,
  Meter,
  NoteItem,
  SongProject,
} from '../types/music';

/**
 * Compact tuple encoding for URL sharing (Padlet, KakaoTalk, Google Classroom, etc.).
 * Works 100% client-side with zero backend needed.
 */
interface CompactPayload {
  v: 1;
  t: string; // title
  si: string; // studentId
  sn: string; // studentName
  k: KeySignatureId;
  mt: Meter;
  mc: MeasureCount;
  b: number; // bpm
  i: InstrumentId;
  a: AccompanimentId;
  r: 0 | 1; // requireRhythmRule
  in_: string; // intent
  ll: string[]; // lyricsLines
  ld: LyricsDisplayMode;
  /** Each measure: [isRequired (0|1), notes[]] where note is [ticks, type (0=note,1=rest,2=placeholder), ...pitches] */
  m: [0 | 1, [number, 0 | 1 | 2, ...number[]][]][];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([input as unknown as BlobPart])
      .stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  } catch {
    return null;
  }
}

async function inflateBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([input as unknown as BlobPart])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  } catch {
    return null;
  }
}

function packSong(song: SongProject): CompactPayload {
  return {
    v: 1,
    t: song.title,
    si: song.studentId,
    sn: song.studentName,
    k: song.keyId,
    mt: song.meter,
    mc: song.measureCount,
    b: song.bpm,
    i: song.instrument,
    a: song.accompaniment,
    r: song.requireRhythmRule ? 1 : 0,
    in_: song.intent,
    ll: song.lyricsLines,
    ld: song.lyricsDisplay,
    m: song.measures.slice(0, song.measureCount).map((meas) => [
      meas.isRequiredRhythm ? 1 : 0,
      meas.notes.map((n): [number, 0 | 1 | 2, ...number[]] => {
        if (n.isPlaceholder) return [n.ticks, 2];
        if (n.isRest || n.pitches.length === 0) return [n.ticks, 1];
        return [n.ticks, 0, ...n.pitches];
      }),
    ]),
  };
}

function unpackSong(p: CompactPayload): SongProject {
  const measures: Measure[] = p.m.map(([req, notes], idx) => ({
    isRequiredRhythm: req === 1,
    requiredLabel: req === 1 ? `필수 리듬 ${(idx % 4) + 1}` : undefined,
    notes: notes.map(([ticks, kind, ...pitches]): NoteItem => {
      if (kind === 2) return { id: makeNoteId(), pitches: [], ticks, isPlaceholder: true };
      if (kind === 1) return { id: makeNoteId(), pitches: [], ticks, isRest: true };
      return { id: makeNoteId(), pitches, ticks };
    }),
  }));

  while (measures.length < p.mc) {
    measures.push({ notes: [] });
  }

  return {
    id: `shared_${Date.now().toString(36)}`,
    version: 3,
    title: p.t || '친구의 작곡 작품',
    studentId: p.si || '',
    studentName: p.sn || '',
    keyId: p.k || 'C',
    meter: p.mt || '4/4',
    measureCount: p.mc === 16 ? 16 : 8,
    bpm: p.b || 92,
    instrument: p.i || 'xylophone',
    accompaniment: p.a || 'none',
    requireRhythmRule: p.r === 1,
    measures,
    lyricsLines: Array.isArray(p.ll) ? p.ll : ['', ''],
    lyricsDisplay: p.ld || 'solfege',
    intent: p.in_ || '',
    updatedAt: new Date().toISOString(),
  };
}

export async function createShareUrl(
  song: SongProject,
  mode: 'listen' | 'edit' = 'listen'
): Promise<string> {
  const json = JSON.stringify(packSong(song));
  const rawBytes = new TextEncoder().encode(json);
  const compressed = await deflateBytes(rawBytes);

  // Prefix 'z.' for deflate-raw compressed, 'j.' for plain UTF-8 JSON
  const token = compressed
    ? `z.${bytesToBase64Url(compressed)}`
    : `j.${bytesToBase64Url(rawBytes)}`;

  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('share', token);
  if (mode === 'edit') {
    url.searchParams.set('mode', 'edit');
  }
  return url.toString();
}

export async function parseShareFromLocation(): Promise<{
  song: SongProject;
  mode: 'listen' | 'edit';
} | null> {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('share');
  if (!token) return null;

  const mode: 'listen' | 'edit' = params.get('mode') === 'edit' ? 'edit' : 'listen';

  try {
    let jsonStr = '';
    if (token.startsWith('z.')) {
      const bytes = base64UrlToBytes(token.slice(2));
      const inflated = await inflateBytes(bytes);
      if (!inflated) return null;
      jsonStr = new TextDecoder().decode(inflated);
    } else if (token.startsWith('j.')) {
      const bytes = base64UrlToBytes(token.slice(2));
      jsonStr = new TextDecoder().decode(bytes);
    } else {
      const bytes = base64UrlToBytes(token);
      jsonStr = new TextDecoder().decode(bytes);
    }
    const payload = JSON.parse(jsonStr) as CompactPayload;
    if (!payload || payload.v !== 1 || !Array.isArray(payload.m)) return null;
    return { song: unpackSong(payload), mode };
  } catch {
    return null;
  }
}
