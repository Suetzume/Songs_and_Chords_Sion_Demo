import { describe, expect, it } from 'vitest';
import {
  detectSectionKind,
  extractChordsOnlyContent,
  extractLyricsOnlyContent,
  getCapoSuggestions,
  isChordLine,
  isChordToken,
  isSectionHeader,
  keyToSemitone,
  normalizeKeyToken,
  parseKeyFromText,
  semitoneDiff,
  transposeChord,
  transposeChordLine,
  transposeContent,
  transposeNote
} from './chords';

describe('normalizeKeyToken', () => {
  it('normalizes B to H notation and preserves minor quality', () => {
    expect(normalizeKeyToken('B')).toBe('H');
    expect(normalizeKeyToken('bm')).toBe('Hm');
    expect(normalizeKeyToken('f#m')).toBe('F#m');
  });

  it('strips trailing /B suffix and whitespace', () => {
    expect(normalizeKeyToken('  G/B  ')).toBe('G');
    expect(normalizeKeyToken('am/b')).toBe('Am');
  });

  it('falls back to C for empty input and keeps unknown tokens trimmed', () => {
    expect(normalizeKeyToken('   ')).toBe('C');
    expect(normalizeKeyToken('unknown')).toBe('unknown');
  });
});

describe('keyToSemitone & semitoneDiff', () => {
  it('maps enharmonic equivalents to the same semitone index', () => {
    expect(keyToSemitone('C#')).toBe(keyToSemitone('Db'));
    expect(keyToSemitone('B')).toBe(keyToSemitone('H'));
    expect(keyToSemitone('Eb')).toBe(3);
    expect(keyToSemitone('unknown')).toBe(0);
  });

  it('computes positive wrap-around semitone distance', () => {
    expect(semitoneDiff('C', 'D')).toBe(2);
    expect(semitoneDiff('A', 'C')).toBe(3);
    expect(semitoneDiff('G', 'G')).toBe(0);
    expect(semitoneDiff('H', 'C')).toBe(1);
  });
});

describe('transposeNote', () => {
  it('uses sharp + H notation by default', () => {
    expect(transposeNote('C', 2)).toBe('D');
    expect(transposeNote('A', 2)).toBe('H');
    expect(transposeNote('C', -1)).toBe('H');
  });

  it('uses flat notation without H when requested', () => {
    expect(transposeNote('A', 1, true, false)).toBe('Bb');
    expect(transposeNote('A', 2, true, false)).toBe('B');
    expect(transposeNote('D', -1, true, false)).toBe('Db');
  });

  it('returns original input for unrecognized notes', () => {
    expect(transposeNote('X', 3)).toBe('X');
  });
});

describe('isChordToken & isChordLine', () => {
  it('recognizes standard, extended, and slash chords with punctuation', () => {
    for (const token of ['C', 'Am', 'F#m7', 'Gmaj7', 'Dsus4', 'Cadd9', 'Em/G', 'H7', '|Am|', '(F)']) {
      expect(isChordToken(token)).toBe(true);
    }
  });

  it('rejects lyrics words and empty punctuation', () => {
    for (const token of ['Господь', 'hello', 'припев', '|', '...', '']) {
      expect(isChordToken(token)).toBe(false);
    }
  });

  it('identifies chord lines and rejects section headers and lyrics', () => {
    expect(isChordLine('Am   F   C   G')).toBe(true);
    expect(isChordLine('| Em | C | G | D | x2')).toBe(true);
    expect(isChordLine('Припев:')).toBe(false);
    expect(isChordLine('Велик Господь и славен Он')).toBe(false);
    expect(isChordLine('   ')).toBe(false);
  });
});

describe('transposeChord & transposeChordLine', () => {
  it('transposes chords including slash bass notes', () => {
    expect(transposeChord('C/E', 2, 'D')).toBe('D/F#');
    expect(transposeChord('Am7', 3, 'Cm')).toBe('Cm7');
    expect(transposeChord('G', 0, 'G')).toBe('G');
  });

  it('uses flats when transposing into a flat target key', () => {
    expect(transposeChord('A', 1, 'F')).toBe('Bb');
    expect(transposeChord('Em/G', 1, 'F')).toBe('Fm/Ab');
  });

  it('transposes chord lines while keeping layout separators', () => {
    expect(transposeChordLine('| C | G/H | Am | F |', 2, 'D')).toBe('| D | A/C# | Hm | G |');
  });
});

