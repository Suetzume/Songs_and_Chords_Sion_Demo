import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  detectHasChords,
  extractUrlAndKey,
  normalizeKeyToken,
  parseRawChordText,
  parseSongFromUrl
} from './_songParser.js';

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function verifyWebhookSecret(received, expected) {
  // Fail closed: require TELEGRAM_WEBHOOK_SECRET to be configured
  if (!expected) return false;
  if (!received || typeof received !== 'string') return false;
  const a = Buffer.from(received, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function sendTelegramMessage(token, chatId, text, replyToId = null) {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(replyToId ? { reply_to_message_id: replyToId } : {})
    })
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET || '';
  const receivedSecret = req.headers['x-telegram-bot-api-secret-token'];
  if (!webhookSecret) {
    console.warn('[SECURITY] telegram-webhook rejected: TELEGRAM_WEBHOOK_SECRET is not configured');
    return res.status(500).json({ error: 'Webhook secret not configured' });
  }
  if (!verifyWebhookSecret(receivedSecret, webhookSecret)) {
    console.warn('[SECURITY] telegram-webhook rejected: invalid secret token');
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
  const allowedChats = (process.env.TELEGRAM_ALLOWED_CHAT_ID || '')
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
  const chatIdStr = String(chatId || '');
  const chatType = message.chat?.type || 'private';
  const userId = String(message.from?.id || '');
  const text = String(message.text || message.caption || '').trim().slice(0, 15000);
  const isGroup = chatType === 'group' || chatType === 'supergroup';

  // Fail closed if neither allowedIds nor allowedChats are configured
  const hasAllowlist = allowedIds.length > 0 || allowedChats.length > 0;
  const isAllowedUser = hasAllowlist && allowedIds.includes(userId);
  const isAllowedChat = hasAllowlist && allowedChats.includes(chatIdStr);

  if (!isAllowedUser && !isAllowedChat) {
    console.warn(`[SECURITY] telegram-webhook denied userId=${userId} chatId=${chatIdStr} allowlistConfigured=${hasAllowlist}`);
    if (!isGroup) {
      await sendTelegramMessage(botToken, chatId, '⛔ Нет доступа к этому боту.');
    }
    return res.status(200).json({ ok: true, denied: true });
  }

  if (/^\/(start|help)(@\S+)?(\s|$)/i.test(text)) {
    await sendTelegramMessage(
      botToken,
      chatId,
      '🎵 <b>Songs and Chords Sion</b>\n\n' +
        '<b>1. По ссылке (в личке):</b>\n' +
        '<code>https://www.resursecrestine.ro/acorduri/306340/yahweh-se-manifesta Am</code>\n\n' +
        '<b>2. В группе через /copy (ответом на сообщение):</b>\n' +
        'Ответь <code>/copy</code> или <code>/copy D</code> на сообщение со ссылкой или текстом с аккордами — песня сразу попадёт на сайт!\n\n' +
        '<b>3. Текстом с аккордами:</b>\n' +
        'Просто отправь текст с аккордами (первая строка — название).\n\n' +
        '<i>Примечание: HolyChords блокирует ботам загрузку аккордов (отдаёт только слова). Для HolyChords просто скопируй текст с аккордами и отправь сюда — я сохраню всё с аккордами и транспонирую!</i>',
      message.message_id
    );
    return res.status(200).json({ ok: true });
  }

  // Handle /copy command (typically as a reply in group or private chat)
  const copyMatch = text.match(/^\/copy(?:@\S+)?(?:\s+([A-Ha-h][#b]?m?))?\s*$/i);
  let targetText = text;
  let explicitKey = null;

  if (copyMatch) {
    explicitKey = copyMatch[1] ? normalizeKeyToken(copyMatch[1]) : null;
    const replied = message.reply_to_message;
    if (!replied || !(replied.text || replied.caption)) {
      await sendTelegramMessage(
        botToken,
        chatId,
        'Ответь командой <code>/copy</code> (или <code>/copy A</code>) на сообщение со ссылкой или текстом песни.',
        message.message_id
      );
      return res.status(200).json({ ok: true });
    }
    targetText = String(replied.text || replied.caption).trim().slice(0, 15000);
  } else if (isGroup) {
    // In groups ignore regular chat messages (only react to /copy or /help)
    return res.status(200).json({ ok: true, ignored: true });
  }

  const { url, key: textKey } = extractUrlAndKey(targetText);
  const hasInlineChords = targetText.includes('\n') && detectHasChords(targetText);
  const desiredKey = explicitKey || (hasInlineChords ? null : textKey);

  try {
    let parsed;
    if (hasInlineChords) {
      // User pasted lyrics + chords directly (even if HolyChords appended a source URL footer)
      const cleaned = targetText
        .replace(/\n*_{5,}[\s\S]*$/m, '')
        .replace(/\n*Ссылка на песню:.*$/gim, '')
        .trim();
      parsed = parseRawChordText(cleaned, desiredKey);
      if (url) parsed.source_url = url;
    } else if (url) {
      parsed = await parseSongFromUrl(url, desiredKey);
    } else if (targetText.includes('\n') && targetText.length >= 20) {
      parsed = parseRawChordText(targetText, desiredKey);
    } else {
      if (!isGroup) {
        await sendTelegramMessage(
          botToken,
          chatId,
          'Отправь ссылку на песню (например: <code>https://www.resursecrestine.ro/acorduri/306340/yahweh-se-manifesta Am</code>) или полный текст с аккордами.'
        );
      }
      return res.status(200).json({ ok: true });
    }

    const supabase = createClient(supabaseUrl, supabaseKey);
    const hasChords = typeof parsed.has_chords === 'boolean' ? parsed.has_chords : detectHasChords(parsed.raw_content);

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

    const chordWarning =
      !hasChords && parsed.source_url && /holychords\.pro/i.test(parsed.source_url)
        ? '\n\n⚠️ <i>HolyChords блокирует ботам загрузку аккордов (сохранён только текст). Скопируй песню с аккордами и вставь на сайте через «Править» или пришли сюда текстом.</i>'
        : !hasChords
          ? '\n\nℹ️ <i>В сообщении не найдены аккорды — сохранён только текст.</i>'
          : '';

    await sendTelegramMessage(
      botToken,
      chatId,
      `✅ Добавлено на сайт!\n\n` +
        `<b>${escapeHtml(data.title)}</b>\n` +
        `Тональность: <b>${escapeHtml(data.target_key)}</b>` +
        (parsed.original_key !== parsed.target_key ? ` (из ${escapeHtml(parsed.original_key)})` : '') +
        (parsed.source_url ? `\nИсточник: ${escapeHtml(parsed.source_url)}` : '') +
        `\nhttps://songs-and-chords-sion.vercel.app` +
        chordWarning,
      message.message_id
    );
    return res.status(200).json({ ok: true, id: data.id, hasChords });
  } catch (err) {
    await sendTelegramMessage(
      botToken,
      chatId,
      `⚠️ Не удалось добавить песню: ${escapeHtml(err instanceof Error ? err.message : 'ошибка разбора')}`,
      message.message_id
    );
    return res.status(200).json({ ok: false });
  }
}
