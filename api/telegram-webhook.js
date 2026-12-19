import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { extractUrlAndKey, parseSongFromUrl } from './_songParser.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function verifyWebhookSecret(received, expected) {
  if (!expected) return true;
  if (!received || typeof received !== 'string') return false;
  const a = Buffer.from(received, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function sendTelegramMessage(token, chatId, text) {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true
    })
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET || '';
  const receivedSecret = req.headers['x-telegram-bot-api-secret-token'];
  if (webhookSecret && !verifyWebhookSecret(receivedSecret, webhookSecret)) {
    return res.status(401).json({ error: 'Unauthorized webhook request' });
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;
  const allowedIds = (process.env.TELEGRAM_ALLOWED_USER_ID || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (!botToken || !supabaseUrl || !supabaseKey) {
    return res.status(500).json({ error: 'Server env vars not configured' });
  }

  const message = req.body?.message || req.body?.edited_message;
  if (!message) {
    return res.status(200).json({ ok: true, ignored: true });
  }

  const chatId = message.chat?.id;
  const userId = String(message.from?.id || '');
  const text = String(message.text || '').trim().slice(0, 1200);

  if (allowedIds.length > 0 && !allowedIds.includes(userId)) {
    await sendTelegramMessage(botToken, chatId, '⛔ Нет доступа к этому боту.');
    return res.status(200).json({ ok: true, denied: true });
  }

  if (text === '/start' || text === '/help') {
    await sendTelegramMessage(
      botToken,
      chatId,
      '🎵 <b>Songs and Chords Sion</b>\n\n' +
        'Отправь мне ссылку на песню и (по желанию) нужную тональность:\n' +
        '<code>https://holychords.pro/47474 A</code>\n' +
        '<code>https://share.google/7dXHF2RyGDM0XzKmd D</code>\n\n' +
        'Я сам вытащу аккорды, транспонирую в указанную тональность и сразу добавлю песню на сайт!'
    );
    return res.status(200).json({ ok: true });
  }

  const { url, key } = extractUrlAndKey(text);
  if (!url) {
    await sendTelegramMessage(
      botToken,
      chatId,
      'Отправь ссылку на песню (например: <code>https://holychords.pro/47474 A</code>).'
    );
    return res.status(200).json({ ok: true });
  }

  try {
    const parsed = await parseSongFromUrl(url, key);
    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data, error } = await supabase
      .from('songs')
      .insert({
        title: parsed.title.slice(0, 200),
        artist: String(parsed.artist || '').slice(0, 150),
        original_key: parsed.original_key,
        target_key: parsed.target_key,
        source_url: parsed.source_url,
        source_type: 'telegram',
        language: parsed.language,
        raw_content: parsed.raw_content.slice(0, 50000),
        tags: [parsed.language, 'telegram']
      })
      .select('id, title, target_key')
      .single();

    if (error) throw error;

    await sendTelegramMessage(
      botToken,
      chatId,
      `✅ Добавлено на сайт!\n\n` +
        `<b>${escapeHtml(data.title)}</b>\n` +
        `Тональность: <b>${escapeHtml(data.target_key)}</b>` +
        (parsed.original_key !== parsed.target_key ? ` (из ${escapeHtml(parsed.original_key)})` : '') +
        `\nИсточник: ${escapeHtml(parsed.source_url)}`
    );
    return res.status(200).json({ ok: true, id: data.id });
  } catch (err) {
    await sendTelegramMessage(
      botToken,
      chatId,
      `⚠️ Не удалось добавить песню: ${escapeHtml(err instanceof Error ? err.message : 'ошибка разбора')}`
    );
    return res.status(200).json({ ok: false });
  }
}
