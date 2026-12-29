/*
 * A mark as an SVG file, with the library's own pens. Pure geometry and text, no DOM:
 * the maker shows it, the buttons save it, and vite.config.ts writes the ready-made ones with it.
 */
import { arrowLines, cubic, even, markLines, outline, pen as plain, random, type Box, type Point, type Stroke } from '../../../src/pen';
import { lay, reach, TOOLS } from '../../../src/tools';

export const PENS = ['fountain', 'pencil', 'marker', 'highlighter', 'brush', 'chalk'] as const;
export type Pen = (typeof PENS)[number];
export const KINDS = ['arrow', 'loop', 'circle', 'underline', 'box', 'bracket', 'cross', 'spiral', 'filled', 'wave', 'zigzag', 'swoosh'] as const;
export type Kind = (typeof KINDS)[number];

/** Drawn from one end to the other; the rest fill the box between two corners. */
export const isLine = (k: Kind) => ['arrow', 'loop', 'underline', 'wave', 'zigzag', 'swoosh'].includes(k);
export const isArrow = (k: Kind) => k == 'arrow' || k == 'loop';
/** The pen can go over these more than once. */
export const isRepeated = (k: Kind) => !isArrow(k) && k != 'spiral' && k != 'filled' && k != 'swoosh';

export interface Spec {
  kind: Kind;
  pen: Pen;
  /** Start and point of a line, or two corners of a box. */
  a: Point;
  b: Point;
  /** How far an arrow bends, as a share of its length. */
  bend: number;
  /** Beside the pen's own line: 1 is as it comes. */
  thick: number;
  /** 0 is a ruler, 1 a person, 3 a person on a bus. */
  shake: number;
  /** The arrowhead, beside its usual size. */
  head: number;
  /** How many times the pen goes over it. Not for arrows. */
  passes: number;
  seed: number;
  color: string;
  /** The tooth of the paper: an SVG filter. */
  grain: boolean;
}

const clamp = (lo: number, hi: number, v: number) => Math.min(hi, Math.max(lo, v));

/** The pens' own lines, for a mark of `size` pixels. */
const LINE: Record<Pen, number> = { fountain: 1.7, pencil: 1.2, marker: 2, highlighter: 3.6, brush: 2.9, chalk: 2.4 };
export const lineWidth = (s: Spec) => {
  const [w, h] = [Math.abs(s.b[0] - s.a[0]), Math.abs(s.b[1] - s.a[1])];
  const size = isLine(s.kind) ? Math.hypot(w, h) : Math.sqrt(Math.max(1, w) * Math.max(1, h));
  // A circle filled by going back and forth wants a finer line, or it is a blot.
  return Math.max(1, LINE[s.pen] * Math.min(9, 2.2 + size * 0.0105) * s.thick * (s.kind == 'filled' ? 0.62 : 1));
};

/** How far past the tip, in widths of the line. */
const EARLY: Partial<Record<Pen, number>> = { brush: 0.62, chalk: 0.25, fountain: 0.3 };

/** Where the middle of an arrow's shaft stands off the straight line, as a share of its length, for a bend of 1. */
export const BOW = 0.675;

/** Lines that go up and down on their way, `L` long. The library has no use for them on a page of text. */
function wander(kind: 'wave' | 'zigzag' | 'swoosh', L: number, passes: number, shake: number, width: number, rnd: () => number): Point[][] {
  const j = (n: number) => (rnd() - 0.5) * 2 * n * shake;
  if (kind == 'swoosh') {
    // Out, round, back under itself, and away.
    const [e, d] = [L * 0.94 + j(L * 0.01), Math.max(L * 0.07, width * 2.3)];
    const back = L * (0.2 + rnd() * 0.08);
    return [[
      ...cubic([0, j(2)], [L * 0.3, -L * 0.03 + j(3)], [L * 0.75, -L * 0.035 + j(3)], [e, -L * 0.012]),
      ...cubic([e, -L * 0.012], [e + L * 0.13, L * 0.004], [L * 0.8, d * 0.8], [back, d]).slice(1),
      ...cubic([back, d], [back - L * 0.13, d * 1.05], [L * 0.4, d * 1.75], [L * (0.7 + rnd() * 0.08), d * 1.62 + j(2)]).slice(1),
    ]];
  }
  const tall = Math.max(kind == 'wave' ? L * 0.02 : L * 0.03, width * 1.15);
  const n = Math.max(4, Math.round(L / Math.max(kind == 'wave' ? L / 18 : L / 22, tall * 2.1)));
  return Array.from({ length: passes }, (_, i) => {
    const y = i * (tall * 2 + width * 1.6);
    // The tops and bottoms first, no two alike; then the way between them.
    const turns: Point[] = Array.from({ length: n + 1 }, (_, q): Point =>
      [(q / n) * L + (q && q < n ? j((L / n) * 0.14) : j(3)), y + (q % 2 ? 1 : -1) * tall * (1 + j(0.24)) + j(1)]);
    if (kind == 'zigzag') return turns;
    return turns.slice(1).flatMap((to, q) => {
      const from = turns[q];
      return Array.from({ length: 14 }, (_, t): Point => {
        const u = (t + 1) / 14;
        return [from[0] + (to[0] - from[0]) * u, from[1] + ((to[1] - from[1]) * (1 - Math.cos(u * Math.PI))) / 2];
      });
    });
  });
}

