import { createClient } from '@supabase/supabase-js';
import { parseSongFromUrl } from './_songParser.js';

// Best-effort per-instance sliding window rate limit (15 requests / minute per IP).
// For multi-instance production limits, pair with Vercel WAF / Upstash Redis.
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 15;
const ipHits = new Map();

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) return xff.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(ip) {
  const now = Date.now();
  const prev = (ipHits.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQ) {
    ipHits.set(ip, prev);
    return true;
  }
  prev.push(now);
  ipHits.set(ip, prev);
  if (ipHits.size > 500) {
    for (const [key, list] of ipHits) {
      if (list.every((ts) => now - ts >= RATE_WINDOW_MS)) ipHits.delete(key);
    }
  }
  return false;
}

async function verifyBearerToken(req) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) return { ok: true, skipped: true };

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return { ok: false, reason: 'missing_bearer' };
  const token = authHeader.slice(7).trim();
  if (!token) return { ok: false, reason: 'empty_bearer' };

  const sb = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return { ok: false, reason: 'invalid_token' };
  return { ok: true, userId: data.user.id };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = getClientIp(req);
  if (isRateLimited(ip)) {
    console.warn(`[SECURITY] parse-song rate limit exceeded ip=${ip}`);
    return res.status(429).json({ error: 'Слишком много запросов. Повторите через минуту.' });
  }

  const auth = await verifyBearerToken(req);
  if (!auth.ok) {
    console.warn(`[SECURITY] parse-song unauthorized ip=${ip} reason=${auth.reason}`);
    return res.status(401).json({ error: 'Требуется авторизация.' });
  }

  try {
    const { url, targetKey } = req.body || {};
    if (typeof url !== 'string' || !url.trim() || url.length > 1000) {
      return res.status(400).json({ error: 'Передайте корректное поле url (до 1000 символов)' });
    }
    const safeKey = typeof targetKey === 'string' ? targetKey.slice(0, 8) : null;
    const song = await parseSongFromUrl(url.trim(), safeKey || null);
    return res.status(200).json({ ok: true, song });
  } catch (err) {
    return res.status(422).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Ошибка при разборе ссылки'
    });
  }
}
