/*
 * Sets the poster: line breaks, the biggest size that fits, and room between the
 * words for the ink. A mark's reach is worked out from its pen, so the gaps are
 * there before it is drawn and the ink never lands on a letter.
 */
import type { MarkOptions, PenTool } from 'human-ink';
import type { Kind, Mark, Name, Word } from './play-state';

/** `wide`: the line, as a share of the type size. `fat`: how far a stroke really spreads beside half that, at its broadest and when it runs level. */
export const PENS: Record<Name, { wide: number; fat: number; level: number }> = {
  fountain: { wide: 0.075, fat: 1.35, level: 0.7 },
  pencil: { wide: 0.055, fat: 1.25, level: 1.2 },
  marker: { wide: 0.09, fat: 1.1, level: 1.1 },
  highlighter: { wide: 0.12, fat: 1.1, level: 1.1 },
  brush: { wide: 0.12, fat: 1.3, level: 1.05 },
  chalk: { wide: 0.1, fat: 1.3, level: 1.3 },
};

/** The type as the page has it, measured once at 200px and kept in ems. */
export interface Face { font: (size: number) => string; spacing: number; upper: boolean; asc: number; desc: number; cap: number; x: number; space: number }
interface Glyphs { adv: number; l: number; r: number; asc: number; desc: number }

const M = 200;
const pad = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
/** The same fallback typefaces as the page picks for this language. */
export const speak = (c: CanvasRenderingContext2D, stage: HTMLElement) => {
  const { lang } = stage;
  c.canvas.lang = lang;
  c.fontKerning = getComputedStyle(stage).fontKerning as CanvasFontKerning;
  if ('lang' in c) c.lang = lang;
};
export const SPACES = 'letterSpacing' in pad;

export const shown = (f: Face, t: string) => (f.upper ? t.toUpperCase() : t);
function glyphs(f: Face, t: string): Glyphs {
  pad.font = f.font(M);
  if (SPACES) pad.letterSpacing = f.spacing * M + 'px';
  const m = pad.measureText(shown(f, t));
  return { adv: m.width / M, l: m.actualBoundingBoxLeft / M, r: m.actualBoundingBoxRight / M, asc: m.actualBoundingBoxAscent / M, desc: m.actualBoundingBoxDescent / M };
}
export function face(stage: HTMLElement): Face {
  const cs = getComputedStyle(stage);
  const f: Face = {
    font: (size) => `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`,
    spacing: (parseFloat(cs.letterSpacing) || 0) / parseFloat(cs.fontSize),
    upper: cs.textTransform == 'uppercase', asc: 1, desc: 0.2, cap: 0.7, x: 0.5, space: 0.25,
  };
  // The style object is live, and the pen may change: keep what it says now.
  const [style, weight, family] = [cs.fontStyle, cs.fontWeight, cs.fontFamily];
  f.font = (size) => `${style} ${weight} ${size}px ${family}`;
  speak(pad, stage);
  pad.font = f.font(M);
  const m = pad.measureText('x');
  f.asc = m.fontBoundingBoxAscent / M;
  f.desc = m.fontBoundingBoxDescent / M;
  f.cap = glyphs(f, 'H').asc;
  f.x = glyphs(f, 'x').asc;
  f.space = glyphs(f, ' ').adv;
  return f;
}

/** What a mark goes round, in pixels: the letters' own ink. */
export interface Body { w: number; asc: number; desc: number }
export interface Fit {
  /** The empty box the library is given, from the ink's left edge and the baseline. */
  x: number; y: number; w: number; h: number; size: number;
  options: MarkOptions;
  /** How far the finished ink can reach: past the left and right of the word, over and under the baseline. */
  l: number; r: number; up: number; down: number;
}