/** Round and round from the middle, or a circle with its inside scribbled in. The box is `w` by `h`. */
function inside(kind: 'spiral' | 'filled', w: number, h: number, shake: number, width: number, rnd: () => number): Point[][] {
  const j = (n: number) => (rnd() - 0.5) * 2 * n * shake;
  const [rx, ry] = [w / 2, h / 2];
  if (kind == 'spiral') {
    const turns = Math.min(4.2, Math.max(2.2, Math.min(rx, ry) / (width * 2.4)));
    const from = rnd() * Math.PI * 2;
    const lobes = [j(0.045), j(0.045), rnd() * 6, rnd() * 6];
    const N = Math.round(turns * 60);
    return [Array.from({ length: N + 1 }, (_, i): Point => {
      const t = i / N;
      const g = from + t * turns * Math.PI * 2;
      const r = (0.05 + 0.95 * t) * (1 + lobes[0] * Math.sin(g + lobes[2]) + lobes[1] * Math.sin(g * 0.63 + lobes[3]));
      return [rx + rx * r * Math.cos(g), ry + ry * r * Math.sin(g)];
    })];
  }
  // Slanting strokes across a round of 1, then pulled to the size of the box.
  const g = -0.62 + j(0.12);
  const rows = clamp(5, 20, Math.round((Math.min(w, h) * 0.92) / (width * 1.5)));
  const line: Point[] = [];
  for (let i = 0; i <= rows; i++) {
    const v = -0.9 + (1.8 * i) / rows;
    const reach = Math.sqrt(1 - v * v) * (0.93 + j(0.06));
    const ends: Point[] = [[-reach, v + j(0.02)], [reach, v + 0.03 + j(0.02)]];
    line.push(...(i % 2 ? ends.reverse() : ends));
  }
  const fill = line.map(([u, v]): Point => [rx + rx * (u * Math.cos(g) - v * Math.sin(g)), ry + ry * (u * Math.sin(g) + v * Math.cos(g))]);
  return [fill];
}