describe('section headers & kind detection', () => {
  it('recognizes Russian, English, and Romanian section headers', () => {
    expect(isSectionHeader('Куплет 1:')).toBe(true);
    expect(isSectionHeader('[Chorus]')).toBe(true);
    expect(isSectionHeader('Предприпев')).toBe(true);
    expect(isSectionHeader('Strofa 2:')).toBe(true);
    expect(isSectionHeader('Refren')).toBe(true);
    expect(isSectionHeader('Обычная строка текста')).toBe(false);
  });

  it('distinguishes prechorus from chorus and detects other kinds', () => {
    expect(detectSectionKind('Предприпев:')).toBe('prechorus');
    expect(detectSectionKind('Pre-Chorus')).toBe('prechorus');
    expect(detectSectionKind('Припев:')).toBe('chorus');
    expect(detectSectionKind('Refren')).toBe('chorus');
    expect(detectSectionKind('Бридж')).toBe('bridge');
    expect(detectSectionKind('Интро')).toBe('intro');
    expect(detectSectionKind('Куплет 1')).toBe('verse');
    expect(detectSectionKind('Что-то другое')).toBe('other');
  });
});

describe('content helpers', () => {
  const sampleSong = [
    'Куплет 1:',
    'C        G',
    'Славься Бог живой',
    'Am       F',
    'Вечно будь со мной',
    '',
    'Припев:',
    'F        G        C',
    'Слава Тебе вовек'
  ].join('\n');

  it('transposes only chord lines and leaves lyrics untouched', () => {
    const transposed = transposeContent(sampleSong, 'C', 'D');
    expect(transposed).toContain('D        A');
    expect(transposed).toContain('Hm       G');
    expect(transposed).toContain('Славься Бог живой');
    expect(transposed).toContain('Слава Тебе вовек');
  });

  it('extracts chords-only content preserving section headers', () => {
    const chordsOnly = extractChordsOnlyContent(sampleSong, 'C', 'D');
    expect(chordsOnly).toContain('Куплет 1:');
    expect(chordsOnly).toContain('D  A');
    expect(chordsOnly).toContain('Припев:');
    expect(chordsOnly).not.toContain('Славься Бог живой');
  });

  it('extracts lyrics-only content without chord lines', () => {
    const lyricsOnly = extractLyricsOnlyContent(sampleSong);
    expect(lyricsOnly).toContain('Куплет 1:');
    expect(lyricsOnly).toContain('Славься Бог живой');
    expect(lyricsOnly).not.toContain('C        G');
    expect(lyricsOnly).not.toContain('Am       F');
  });
});

describe('getCapoSuggestions', () => {
  it('suggests easy open chord shapes for major and minor keys', () => {
    const fMajor = getCapoSuggestions('F');
    expect(fMajor).toContainEqual({ capo: 1, shapeKey: 'E' });
    expect(fMajor).toContainEqual({ capo: 3, shapeKey: 'D' });
    expect(fMajor).toContainEqual({ capo: 5, shapeKey: 'C' });

    const cmMinor = getCapoSuggestions('Cm');
    expect(cmMinor).toContainEqual({ capo: 3, shapeKey: 'Am' });
    expect(cmMinor).toContainEqual({ capo: 8, shapeKey: 'Em' });
  });
});

describe('parseKeyFromText', () => {
  it('extracts URL and normalized key from Telegram-style input', () => {
    expect(parseKeyFromText('https://holychords.pro/47474 A')).toEqual({
      url: 'https://holychords.pro/47474',
      key: 'A'
    });
    expect(parseKeyFromText('https://holychords.pro/47474, bm')).toEqual({
      url: 'https://holychords.pro/47474',
      key: 'Hm'
    });
  });

  it('handles missing URL or key gracefully', () => {
    expect(parseKeyFromText('https://holychords.pro/47474')).toEqual({
      url: 'https://holychords.pro/47474',
      key: null
    });
    expect(parseKeyFromText('Просто текст без ссылки и тональности')).toEqual({
      url: null,
      key: null
    });
  });
});
