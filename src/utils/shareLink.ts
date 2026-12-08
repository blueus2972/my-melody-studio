import { makeNoteId } from '../data/musicConstants';
import {
  AccompanimentId,
  InstrumentId,
  KeySignatureId,
  LyricsDisplayMode,
  Measure,
  Meter,
  NoteItem,
  SongProject,
} from '../types/music';

/**
 * Dual-mode Share Engine for Classroom / Padlet:
 * 1) LIVE CLOUD MODE (?song=<shortId>): When Vercel KV / Upstash Redis is connected to /api/songs,
 *    edits automatically sync to the SAME Padlet URL so students NEVER need to re-post links!
 * 2) ZERO-BACKEND SNAPSHOT MODE (?share=z.<deflate>): Always works anywhere with zero setup.
 */

interface CompactPayload {
  v: 1;
  t: string;
  si: string;
  sn: string;
  k: KeySignatureId;
  mt: Meter;
  mc: number;
  b: number;
  i: InstrumentId;
  a: AccompanimentId;
  r: 0 | 1;
  in_: string;
  ll: string[];
  ld: LyricsDisplayMode;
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
  const safeCount = Math.max(4, Math.min(32, Math.round((p.mc || 8) / 4) * 4));
  const measures: Measure[] = p.m.map(([req, notes], idx) => ({
    isRequiredRhythm: req === 1,
    requiredLabel: req === 1 ? `필수 리듬 ${(idx % 4) + 1}` : undefined,
    notes: notes.map(([ticks, kind, ...pitches]): NoteItem => {
      if (kind === 2) return { id: makeNoteId(), pitches: [], ticks, isPlaceholder: true };
      if (kind === 1) return { id: makeNoteId(), pitches: [], ticks, isRest: true };
      return { id: makeNoteId(), pitches, ticks };
    }),
  }));

  while (measures.length < safeCount) {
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
    measureCount: safeCount,
    bpm: p.b || 92,
    instrument: p.i || 'xylophone',
    accompaniment: p.a || 'none',
    requireRhythmRule: p.r === 1,
    measures,
    lyricsLines: Array.isArray(p.ll) ? p.ll : Array(safeCount / 4).fill(''),
    lyricsDisplay: p.ld || 'solfege',
    intent: p.in_ || '',
    updatedAt: new Date().toISOString(),
  };
}

export interface LiveSyncResult {
  live: boolean;
  id?: string;
  editToken?: string;
}

/**
 * Attempts to save/update the song to Vercel Serverless Live API (/api/songs).
 * Fails silently with { live: false } when no cloud KV/Redis is configured.
 */
export async function syncLiveSong(song: SongProject): Promise<LiveSyncResult> {
  try {
    const res = await fetch('/api/songs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: song.liveShareId,
        editToken: song.liveEditToken,
        song,
      }),
    });
    if (!res.ok) return { live: false };
    const data = (await res.json()) as { ok?: boolean; live?: boolean; id?: string; editToken?: string };
    if (data.ok && data.live && data.id) {
      return { live: true, id: data.id, editToken: data.editToken };
    }
    return { live: false };
  } catch {
    return { live: false };
  }
}

export function buildLiveShareUrl(id: string, mode: 'listen' | 'edit' = 'listen'): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('song', id);
  if (mode === 'edit') url.searchParams.set('mode', 'edit');
  return url.toString();
}

export async function createSnapshotShareUrl(
  song: SongProject,
  mode: 'listen' | 'edit' = 'listen'
): Promise<string> {
  const json = JSON.stringify(packSong(song));
  const rawBytes = new TextEncoder().encode(json);
  const compressed = await deflateBytes(rawBytes);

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

/**
 * Smart share creator: uses Live Auto-Updating URL (?song=<id>) if cloud storage is enabled,
 * otherwise falls back seamlessly to compressed Snapshot URL (?share=z...).
 */
export async function createSmartShareUrl(
  song: SongProject,
  mode: 'listen' | 'edit' = 'listen'
): Promise<{ url: string; isLive: boolean; id?: string; editToken?: string }> {
  const liveRes = await syncLiveSong(song);
  if (liveRes.live && liveRes.id) {
    return {
      url: buildLiveShareUrl(liveRes.id, mode),
      isLive: true,
      id: liveRes.id,
      editToken: liveRes.editToken,
    };
  }
  const url = await createSnapshotShareUrl(song, mode);
  return { url, isLive: false };
}

export async function parseShareFromLocation(): Promise<{
  song: SongProject;
  mode: 'listen' | 'edit';
  isLive: boolean;
} | null> {
  const params = new URLSearchParams(window.location.search);
  const mode: 'listen' | 'edit' = params.get('mode') === 'edit' ? 'edit' : 'listen';

  // 1) Live cloud share link (?song=<id>)
  const liveId = params.get('song');
  if (liveId) {
    try {
      const res = await fetch(`/api/songs?id=${encodeURIComponent(liveId)}`);
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; song?: SongProject };
        if (data.ok && data.song && Array.isArray(data.song.measures)) {
          return { song: data.song, mode, isLive: true };
        }
      }
    } catch {
      // fall through
    }
    return null;
  }

  // 2) Zero-backend compressed snapshot link (?share=z....)
  const token = params.get('share');
  if (!token) return null;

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
    return { song: unpackSong(payload), mode, isLive: false };
  } catch {
    return null;
  }
}