/** The path of the pen, stroke by stroke. Worked out at the size the library draws at, then taken to the size asked for. */
function paths(s: Spec, rnd: () => number): Point[][] {
  const { a, b } = s;
  if (isLine(s.kind)) {
    const len = Math.max(8, Math.hypot(b[0] - a[0], b[1] - a[1]));
    const g = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const L = Math.min(300, len);
    const k = len / L;
    // Lines one under the other stay apart, however thick.
    const size = s.passes > 1 ? Math.max(42, (lineWidth(s) / k) * 11) : 42;
    const lines = s.kind == 'wave' || s.kind == 'zigzag' || s.kind == 'swoosh'
      ? wander(s.kind, L, s.passes, s.shake, lineWidth(s) / k, rnd)
      : s.kind == 'underline'
      ? markLines('underline', [{ x: 0, w: L, base: size * -0.17, size }], { x: 0, y: 0, w: L, h: 1 }, { pad: [0, 0], passes: s.passes, sides: [], roughness: s.shake, size }, rnd)
      : arrowLines({ x: 0, y: 0, w: 0, h: 0 }, { x: L, y: 0, w: 0, h: 0 }, { fromSide: 'right', toSide: 'left', gap: 0, bend: s.bend, loop: s.kind == 'loop', head: Math.max(L * 0.17, (lineWidth(s) / k) * 3.6) * s.head }, rnd);
    // A brush touches down thin. The strokes of the head start a little past the tip, so that they are full where they meet.
    if (isArrow(s.kind) && EARLY[s.pen])
      for (const l of lines.slice(1)) {
        const [p, q] = [l[0], l[Math.min(3, l.length - 1)]];
        const by = ((lineWidth(s) / k) * EARLY[s.pen]!) / (Math.hypot(p[0] - q[0], p[1] - q[1]) || 1);
        l.unshift([p[0] + (p[0] - q[0]) * by, p[1] + (p[1] - q[1]) * by]);
      }
    return lines.map((l) => even(l.map(([x, y]): Point => [a[0] + (x * Math.cos(g) - y * Math.sin(g)) * k, a[1] + (x * Math.sin(g) + y * Math.cos(g)) * k]), 2.5));
  }
  const [x, y] = [Math.min(a[0], b[0]), Math.min(a[1], b[1])];
  const [w, h] = [Math.max(8, Math.abs(b[0] - a[0])), Math.max(8, Math.abs(b[1] - a[1]))];
  const k = Math.max(1, Math.min(w, h) / (s.kind == 'bracket' ? 46 : 70));
  const q: Box = { x: 0, y: 0, w: w / k, h: h / k };
  const more = { passes: s.passes, roughness: s.shake, size: Math.min(q.w, q.h) * 0.75, exact: true };
  // A loop is given the words inside it, and keeps clear of their corners: this many leave it round.
  const lines = s.kind == 'spiral' || s.kind == 'filled'
    ? inside(s.kind, q.w, q.h, s.shake, lineWidth(s) / k, rnd)
    : s.kind == 'circle'
    ? markLines('circle', [], { x: q.w * 0.2, y: q.h * 0.2, w: q.w * 0.6, h: q.h * 0.6 }, { ...more, pad: [q.h * 0.2, q.w * 0.2], sides: [] }, rnd)
    : markLines(s.kind as 'box' | 'bracket' | 'cross', [], q, { ...more, pad: [0, 0], sides: ['left', 'right'] }, rnd);
  return lines.map((l) => even(l.map(([u, v]): Point => [x + u * k, y + v * k]), 2.5));
}

interface Laid { ink: { d: string; opacity: number }[]; way: Stroke }

/** Hairs lie so close that a point every few pixels says the same: a pencil arrow is a quarter of the size. */
function fewer(q: Stroke): Stroke {
  const gap = Math.max(1, Math.round(5.5 / (q.length / Math.max(1, q.points.length - 1) || 1)));
  if (gap < 2) return q;
  const last = q.points.length - 1;
  // Where a hair stops or starts again it keeps its point.
  const keep = q.points.map((_, i) => i % gap == 0 || i == last || !q.half[i] != !q.half[i + 1] || !q.half[i] != !q.half[i - 1]);
  const of = <T,>(v: T[]) => v.filter((_, i) => keep[i]);
  return { ...q, points: of(q.points), at: of(q.at), half: of(q.half) };
}

/**
 * The outline in tenths of a pixel, each point told from the last: nobody sees less, and the file is half the size.
 * Counted in whole tenths, so that nothing drifts.
 */
export function short(d: string): string {
  const t = (n: number) => String(n / 10).replace(/^(-?)0\./, '$1.');
  const pair = (a: number, b: number) => t(a) + (b < 0 ? '' : ' ') + t(b);
  let [x, y] = [0, 0];
  return d.replace(/([MLAaZ])([^MLAaZ]*)/g, (_, c: string, rest: string) => {
    const n = (rest.match(/-?[\d.]+/g) ?? []).map((v) => Math.round(+v * 10));
    if (c == 'Z') return 'Z';
    // The full circles that fill a tight turn come right after their own M, and end where they began.
    if (c == 'a') return `a${t(n[0])} ${t(n[1])} 0 1 0 ${pair(n[5], n[6])}`;
    const [u, v] = n.slice(-2);
    const by = pair(u - x, v - y);
    [x, y] = [u, v];
    return c == 'M' ? `M${pair(u, v)}` : c == 'A' ? `a${t(n[0])} ${t(n[1])} 0 0 0 ${by}` : by == '0 0' ? '' : `l${by}`;
  });
}

let n = 0;
export interface Drawing { svg: string; box: Box }

