// Shared server-side song link resolver, parser, and chord transposer

const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const CHROMATIC_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const NOTE_TO_INDEX = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4,
  F: 5, 'E#': 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8,
  A: 9, 'A#': 10, Bb: 10, B: 11, H: 11, Cb: 11
};
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

const HOMOGLYPHS = {
  'a': 'а', 'c': 'с', 'e': 'е', 'o': 'о', 'p': 'р', 'x': 'х', 'y': 'у',
  'A': 'А', 'B': 'В', 'C': 'С', 'E': 'Е', 'H': 'Н', 'K': 'К', 'M': 'М', 'O': 'О', 'P': 'Р', 'T': 'Т', 'X': 'Х'
};

export function normalizeKeyToken(raw) {
  if (!raw) return null;
  const cleaned = String(raw).trim().replace(/\/B$/i, '');
  const m = cleaned.match(/^([A-Ha-h][#b]?)(m?)$/);
  if (!m) return null;
  let root = m[1][0].toUpperCase() + (m[1][1] || '');
  if (root === 'B') root = 'H';
  return root + (m[2] ? 'm' : '');
}

function keyToSemitone(key) {
  const m = String(key || 'C').trim().match(/^([A-Ha-h][#b]?)/);
  if (!m) return 0;
  const root = m[1][0].toUpperCase() + (m[1][1] || '');
  return NOTE_TO_INDEX[root] ?? 0;
}

function transposeNote(note, semitones, useFlats, useH) {
  const root = note[0].toUpperCase() + (note[1] || '');
  const idx = NOTE_TO_INDEX[root];
  if (idx === undefined) return note;
  const next = ((idx + semitones) % 12 + 12) % 12;
  let out = useFlats ? CHROMATIC_FLAT[next] : CHROMATIC_SHARP[next];
  if (useH && out === 'B') out = 'H';
  return out;
}

const CHORD_TOKEN_RE = /^([A-Ha-h][#b]?)((?:maj|min|m|dim|aug|sus|add|M|[0-9#b+()\-])*)(?:\/([A-Ha-h][#b]?))?$/;

function splitChordPunctuation(token) {
  const leadMatch = token.match(/^[|:()[\],.;/]+/);
  const lead = leadMatch ? leadMatch[0] : '';
  const rest = token.slice(lead.length);
  const trailMatch = rest.match(/[|:()[\],.;/]+$/);
  const trail = trailMatch ? trailMatch[0] : '';
  const core = trail ? rest.slice(0, -trail.length) : rest;
  return { lead, core, trail };
}

function isChordToken(tok) {
  const { core } = splitChordPunctuation(tok);
  return Boolean(core && CHORD_TOKEN_RE.test(core));
}

function isSectionHeader(line) {
  const t = line.trim().replace(/^\[|\]$/g, '');
  return /^(интро|вступление|куплет|пред\s*припев|предприпев|припев|бридж|мостик|запев|проигрыш|вставка|концовка|финал|intro|verse|pre[-\s]?chorus|chorus|bridge|interlude|instr|outro|coda|strofa|refren|punte|tag|ending)(\s*\d*.*)?[:.]?$/i.test(t);
}

function isChordLine(line) {
  const t = line.trim();
  if (!t || isSectionHeader(t)) return false;
  const tokens = t.split(/\s+/).filter((x) => !/^([|/:x0-9\-•.()[\]]+)$/i.test(x));
  if (!tokens.length) return false;
  const chords = tokens.filter(isChordToken).length;
  return chords / tokens.length >= 0.65;
}

function expandTabs(line, tabWidth = 4) {
  if (!line.includes('\t')) return line;
  let out = '';
  for (const ch of line) {
    if (ch === '\t') {
      out += ' '.repeat(tabWidth - (out.length % tabWidth));
    } else {
      out += ch;
    }
  }
  return out;
}

function transposeChordLinePreserveCols(line, diff, useFlats, useH) {
  const normalized = expandTabs(line);
  if (diff === 0) return normalized;
  const tokenRe = /\S+/g;
  let match;
  let result = '';
  while ((match = tokenRe.exec(normalized)) !== null) {
    const startCol = match.index;
    const { lead, core, trail } = splitChordPunctuation(match[0]);
    const transposedCore = core && CHORD_TOKEN_RE.test(core)
      ? core.replace(/^([A-Ha-h][#b]?)([^/]*)(?:\/([A-Ha-h][#b]?))?$/, (_, root, suffix, bass) =>
          transposeNote(root, diff, useFlats, useH) + (suffix || '') + (bass ? '/' + transposeNote(bass, diff, useFlats, useH) : '')
        )
      : core;
    const nextToken = lead + transposedCore + trail;
    if (result.length === 0) {
      result = ' '.repeat(startCol) + nextToken;
    } else {
      const pad = startCol - result.length;
      result += ' '.repeat(pad >= 1 ? pad : 1) + nextToken;
    }
  }
  return result;
}

export function transposeContent(rawContent, fromKey, toKey) {
  const diff = ((keyToSemitone(toKey) - keyToSemitone(fromKey)) % 12 + 12) % 12;
  if (diff === 0) return rawContent;
  const useFlats = FLAT_KEYS.has(toKey);
  const useH = !useFlats;
  return rawContent
    .split(/\r?\n/)
    .map((line) => (isChordLine(line) ? transposeChordLinePreserveCols(line, diff, useFlats, useH) : expandTabs(line)))
    .join('\n');
}

function decodeHtml(str) {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)));
}

function normalizeCyrillicHomoglyphs(text) {
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (isChordLine(line) || !/[а-яёА-ЯЁ]/.test(line)) return line;
      return line.replace(/[aceopxyABCEHKMOPTX]/g, (ch) => HOMOGLYPHS[ch] || ch);
    })
    .join('\n');
}

const ALLOWED_HOSTS = new Set([
  'share.google',
  'holychords.pro',
  'www.holychords.pro',
  'resursecrestine.ro',
  'www.resursecrestine.ro',
  'scribd.com',
  'www.scribd.com',
  'ru.scribd.com',
  'amdm.ru',
  'www.amdm.ru',
  'mychords.net',
  'www.mychords.net',
  'ultimate-guitar.com',
  'tabs.ultimate-guitar.com'
]);

const MAX_HTML_BYTES = 2 * 1024 * 1024; // 2 MB cap
const FETCH_TIMEOUT_MS = 8000;

function assertSafeUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Некорректный формат ссылки.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Разрешены только http/https ссылки.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.includes(':')
  ) {
    throw new Error('Доступ к локальным/внутренним адресам запрещён.');
  }
  if (!ALLOWED_HOSTS.has(host)) {
    throw new Error(`Домен ${host} пока не в списке поддерживаемых. Используйте ручной ввод.`);
  }
  return parsed;
}

export async function parseSongFromUrl(inputUrl, requestedKey = null) {
  const cleanUrl = String(inputUrl || '').trim();
  if (cleanUrl.length > 1000) {
    throw new Error('Слишком длинная ссылка.');
  }
  assertSafeUrl(cleanUrl);

  const hashMatch = cleanUrl.match(/#([A-Ha-h][#b]?m?)$/);
  const urlHashKey = hashMatch ? normalizeKeyToken(hashMatch[1]) : null;

  let currentUrl = cleanUrl;
  let resp;
  const MAX_REDIRECTS = 3;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    assertSafeUrl(currentUrl);
    resp = await fetch(currentUrl, {
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ru-RU,ru;q=0.9,ro;q=0.8,en;q=0.7'
      }
    });
    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc) break;
      currentUrl = new URL(loc, currentUrl).toString();
      if (hop === MAX_REDIRECTS) {
        throw new Error('Слишком много перенаправлений.');
      }
      continue;
    }
    break;
  }

  const finalUrl = currentUrl;
  assertSafeUrl(finalUrl);

  if (!resp.ok) {
    throw new Error(`Сайт ${new URL(finalUrl).hostname} вернул HTTP ${resp.status}. Используйте ручную вставку текста.`);
  }

  const contentLength = Number(resp.headers.get('content-length') || '0');
  if (contentLength > MAX_HTML_BYTES) {
    throw new Error('Страница слишком большая (> 2 МБ).');
  }

  const html = (await resp.text()).slice(0, MAX_HTML_BYTES);
  const host = new URL(finalUrl).hostname.toLowerCase();

  let title = '';
  let artist = '';
  let originalKey = 'C';
  let rawContent = '';

  if (host.includes('resursecrestine.ro')) {
    const titleM = html.match(/songName:\s*"([^"]+)"/) || html.match(/<title>\s*([^<]+?)\s*-\s*Resurse/i);
    if (titleM) title = JSON.parse(`"${titleM[1]}"`.replace(/""/g, '"'));
    const contentM = html.match(/songContent:\s*"((?:\\.|[^"\\])*)"/);
    if (contentM) {
      rawContent = JSON.parse(`"${contentM[1]}"`).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    }
    const artistM = html.match(/class="brownLink"[^>]*>\s*([^<]+?)\s*<\/a>/i);
    if (artistM) artist = decodeHtml(artistM[1].trim());
  } else if (host.includes('holychords.pro')) {
    const h2M = html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
    if (h2M) {
      let cleanTitle = decodeHtml(h2M[1].replace(/<span[^>]*class="[^"]*(?:d-none|hidden|copy)[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '').replace(/<[^>]+>/g, '\n'));
      cleanTitle = cleanTitle
        .split(/\r?\n/)[0]
        .replace(/мы\s+запрещаем[\s\S]*/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      title = cleanTitle;
    }
    const h5M = html.match(/<h5[^>]*>([\s\S]*?)<\/h5>/i);
    if (h5M) {
      const linkTextM = h5M[1].match(/<a[^>]*>([\s\S]*?)<\/a>/i);
      const rawArtist = linkTextM ? linkTextM[1] : h5M[1];
      artist = decodeHtml(rawArtist.replace(/<[^>]+>/g, ' '))
        .replace(/.*>/, '')
        .replace(/мы\s+запрещаем[\s\S]*/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    }
    const selM =
      html.match(/<pre[^>]*id="music_text"[^>]*>([\s\S]*?)<\/pre>/i) ||
      html.match(/<pre[^>]*class="[^"]*text[^"]*"[^>]*>([\s\S]*?)<\/pre>/i);
    if (selM) {
      let block = selM[1]
        // Replace data-chord spans directly with their chord text
        .replace(/<span[^>]*data-chord="([^"]+)"[^>]*>[\s\S]*?<\/span>/gi, '$1')
        // Preserve line breaks from block tags
        .replace(/<\/div>/gi, '\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '');
      rawContent = decodeHtml(block).replace(/\n{3,}/g, '\n\n').trim();
    }
    // Extract original key from #music_text class="A" or select option
    const preClassM = html.match(/<pre[^>]*id="music_text"[^>]*class="([A-Ha-h][#b]?m?)"/i);
    const origOptM = html.match(/<option[^>]*>\s*([A-Ha-h][#b]?m?)\s*\(Original\)\s*<\/option>/i);
    const selValM = html.match(/<option[^>]*value="([A-Ha-h][#b]?m?)"[^>]*\bselected\b/i);
    const selOptM = html.match(/<option[^>]*\bselected\b[^>]*>\s*([A-Ha-h][#b]?m?)\b/i);
    const detected = preClassM?.[1] || origOptM?.[1] || selValM?.[1] || selOptM?.[1];
    if (detected) originalKey = normalizeKeyToken(detected) || 'C';
  } else {
    const tM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (tM) title = decodeHtml(tM[1].trim());
    const preM = html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
    if (preM) rawContent = decodeHtml(preM[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
  }

  if (!rawContent) {
    throw new Error(`Не удалось автоматически извлечь аккорды со страницы ${host}. Попробуйте вставить текст вручную.`);
  }

  rawContent = normalizeCyrillicHomoglyphs(rawContent);

  // Strip stray anti-copy lines inside raw_content if any
  rawContent = rawContent
    .split(/\r?\n/)
    .filter((line) => !/мы\s+запрещаем.*копировать/i.test(line))
    .join('\n')
    .trim();

  // Detect original key from first chord if not explicitly found
  let hasExplicitKey = host.includes('holychords.pro') && /Original\)|selected/i.test(html);
  if (!hasExplicitKey && originalKey === 'C') {
    const firstChordLine = rawContent.split(/\r?\n/).find(isChordLine);
    if (firstChordLine) {
      const tok = firstChordLine.trim().split(/\s+/).find(isChordToken);
      if (tok) {
        const cleanRoot = tok.replace(/^[|:()[\]]+/, '').match(/^([A-Ha-h][#b]?m?)/);
        if (cleanRoot) originalKey = normalizeKeyToken(cleanRoot[1]) || 'C';
      }
    }
  }

  const desiredKey = normalizeKeyToken(requestedKey) || urlHashKey || originalKey;
  const transposed = transposeContent(rawContent, originalKey, desiredKey);
  const hasChords = detectHasChords(transposed);

  return {
    title: title || 'Без названия',
    artist: artist || host,
    original_key: originalKey,
    target_key: desiredKey,
    source_url: finalUrl,
    raw_content: transposed,
    has_chords: hasChords,
    language: /[ăâîșțĂÂÎȘȚ]/.test(transposed) ? 'ro' : /[а-яёА-ЯЁ]/.test(transposed) ? 'ru' : 'en'
  };
}

export function detectHasChords(rawContent) {
  return String(rawContent || '').split(/\r?\n/).some(isChordLine);
}

export function parseRawChordText(rawText, requestedKey = null) {
  const cleaned = normalizeCyrillicHomoglyphs(String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim());
  const lines = cleaned.split('\n');
  let title = 'Без названия';
  let bodyStart = 0;

  // Use first non-empty non-chord non-section line as title if short
  for (let i = 0; i < Math.min(lines.length, 4); i++) {
    const t = lines[i].trim();
    if (!t) continue;
    if (!isChordLine(t) && !isSectionHeader(t) && t.length <= 80) {
      title = t;
      bodyStart = i + 1;
    }
    break;
  }

  let body = lines.slice(bodyStart).join('\n').trim() || cleaned;
  let originalKey = 'C';
  const firstChordLine = body.split(/\r?\n/).find(isChordLine);
  if (firstChordLine) {
    const tok = firstChordLine.trim().split(/\s+/).find(isChordToken);
    if (tok) {
      const cleanRoot = tok.replace(/^[|:()[\]]+/, '').match(/^([A-Ha-h][#b]?m?)/);
      if (cleanRoot) originalKey = normalizeKeyToken(cleanRoot[1]) || 'C';
    }
  }

  const desiredKey = normalizeKeyToken(requestedKey) || originalKey;
  const transposed = transposeContent(body, originalKey, desiredKey);

  return {
    title,
    artist: 'Telegram',
    original_key: originalKey,
    target_key: desiredKey,
    source_url: null,
    raw_content: transposed,
    has_chords: detectHasChords(transposed),
    language: /[ăâîșțĂÂÎȘȚ]/.test(transposed) ? 'ro' : /[а-яёА-ЯЁ]/.test(transposed) ? 'ru' : 'en'
  };
}

export function extractUrlAndKey(text) {
  const urlMatch = String(text || '').match(/https?:\/\/\S+/i);
  const url = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : null;
  const rest = url ? String(text).replace(url, ' ').trim() : String(text || '').trim();
  const keyMatch = rest.match(/(?:^|\s)([A-Ha-h][#b]?m?)(?:\s|$|\/[A-Ha-h])/);
  const key = keyMatch ? normalizeKeyToken(keyMatch[1]) : null;
  return { url, key };
}
