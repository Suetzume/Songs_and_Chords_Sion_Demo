// Shared music theory & chord transposition helpers for Songs and Chords Sion

export const CHROMATIC_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const CHROMATIC_FLAT  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const KEY_OPTIONS = [
  'C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'H',
  'Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Hm'
] as const;

const NOTE_TO_INDEX: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4,
  F: 5, 'E#': 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8,
  A: 9, 'A#': 10, Bb: 10, B: 11, H: 11, Cb: 11
};

const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);

export function normalizeKeyToken(raw: string): string {
  const cleaned = raw.trim().replace(/\/B$/i, '');
  const m = cleaned.match(/^([A-Ha-h][#b]?)(m?)$/);
  if (!m) return cleaned || 'C';
  let root = m[1][0].toUpperCase() + (m[1][1] || '');
  if (root === 'B') root = 'H';
  return root + (m[2] ? 'm' : '');
}

export function keyToSemitone(key: string): number {
  const m = key.trim().match(/^([A-Ha-h][#b]?)/);
  if (!m) return 0;
  const root = m[1][0].toUpperCase() + (m[1][1] || '');
  return NOTE_TO_INDEX[root] ?? 0;
}

export function semitoneDiff(fromKey: string, toKey: string): number {
  const a = keyToSemitone(fromKey);
  const b = keyToSemitone(toKey);
  return ((b - a) % 12 + 12) % 12;
}

export function transposeNote(note: string, semitones: number, useFlats = false, useHNotation = true): string {
  const root = note[0].toUpperCase() + (note[1] || '');
  const idx = NOTE_TO_INDEX[root];
  if (idx === undefined) return note;
  const nextIdx = ((idx + semitones) % 12 + 12) % 12;
  let out = useFlats ? CHROMATIC_FLAT[nextIdx] : CHROMATIC_SHARP[nextIdx];
  if (useHNotation && out === 'B') out = 'H';
  return out;
}

const CHORD_TOKEN_REGEX = /^([A-Ha-h][#b]?)((?:maj|min|m|dim|aug|sus|add|M|[0-9#b+()\-])*)(?:\/([A-Ha-h][#b]?))?$/;

function splitChordPunctuation(token: string): { lead: string; core: string; trail: string } {
  const leadMatch = token.match(/^[|:()[\],.;/]+/);
  const lead = leadMatch ? leadMatch[0] : '';
  const rest = token.slice(lead.length);
  const trailMatch = rest.match(/[|:()[\],.;/]+$/);
  const trail = trailMatch ? trailMatch[0] : '';
  const core = trail ? rest.slice(0, -trail.length) : rest;
  return { lead, core, trail };
}

export function isChordToken(token: string): boolean {
  const { core } = splitChordPunctuation(token);
  if (!core) return false;
  return CHORD_TOKEN_REGEX.test(core);
}

export function transposeChord(chord: string, semitones: number, targetKey = 'C'): string {
  if (semitones === 0) return chord;
  const useFlats = FLAT_KEYS.has(targetKey);
  const useH = !useFlats;
  return chord.replace(/^([A-Ha-h][#b]?)([^/]*)(?:\/([A-Ha-h][#b]?))?$/, (_, root, suffix, bass) => {
    const newRoot = transposeNote(root, semitones, useFlats, useH);
    const newBass = bass ? '/' + transposeNote(bass, semitones, useFlats, useH) : '';
    return newRoot + (suffix || '') + newBass;
  });
}

export function expandTabs(line: string, tabWidth = 4): string {
  if (!line.includes('\t')) return line;
  let out = '';
  for (const ch of line) {
    if (ch === '\t') {
      const spaces = tabWidth - (out.length % tabWidth);
      out += ' '.repeat(spaces);
    } else {
      out += ch;
    }
  }
  return out;
}

export function transposeChordLine(line: string, semitones: number, targetKey = 'C'): string {
  const normalized = expandTabs(line);
  if (semitones === 0) return normalized;

  const tokenRe = /\S+/g;
  let match: RegExpExecArray | null;
  let result = '';

  while ((match = tokenRe.exec(normalized)) !== null) {
    const origToken = match[0];
    const startCol = match.index;
    const { lead, core, trail } = splitChordPunctuation(origToken);
    const transposedCore = core && CHORD_TOKEN_REGEX.test(core)
      ? transposeChord(core, semitones, targetKey)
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

export function isChordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (isSectionHeader(trimmed)) return false;
  const tokens = trimmed.split(/\s+/).filter((t) => !/^([|/:x0-9\-•.()[\]]+)$/i.test(t));
  if (tokens.length === 0) return false;
  const chordCount = tokens.filter((t) => isChordToken(t)).length;
  return chordCount / tokens.length >= 0.65;
}

export function isSectionHeader(line: string): boolean {
  const t = line.trim().replace(/^\[|\]$/g, '');
  return /^(интро|вступление|куплет|пред\s*припев|предприпев|припев|бридж|мостик|запев|проигрыш|вставка|концовка|финал|intro|verse|pre[-\s]?chorus|chorus|bridge|interlude|instr|outro|coda|strofa|refren|punte|tag|ending)(\s*\d*.*)?[:.]?$/i.test(t);
}

export type SectionKind = 'intro' | 'verse' | 'prechorus' | 'chorus' | 'bridge' | 'other';

export function detectSectionKind(header: string): SectionKind {
  const h = header.toLowerCase();
  if (/пред|pre[-\s]?chorus|pre\b/.test(h)) return 'prechorus';
  if (/припев|refren|chorus/.test(h)) return 'chorus';
  if (/бридж|мостик|bridge|punte|coda|вставка/.test(h)) return 'bridge';
  if (/интро|вступление|проигрыш|запев|концовка|intro|interlude|instr|outro/.test(h)) return 'intro';
  if (/куплет|strofa|verse/.test(h)) return 'verse';
  return 'other';
}

export function fitChordLineToLyric(chordLine: string, lyricLine: string): string {
  const c = expandTabs(chordLine).trimEnd();
  const l = expandTabs(lyricLine).trimEnd();
  const lLen = l.length;
  if (lLen === 0 || c.length <= lLen) return c;

  const tokens: Array<{ tok: string; start: number }> = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(c)) !== null) {
    tokens.push({ tok: m[0], start: m.index });
  }
  if (tokens.length === 0) return c;

  const last = tokens[tokens.length - 1];
  const lastEnd = last.start + last.tok.length;
  if (lastEnd <= lLen) return c;

  const minWidth = tokens.reduce((acc, t, idx) => acc + t.tok.length + (idx > 0 ? 1 : 0), 0);
  const targetEnd = Math.max(lLen, minWidth);

  const scale = last.start > 0 && lastEnd > targetEnd
    ? (targetEnd - last.tok.length) / last.start
    : 1;

  let out = '';
  for (const { tok, start } of tokens) {
    const desired = Math.max(0, Math.round(start * scale));
    if (out.length === 0) {
      out = ' '.repeat(desired) + tok;
    } else {
      const pad = desired - out.length;
      out += ' '.repeat(pad >= 1 ? pad : 1) + tok;
    }
  }
  return out;
}

export interface ChordLyricSegment {
  chord: string;
  lyric: string;
}

export function buildChordLyricSegments(chordLine: string, lyricLine: string): ChordLyricSegment[] {
  const chord = fitChordLineToLyric(chordLine, lyricLine);
  const lyric = expandTabs(lyricLine).trimEnd();
  const maxLen = Math.max(chord.length, lyric.length);
  const cPad = chord.padEnd(maxLen, ' ');
  const lPad = lyric.padEnd(maxLen, ' ');

  const chordRanges: Array<[number, number]> = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chord)) !== null) {
    chordRanges.push([m.index, m.index + m[0].length]);
  }
  const insideChord = (pos: number) => chordRanges.some(([s, e]) => pos > s && pos < e);

  const cuts: number[] = [0];
  for (let i = 1; i < maxLen; i++) {
    const isLyricBoundary = lPad[i - 1] === ' ' && lPad[i] !== ' ';
    const isChordBoundary = cPad[i - 1] === ' ' && cPad[i] !== ' ';
    if ((isLyricBoundary && !insideChord(i)) || (isChordBoundary && lPad[i - 1] === ' ')) {
      if (cuts[cuts.length - 1] !== i) cuts.push(i);
    }
  }
  cuts.push(maxLen);

  const segs: ChordLyricSegment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const s = cuts[i];
    const e = cuts[i + 1];
    segs.push({
      chord: cPad.slice(s, e),
      lyric: lPad.slice(s, e)
    });
  }
  return segs;
}

export function transposeContent(rawContent: string, fromKey: string, toKey: string): string {
  const diff = semitoneDiff(fromKey, toKey);
  return rawContent
    .split(/\r?\n/)
    .map((line) => (isChordLine(line) ? transposeChordLine(line, diff, toKey) : expandTabs(line)))
    .join('\n');
}

export function extractChordsOnlyContent(rawContent: string, fromKey: string, toKey: string): string {
  const transposed = transposeContent(rawContent, fromKey, toKey);
  const lines = transposed.split(/\r?\n/);
  const result: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (result.length > 0 && result[result.length - 1] !== '') result.push('');
      continue;
    }
    if (isSectionHeader(trimmed)) {
      result.push(trimmed);
      continue;
    }
    if (isChordLine(trimmed)) {
      result.push(trimmed.replace(/\s+/g, '  '));
    }
  }
  return result.join('\n').trim();
}

export function extractLyricsOnlyContent(rawContent: string): string {
  return rawContent
    .split(/\r?\n/)
    .filter((line) => !isChordLine(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function getCapoSuggestions(targetKey: string): Array<{ capo: number; shapeKey: string }> {
  const targetIdx = keyToSemitone(targetKey);
  const isMinor = targetKey.endsWith('m');
  const easyMajor = [0, 2, 4, 7, 9]; // C, D, E, G, A
  const easyMinor = [2, 4, 9];       // Dm, Em, Am
  const easySet = isMinor ? easyMinor : easyMajor;
  const out: Array<{ capo: number; shapeKey: string }> = [];

  for (let capo = 1; capo <= 9; capo++) {
    const shapeIdx = ((targetIdx - capo) % 12 + 12) % 12;
    if (easySet.includes(shapeIdx)) {
      const shapeKey = CHROMATIC_SHARP[shapeIdx] + (isMinor ? 'm' : '');
      out.push({ capo, shapeKey: shapeKey === 'B' ? 'H' : shapeKey });
    }
  }
  return out;
}

export function parseKeyFromText(input: string): { url: string | null; key: string | null } {
  const urlMatch = input.match(/https?:\/\/\S+/i);
  const url = urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : null;
  const withoutUrl = url ? input.replace(url, ' ').trim() : input.trim();
  const keyMatch = withoutUrl.match(/(?:^|\s)([A-Ha-h][#b]?m?)(?:\s|$|\/[A-Ha-h])/);
  const key = keyMatch ? normalizeKeyToken(keyMatch[1]) : null;
  return { url, key };
}
