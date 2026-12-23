/* The poster as words, marks and a pen: cleaned, cut into words, and kept in the address bar. Plain text only. */
export const NAMES = ['fountain', 'pencil', 'marker', 'highlighter', 'brush', 'chalk'] as const;
export type Name = (typeof NAMES)[number];
export const KINDS = ['circle', 'underline', 'box', 'strike', 'highlight'] as const;
export type Kind = (typeof KINDS)[number];
/** Words `from` to `to`, both counted from 0. */
export interface Mark { from: number; to: number; type: Kind; passes?: number }
export interface Word { text: string; /** A space before it. */ space: boolean; /** Starts a line. */ line: boolean }
/** `marks` missing: the pen's own poster. */
export interface State { pen: Name; text: string; marks?: Mark[] }

export const FIRST = 'Open until\nthe bread\nruns out.';
export const MOST = 80;
const LINES = 5;

const seg = (granularity: 'grapheme' | 'word') => ('Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity }) : undefined);
const graphemes = seg('grapheme');
const parts = seg('word');
/** What a reader would call letters: an emoji with its skin tone is one. */
export const letters = (s: string) => (graphemes ? Array.from(graphemes.segment(s), (x) => x.segment) : Array.from(s));

/** Cut to the most a poster holds, never through a letter. */
export const crop = (s: string, most = MOST) => {
  const l = letters(s);
  return l.length > most ? l.slice(0, most).join('') : s;
};

/** Tidy enough to type into: no control or direction-override characters. */
export const plain = (s: string) =>
  s.replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\t\u00a0]/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');

/** The finished text: no stray spaces, no empty lines. */
export function clean(s: string): string {
  const lines = plain(crop(s, MOST * 2)).split('\n').map((l) => l.trim().replace(/ +/g, ' ')).filter(Boolean);
  // A sixth line and on join the fifth.
  return crop([...lines.slice(0, LINES - 1), lines.slice(LINES - 1).join(' ')].filter(Boolean).join('\n')).trim();
}

/** The language a script most likely is, so that the browser picks one typeface for all of it. */
const SCRIPTS: [RegExp, string][] = [
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, 'ja'], [/\p{Script=Hangul}/u, 'ko'], [/\p{Script=Han}/u, 'zh'], [/\p{Script=Devanagari}/u, 'hi'],
  [/\p{Script=Arabic}/u, 'ar'], [/\p{Script=Hebrew}/u, 'he'], [/\p{Script=Thai}/u, 'th'],
];
export const tongue = (s: string) => SCRIPTS.find(([r]) => r.test(s))?.[1] ?? 'en';

/** Written without spaces between words. */
const RUNS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const LONG = 20;

function pieces(chunk: string): string[] {
  if (RUNS.test(chunk)) {
    const out: string[] = [];
    for (const s of parts ? Array.from(parts.segment(chunk)) : letters(chunk).map((segment) => ({ segment, isWordLike: true }))) {
      // Punctuation stays with the word it closes; a lone kana ending with the word it bends.
      if (out.length && (!s.isWordLike || (/^\p{Script=Hiragana}{1,2}$/u.test(s.segment) && letters(out[out.length - 1]).length < 5))) out[out.length - 1] += s.segment;
      else out.push(s.segment);
    }
    return out;
  }
  const l = letters(chunk);
  if (l.length <= LONG) return [chunk];
  const n = Math.ceil(l.length / LONG);
  const size = Math.ceil(l.length / n);
  return Array.from({ length: n }, (_, i) => l.slice(i * size, (i + 1) * size).join(''));
}

export const cut = (text: string): Word[] =>
  text.split('\n').flatMap((line) =>
    line.split(' ').filter(Boolean).flatMap((chunk, i) => pieces(chunk).map((t, k): Word => ({ text: t, space: i > 0 && !k, line: !i && !k }))),
  );

/** Marks that fit the words there are, in order, none over another. */
export function fitting(marks: Mark[], count: number): Mark[] {
  let next = 0;
  return marks
    .filter((m) => m.from >= 0 && m.from <= m.to && m.to < count)
    .sort((a, b) => a.from - b.from)
    .filter((m) => m.from >= next && ((next = m.to + 1), true));
}

/** The marks whose every word is still there, side by side, when the words change. */
export function follow(marks: Mark[], was: Word[], now: Word[]): Mark[] {
  const key = (w: Word) => w.text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '') || w.text;
  const [a, b] = [was.map(key), now.map(key)];
  // The longest run of words both have, in order.
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let k = b.length - 1; k >= 0; k--) best[i][k] = a[i] == b[k] ? best[i + 1][k + 1] + 1 : Math.max(best[i + 1][k], best[i][k + 1]);
  const to = new Map<number, number>();
  for (let i = 0, k = 0; i < a.length && k < b.length; ) {
    if (a[i] == b[k]) to.set(i++, k++);
    else if (best[i + 1][k] >= best[i][k + 1]) i++;
    else k++;
  }
  return fitting(marks.flatMap((m) => {
    const from = to.get(m.from);
    if (from == null) return [];
    for (let i = m.from; i <= m.to; i++) if (to.get(i) != from + i - m.from) return [];
    return [{ ...m, from, to: from + m.to - m.from }];
  }), now.length);
}

// ── The address bar: #p=chalk&m=s0,u4-5&t=Open+until… ────────────────────────

const LETTER: Record<Kind, string> = { circle: 'c', underline: 'u', box: 'b', strike: 's', highlight: 'h' };

export function write(s: State): string {
  const q = new URLSearchParams({ p: s.pen });
  if (s.marks) q.set('m', s.marks.map((m) => LETTER[m.type] + m.from + (m.to > m.from ? '-' + m.to : '') + (m.passes ? 'x' + m.passes : '')).join('.'));
  if (s.text != FIRST) q.set('t', s.text);
  return '#' + q;
}

/** What a link says, or nothing when it is not one of ours. Everything in it is checked. */
export function read(hash: string): State | undefined {
  if (!/^#p=/.test(hash) || hash.length > 4000) return;
  const q = new URLSearchParams(hash.slice(1));
  const pen = NAMES.find((n) => n == q.get('p'));
  if (!pen) return;
  const text = clean(q.get('t') ?? '') || FIRST;
  const m = q.get('m');
  if (m == null && text == FIRST) return { pen, text };
  const marks = (m ?? '').split('.').slice(0, 40).flatMap((x): Mark[] => {
    const r = /^([cubsh])(\d{1,2})(?:-(\d{1,2}))?(?:x([12]))?$/.exec(x);
    const type = r && KINDS.find((k) => LETTER[k] == r[1]);
    if (!r || !type || (type == 'highlight' && pen != 'highlighter')) return [];
    return [{ type, from: +r[2], to: +(r[3] ?? r[2]), ...(r[4] == '2' && { passes: 2 }) }];
  });
  return { pen, text, marks: fitting(marks, cut(text).length) };
}
