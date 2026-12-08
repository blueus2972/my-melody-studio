/**
 * Vercel Serverless API for Live Auto-Updating Padlet Share Links (/api/songs)
 *
 * Works zero-dependency with Vercel Marketplace Upstash Redis / Vercel KV:
 *   Set KV_REST_API_URL & KV_REST_API_TOKEN (or UPSTASH_REDIS_REST_URL & UPSTASH_REDIS_REST_TOKEN)
 *   in Vercel Project -> Storage -> Connect Upstash Redis (free tier).
 *
 * When connected:
 *   - POST /api/songs saves/updates a song under a short stable ID (?song=<id>)
 *   - Editing the song later automatically updates the SAME Padlet link in place!
 * When not configured:
 *   - Returns { ok: false, live: false } so the frontend cleanly falls back to URL snapshot sharing.
 */

interface ReqLike {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (data: unknown) => void;
  setHeader: (k: string, v: string) => void;
}

function getRedisCreds(): { url: string; token: string } | null {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ''), token };
}

async function redisCommand(creds: { url: string; token: string }, args: string[]): Promise<unknown> {
  const res = await fetch(creds.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${creds.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
  const data = (await res.json()) as { result?: unknown };
  return data.result;
}

function randomId(len = 8): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < len; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export default async function handler(req: ReqLike, res: ResLike) {
  res.setHeader('Cache-Control', 'no-store');
  const creds = getRedisCreds();

  if (req.method === 'GET') {
    const rawId = req.query?.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;

    // Health / capability probe: GET /api/songs?ping=1
    if (req.query?.ping) {
      return res.status(200).json({ ok: true, live: Boolean(creds) });
    }

    if (!creds) {
      return res.status(200).json({ ok: false, live: false, error: 'Live storage not configured' });
    }
    if (!id || !/^[a-z0-9_-]{4,24}$/i.test(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid song id' });
    }

    try {
      const raw = await redisCommand(creds, ['GET', `melody_song:${id}`]);
      if (typeof raw !== 'string') {
        return res.status(404).json({ ok: false, error: '공유된 곡을 찾을 수 없어요.' });
      }
      const record = JSON.parse(raw) as { song: Record<string, unknown>; updatedAt: string };
      // Never leak editToken to viewers
      const safeSong = { ...record.song };
      delete safeSong.liveEditToken;
      return res.status(200).json({ ok: true, live: true, song: safeSong, updatedAt: record.updatedAt });
    } catch {
      return res.status(500).json({ ok: false, error: '곡을 불러오는 중 오류가 발생했어요.' });
    }
  }

  if (req.method === 'POST') {
    if (!creds) {
      return res.status(200).json({ ok: false, live: false });
    }

    try {
      const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
        id?: string;
        editToken?: string;
        song?: Record<string, unknown>;
      };
      if (!body || !body.song || typeof body.song !== 'object') {
        return res.status(400).json({ ok: false, error: 'Invalid payload' });
      }

      let id = body.id && /^[a-z0-9_-]{4,24}$/i.test(body.id) ? body.id : randomId(8);
      let editToken = body.editToken && body.editToken.length >= 8 ? body.editToken : randomId(16);

      // If updating an existing ID, verify editToken matches (or mint a fresh ID if mismatched)
      if (body.id) {
        const existingRaw = await redisCommand(creds, ['GET', `melody_song:${id}`]);
        if (typeof existingRaw === 'string') {
          const existing = JSON.parse(existingRaw) as { editToken?: string };
          if (existing.editToken && existing.editToken !== editToken) {
            id = randomId(8);
            editToken = randomId(16);
          }
        }
      }

      const cleanSong = { ...body.song };
      delete cleanSong.liveEditToken;
      const record = {
        id,
        editToken,
        song: cleanSong,
        updatedAt: new Date().toISOString(),
      };
      const serialized = JSON.stringify(record);
      if (serialized.length > 120000) {
        return res.status(413).json({ ok: false, error: 'Song data too large' });
      }

      // Store with 365-day TTL
      await redisCommand(creds, ['SET', `melody_song:${id}`, serialized, 'EX', String(60 * 60 * 24 * 365)]);
      return res.status(200).json({ ok: true, live: true, id, editToken, updatedAt: record.updatedAt });
    } catch {
      return res.status(500).json({ ok: false, live: false, error: 'Failed to save song' });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