/** The file. `draws`: it draws itself when it is shown. `scale`: how big it says it is. */
export function drawing(s: Spec, { draws = false, scale = 1, title = '' } = {}): Drawing {
  const rnd = random(s.seed);
  const width = lineWidth(s);
  const [lo, hi]: [Point, Point] = [[Infinity, Infinity], [-Infinity, -Infinity]];
  const reached = (q: Stroke) => q.points.forEach(([x, y], i) => {
    const h = q.half[i];
    lo[0] = Math.min(lo[0], x - h); lo[1] = Math.min(lo[1], y - h);
    hi[0] = Math.max(hi[0], x + h); hi[1] = Math.max(hi[1], y + h);
  });
  const all = paths(s, rnd).map((line): Laid => {
    if (s.pen == 'highlighter') {
      const way = plain(line, { width, roughness: s.shake, flat: true }, rnd);
      reached(way);
      return { ink: [{ d: short(outline(way)), opacity: 1 }], way };
    }
    const strands = lay(line, s.pen, width, s.shake, rnd);
    strands.forEach(reached);
    return { ink: strands.map((q) => ({ d: short(outline(strands.length > 1 ? fewer(q) : q)), opacity: Math.round(q.opacity * 100) / 100 })).filter((q) => q.d), way: strands.length > 1 ? reach(strands) : strands[0] };
  });

  // Room for what the grain moves.
  const pad = 3 + (s.grain && s.pen != 'highlighter' ? width * 0.16 : 0);
  const box: Box = { x: Math.floor(lo[0] - pad), y: Math.floor(lo[1] - pad), w: 0, h: 0 };
  box.w = Math.ceil(hi[0] + pad) - box.x;
  box.h = Math.ceil(hi[1] + pad) - box.y;
  const area = `x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"`;

  const id = `ink${++n}`;
  const grain = s.grain && s.pen != 'highlighter' ? TOOLS[s.pen].grain?.(s.seed % 97, width) : '';
  let defs = grain ? `<filter id="${id}g" filterUnits="userSpaceOnUse" ${area} color-interpolation-filters="sRGB">${grain}</filter>` : '';

  let style = '';
  if (draws) {
    // The hand takes its time, whatever the size, and lifts between strokes.
    const total = all.reduce((sum, q) => sum + q.way.length, 0) || 1;
    const ms = Math.min(1700, 700 + total * 0.7);
    let from = 150;
    style = `<style>@keyframes ${id}{to{stroke-dashoffset:0}}.${id}{fill:none;stroke:#fff;stroke-dasharray:1 2;stroke-dashoffset:1;animation:${id} 1s cubic-bezier(.4,.1,.4,1) forwards}` +
      all.map((q, i) => {
        const t = Math.max(110, (q.way.length / total) * ms);
        const rule = `.${id}s${i}{animation-duration:${Math.round(t)}ms;animation-delay:${Math.round(from)}ms}`;
        from += t + 70;
        return rule;
      }).join('') + `@media (prefers-reduced-motion:reduce){.${id}{animation:none;stroke-dashoffset:0}}</style>`;
    all.forEach(({ way }, i) => {
      const wide = Math.max(...way.half) * 2 + 4;
      const p = way.points;
      // A little before and after the ends, so that nothing of them is left out.
      const beyond = (u: Point, v: Point): Point => {
        const l = Math.hypot(u[0] - v[0], u[1] - v[1]) || 1;
        return [u[0] + ((u[0] - v[0]) / l) * width, u[1] + ((u[1] - v[1]) / l) * width];
      };
      const line = [beyond(p[0], p[Math.min(3, p.length - 1)]), ...p, beyond(p[p.length - 1], p[Math.max(0, p.length - 4)])];
      const d = 'M' + line.filter((_, k) => k % 2 == 0 || k == line.length - 1).map((q) => q.map((v) => Math.round(v * 10) / 10).join(' ')).join('L');
      defs += `<mask id="${id}m${i}" maskUnits="userSpaceOnUse" ${area}><path class="${id} ${id}s${i}" pathLength="1" stroke-width="${Math.round(wide)}" d="${d}"/></mask>`;
    });
  }

  const ink = all.map((q, i) =>
    `<g${grain ? ` filter="url(#${id}g)"` : ''}>${q.ink.map((k) => `<path${k.opacity < 1 ? ` opacity="${k.opacity}"` : ''} d="${k.d}"/>`).join('')}</g>`)
    .map((g, i) => (draws ? `<g mask="url(#${id}m${i})">${g}</g>` : g)).join('');
  const w = Math.round(box.w * scale);
  const h = Math.round(box.h * scale);
  return {
    box,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">` +
      `${title ? `<title>${title}</title>` : ''}${style}${defs ? `<defs>${defs}</defs>` : ''}<g fill="${s.color}">${ink}</g></svg>`,
  };
}