/** The box and options that draw `kind` round `b` without touching it. */
export function around(kind: Kind, pen: Name, passes: number, b: Body, size: number, f: { cap: number; x: number; upper: boolean }): Fit {
  const p = PENS[pen];
  const width = Math.max(1.6, size * p.wide * (kind == 'strike' ? 0.8 : 1));
  const half = width / 2;
  const clear = 2 + size * 0.022;
  const h = b.asc + b.desc;
  const options: MarkOptions = { pen: (pen == 'highlighter' ? 'marker' : pen) as PenTool, width, passes, seed: 11 };
  if (kind == 'circle') {
    // The loop leans, breathes and drifts as it goes round; all of it is allowed for.
    const k = (options.roughness = 0.5);
    const m = half * p.fat + clear;
    const drift = passes > 1 ? 0.05 : 0.01;
    const q = Math.min(1.34, 1.2 + (0.035 * b.w) / h);
    const hh = ((h / 2 + m) * 1.02) / (1 - q * (0.12 * k + drift));
    const hw = (b.w / 2 + m) * 1.02 + drift * hh;
    const ry = hh * q;
    const rx = hw / (1 - q ** -4) ** 0.25;
    options.padding = [ry - hh, rx - hw];
    const side = rx * 1.017 + ry * (0.05 + drift) + half * p.fat - b.w / 2 + 1;
    const mid = (b.asc - b.desc) / 2;
    return {
      x: b.w / 2 - hw, y: -mid - hh, w: hw * 2, h: hh * 2, size, options, l: side, r: side,
      up: mid + ry * (1.02 + 0.36 * k + 0.1 * k + drift) + half * p.level + 1,
      down: -mid + ry * (1.02 + 0.12 * k + drift) + half * p.level + 1,
    };
  }
  if (kind == 'box') {
    const k = (options.roughness = 0.6);
    options.padding = 0;
    const s = Math.min(size, h);
    const j = 6 * k + 2;
    const m = half * p.fat + clear + j;
    return {
      x: -m, y: -b.asc - m, w: b.w + 2 * m, h: h + 2 * m, size, options,
      l: m + j + s * 0.09 * k + half * p.fat, r: m + j + half * p.fat,
      up: b.asc + m + j + s * 0.14 * k + half * p.fat, down: b.desc + m + j + half * p.fat,
    };
  }
  // The rest are lines: the library sets them by the baseline of a box as tall as the type.
  options.roughness = 0.6;
  const at = (y: number, share: number) => ({ x: 0, y: y - share * size - 0.8 * size, w: b.w, h: size, size, options });
  if (kind == 'underline') {
    const sway = size * 0.03 + Math.min(b.w * 0.014, size * 0.07) * 0.6;
    const y = Math.max(0, b.desc) + half * p.level + clear + sway;
    return { ...at(y, 0.17), l: size * 0.05 + half, r: size * (0.05 + 0.06 * passes) + half, up: b.asc, down: y + (passes - 1) * size * 0.12 + sway + half * p.level };
  }
  if (kind == 'strike') {
    // Through the middle of small letters, or of capitals; of whatever is there in other scripts.
    const mid = f.upper ? f.cap / 2 : f.x * 0.52;
    const y = b.asc > size * f.x * 0.9 && b.asc < size * f.cap * 1.25 ? -mid * size : -(b.asc - b.desc) / 2;
    return { ...at(y, -0.25), l: size * 0.15 + half, r: size * 0.15 + half, up: b.asc, down: b.desc };
  }
  options.pen = undefined;
  options.width = h * 1.02;
  const reach = size * 0.13 + h * 0.16;
  // A touch low, as a hand does it: past the baseline, short of the tallest letters.
  return { ...at(-(b.asc - b.desc) / 2 + h * 0.05, -0.2), l: reach, r: reach, up: b.asc + h * 0.07, down: b.desc + h * 0.17 };
}

export interface Row { from: number; to: number; /** From the leading edge. */ x: number; /** The baseline. */ y: number; /** Extra room before each word. */ gaps: number[] }
export interface Piece extends Mark { row: number; body: Body; of: number }
export interface Layout { size: number; rows: Row[]; pieces: Piece[]; glyphs: Glyphs[]; pitch: number; height: number }

const none = { l: 0, r: 0, up: 0, down: 0 };

export function set(words: Word[], marks: Mark[], pen: Name, f: Face, W: number, H: number, edge: number, hang: boolean): Layout {
  const g = words.map((w) => glyphs(f, w.text));
  const owner = words.map((_, i) => marks.findIndex((m) => i >= m.from && i <= m.to));
  const latin = g.every((x) => x.asc < f.cap * 1.35);
  // Lines sit as close as the type allows; taller scripts ask for more.
  const pitch = latin ? f.cap + (f.upper ? 0.13 : 0.27) : Math.max(...g.map((x) => x.asc)) + Math.max(...g.map((x) => x.desc)) + 0.12;

  const at = (S: number): Layout & { ok: boolean } => {
    const clr = 2 + S * 0.03;
    const space = f.space * S;
    /** Width of the letters' ink from word a to b, on one line. */
    const body = (a: number, b: number): Body => {
      let w = 0;
      for (let i = a; i <= b; i++) w += (i > a && words[i].space ? space : 0) + (i < b ? g[i].adv * S : (g[i].r) * S);
      const run = g.slice(a, b + 1);
      return { w: Math.max(1, w + g[a].l * S), asc: Math.max(...run.map((x) => x.asc)) * S, desc: Math.max(0, ...run.map((x) => x.desc)) * S };
    };
    const reach = (a: number, b: number, m: Mark) => around(m.type, pen, m.passes ?? 1, body(a, b), S, f);
    const gapBefore = (i: number, left: { r: number }, right: { l: number }) => {
      if (owner[i] == owner[i - 1]) return 0;
      const there = (words[i].space ? space : 0) + (g[i - 1].adv - g[i - 1].r - g[i].l) * S;
      const need = left.r + right.l;
      return need ? Math.max(0, need + clr - there) : 0;
    };

    // Break where the line is full, or where the writer said.
    const whole = marks.map((m) => reach(m.from, m.to, m));
    const starts = [0];
    let x = 0;
    words.forEach((w, i) => {
      if (!i) return void (x = g[0].adv * S + Math.max(0, (whole[owner[0]] ?? none).l - edge));
      const step = (w.space ? space : 0) + gapBefore(i, whole[owner[i - 1]] ?? none, whole[owner[i]] ?? none) + g[i].adv * S;
      const lead = Math.max(0, (whole[owner[i]] ?? none).l - edge);
      const last = Math.max(0, (whole[owner[i]] ?? none).r - edge);
      if (w.line || x + step + last > W) starts.push(i), (x = lead + g[i].adv * S);
      else x += step;
    });

    const pieces: Piece[] = [];
    const rows: Row[] = [];
    interface Item { a: number; b: number; up: number; down: number }
    const items: Item[][] = [];
    let ok = true;
    starts.forEach((from, r) => {
      const to = (starts[r + 1] ?? words.length) - 1;
      const mine = marks.flatMap((m, of): (Piece & { reach: Fit })[] => {
        const [a, b] = [Math.max(from, m.from), Math.min(to, m.to)];
        return a > b ? [] : [{ ...m, from: a, to: b, row: r, of, body: body(a, b), reach: reach(a, b, m) }];
      });
      const own = (i: number) => mine.find((p) => i >= p.from && i <= p.to);
      const first = own(from)?.reach.l ?? 0;
      const start = Math.max(0, first + g[from].l * S - edge);
      const gaps: number[] = [];
      const xs: number[] = [];
      let cx = start;
      for (let i = from; i <= to; i++) {
        const gap = i > from ? gapBefore(i, own(i - 1)?.reach ?? none, own(i)?.reach ?? none) : 0;
        gaps.push(gap);
        cx += (i > from && words[i].space ? space : 0) + gap;
        xs.push(cx);
        cx += g[i].adv * S;
      }
      const right = xs[xs.length - 1] + Math.max(g[to].adv, g[to].r) * S;
      const end = Math.max(right, xs[xs.length - 1] + g[to].r * S + (own(to)?.reach.r ?? 0) - edge);
      if (end > W + 0.5) ok = false;
      // Of three lines, the middle one hangs to the other side when there is room to.
      const free = W - end;
      const shift = hang && starts.length == 3 && r == 1 && free > W * 0.06 ? free : 0;
      rows.push({ from, to, x: start + shift, y: 0, gaps });
      items.push([
        ...xs.map((v, k): Item => ({ a: v + shift - g[from + k].l * S, b: v + shift + g[from + k].r * S, up: g[from + k].asc * S, down: Math.max(0, g[from + k].desc) * S })),
        ...mine.map((p): Item => {
          const l = xs[p.from - from] + shift - g[p.from].l * S;
          return { a: l - p.reach.l, b: l + p.body.w + p.reach.r, up: p.reach.up, down: p.reach.down };
        }),
      ]);
      pieces.push(...mine);
    });
    let y = Math.max(...items[0].map((i) => i.up));
    rows[0].y = y;
    const steps: number[] = [];
    for (let r = 1; r < rows.length; r++) {
      let step = pitch * S;
      const n = rows[r - 1].to - rows[r - 1].from + 1;
      const m = rows[r].to - rows[r].from + 1;
      // Letters may tuck in between letters; nothing may tuck in beside ink.
      items[r - 1].forEach((a, i) => items[r].forEach((b, k) => {
        if (a.a < b.b + clr && b.a < a.b + clr) step = Math.max(step, a.down + b.up + (i < n && k < m ? S * 0.02 : clr));
      }));
      steps.push(step);
    }
    // Lines keep something like one rhythm.
    const wide = Math.max(...steps);
    steps.forEach((s, r) => (rows[r + 1].y = y += Math.max(s, wide * 0.84)));
    const height = y + Math.max(...items[items.length - 1].map((i) => i.down));
    return { size: S, rows, pieces, glyphs: g, pitch, height, ok: ok && height <= H };
  };

  let [lo, hi] = [8, 900];
  while (hi - lo > 0.25) {
    const s = (lo + hi) / 2;
    if (at(s).ok) lo = s;
    else hi = s;
  }
  const best = at(lo);
  // A little smaller is better when it saves a line.
  for (let s = lo; s > lo * 0.88; s -= lo * 0.01) {
    const l = at(s);
    if (l.ok && l.rows.length < best.rows.length) return l;
  }
  return best;
}
