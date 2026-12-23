/*
 * The pen. A mark is a list of strokes, a stroke is a list of points along the
 * pen's path, and what is painted is the outline of the ink it leaves: thin
 * where the nib lands and lifts, heavier where the hand slows down in a curve
 * or pulls down the page, with a little tremor. A stroke-width cannot do that.
 *
 * Pure geometry: no DOM here.
 */
export type Point = [x: number, y: number];

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Stroke {
  points: Point[];
  /** Distance travelled at each point. */
  at: number[];
  length: number;
  /** Half the ink's width at each point. */
  half: number[];
  /** A marker: flat ends, no pressure. */
  flat: boolean;
  /** What another tool than the plain pen leaves of it: painted in its place (./tools). */
  strands?: (Stroke & { opacity: number })[];
}

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const r = (n: number) => Math.round(n * 100) / 100;

/** A small seeded generator (mulberry32): the same seed always draws the same mark. */
export function random(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth noise in [-1, 1] along a line, one new value every `step` pixels. */
export function drift(rnd: () => number, step: number): (s: number) => number {
  const v: number[] = [];
  return (s) => {
    const i = Math.floor(s / step);
    while (v.length < i + 2) v.push(rnd() * 2 - 1);
    const t = s / step - i;
    return v[i] + (v[i + 1] - v[i]) * t * t * (3 - 2 * t);
  };
}

/** Points along one cubic Bézier, without its first. */
export function cubic(a: Point, b: Point, c: Point, d: Point, step = 3): Point[] {
  const rough = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]) + Math.hypot(d[0] - c[0], d[1] - c[1]);
  const n = clamp(Math.ceil(rough / step), 2, 240);
  return Array.from({ length: n }, (_, i) => {
    const t = (i + 1) / n;
    const u = 1 - t;
    const mix = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
    return [mix(0), mix(1)] as Point;
  });
}

/** The same line with a point every `step` pixels. */
export function resample(line: Point[], step: number): Point[] {
  const out: Point[] = [line[0]];
  let left = step;
  for (let i = 1; i < line.length; i++) {
    let a = line[i - 1];
    const b = line[i];
    let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (d >= left) {
      a = [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d];
      out.push(a);
      d -= left;
      left = step;
    }
    left -= d;
  }
  if (left < step * 0.98) out.push(line[line.length - 1]);
  return out;
}

/** Path data made of `M` and `C` as points. */
export function flatten(d: string): Point[] {
  const n = (d.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
  if (n.length < 2) return [];
  const out: Point[] = [[n[0], n[1]]];
  for (let i = 2; i + 5 < n.length; i += 6) {
    out.push(...cubic(out[out.length - 1], [n[i], n[i + 1]], [n[i + 2], n[i + 3]], [n[i + 4], n[i + 5]]));
  }
  return out;
}

/** The same line with a point every `step` pixels: curves sampled by angle bunch up where they turn. */
export function even(line: Point[], step = 3): Point[] {
  const out: Point[] = [line[0]];
  let left = step;
  for (let i = 1; i < line.length; i++) {
    let a = line[i - 1];
    const b = line[i];
    let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (d >= left) {
      a = [a[0] + ((b[0] - a[0]) * left) / d, a[1] + ((b[1] - a[1]) * left) / d];
      out.push(a);
      d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      left = step;
    }
    left -= d;
  }
  // The end itself, unless a point is there already.
  const [z, y] = [line[line.length - 1], out[out.length - 1]];
  if (Math.hypot(z[0] - y[0], z[1] - y[1]) > step * 0.3) out.push(z);
  return out;
}

export interface PenOptions {
  /** Ink width in pixels where the pen presses normally. */
  width: number;
  /** How unsteady the hand is: 0 to about 3. */
  roughness: number;
  flat?: boolean;
}

/** Give a line of points the weight and tremor of a pen. */
export function pen(line: Point[], { width, roughness, flat = false }: PenOptions, rnd: () => number): Stroke {
  const measure = (p: Point[]) => {
    const at = [0];
    for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    return at;
  };
  const base = measure(line);
  const len = base[base.length - 1] || 0;
  const dir = (p: Point[], i: number): Point => {
    const a = p[Math.max(0, i - 1)];
    const b = p[Math.min(p.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };

  // Tremor: a slow wander and a quick shake, both across the line.
  const scale = flat ? 1 : clamp(width / 3, 0.8, 2.2);
  const slow = drift(rnd, 46 * scale);
  const quick = drift(rnd, 13 * scale);
  const shake = Math.min(1, len / 90) * roughness * (flat ? 0.6 : scale);
  const points = line.map((p, i): Point => {
    const [dx, dy] = dir(line, i);
    const o = (slow(base[i]) * 0.95 + quick(base[i]) * 0.22) * shake;
    return [p[0] - dy * o, p[1] + dx * o];
  });

  const at = measure(points);
  const length = at[at.length - 1] || 0;
  const press = drift(rnd, 34);
  const land = Math.min(9, length * 0.2);
  const lift = Math.min(38, length * 0.3);
  const end = 0.22 + rnd() * 0.2;
  const half = points.map((_, i) => {
    if (flat) {
      // A felt tip: even, with worn corners.
      const worn = Math.min(width * 0.14, length / 2);
      const d = Math.max(0, worn - Math.min(at[i], length - at[i]));
      return (width / 2) * (1 + press(at[i]) * 0.025 * roughness) - worn + Math.sqrt(worn * worn - d * d);
    }
    const here = dir(points, i);
    const ahead = dir(points, Math.min(points.length - 1, i + 3));
    const turn = Math.abs(here[0] * ahead[1] - here[1] * ahead[0]);
    let w = 1 + press(at[i]) * 0.2 + here[1] * 0.16 + clamp(turn, 0, 0.5) * 0.35;
    w *= 0.55 + 0.45 * clamp(land ? at[i] / land : 1);
    const left = length - at[i];
    if (left < lift) w *= end + (1 - end) * Math.sqrt(left / lift);
    return Math.max(0.3, (w * width) / 2);
  });
  return { points, at, length, half, flat };
}

/** The outline of the first `drawn` pixels of a stroke, as path data. */
export function outline(s: Stroke, drawn = s.length): string {
  if (drawn <= 0 || !s.points.length) return '';
  const pts: Point[] = [];
  const half: number[] = [];
  for (let i = 0; i < s.points.length; i++) {
    if (s.at[i] <= drawn) {
      pts.push(s.points[i]);
      half.push(s.half[i]);
      continue;
    }
    // The pen is between two points: stop exactly there.
    const t = (drawn - s.at[i - 1]) / (s.at[i] - s.at[i - 1] || 1);
    const [a, b] = [s.points[i - 1], s.points[i]];
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    half.push(s.half[i - 1] + (s.half[i] - s.half[i - 1]) * t);
    break;
  }
  if (pts.length < 2) return '';
  const left: string[] = [];
  const right: string[] = [];
  const last = pts.length - 1;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(last, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const h = half[i];
    // A marker's chisel tip is held at a slant, so both of its ends lean the same way.
    const slant = s.flat ? h * -0.2 * Math.sign(dx || 1) : 0;
    left.push(`${r(p[0] - dy * h + dx * slant)} ${r(p[1] + dx * h + dy * slant)}`);
    right.push(`${r(p[0] + dy * h - dx * slant)} ${r(p[1] - dx * h - dy * slant)}`);
  });
  right.reverse();
  if (s.flat) return `M${left.join('L')}L${right.join('L')}Z`;
  // Where the line turns tighter than it is wide its edges cross and leave holes: a round nib fills them.
  let nibs = '';
  if (s.strands === undefined && 'opacity' in s)
    for (let i = 3; i < pts.length - 3; i++) {
      const [a, b, c] = [pts[i - 3], pts[i], pts[i + 3]];
      const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
      const h = half[i];
      if (h > 1.2 && Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) * h > Math.hypot(ux, uy) * 0.45)
        nibs += `M${r(b[0] - h)} ${r(b[1])}a${r(h)} ${r(h)} 0 1 0 ${r(2 * h)} 0a${r(h)} ${r(h)} 0 1 0 ${r(-2 * h)} 0Z`;
    }
  const cap = (h: number, to: string) => `A${r(h)} ${r(h)} 0 0 0 ${to}`;
  return `M${left.join('L')}${cap(half[last], right[0])}L${right.join('L')}${cap(half[0], left[0])}Z${nibs}`;
}

/** How far each stroke is drawn when the whole mark is at `p`: one pen, one stroke after another, with a lift between. */
export function split(lengths: number[], p: number, lift = 14): number[] {
  const total = lengths.reduce((n, l) => n + l, 0) + lift * Math.max(0, lengths.length - 1);
  let from = 0;
  return lengths.map((l) => {
    const drawn = p >= 1 ? l : clamp(p * total - from, 0, l);
    from += l + lift;
    return drawn;
  });
}

// ── The marks ────────────────────────────────────────────────────────────────

export type MarkType =
  | 'circle' | 'underline' | 'highlight' | 'box' | 'bracket' | 'strike' | 'cross'
  | 'strike-through' | 'crossed-off';

/** One line of text as a pen sees it: where it starts, how long it is, the baseline and the letters' size. */
export interface Line {
  x: number;
  w: number;
  base: number;
  size: number;
}

/** The space the letters fill: from the capitals' top to a little under the baseline. */
export function letters(ls: Line[]): Box {
  const x = Math.min(...ls.map((l) => l.x));
  const y = Math.min(...ls.map((l) => l.base - l.size * 0.74));
  return {
    x,
    y,
    w: Math.max(...ls.map((l) => l.x + l.w)) - x,
    h: Math.max(...ls.map((l) => l.base + l.size * 0.15)) - y,
  };
}

export interface MarkShape {
  /** Extra space: top and bottom, sides. */
  pad: [number, number];
  passes: number;
  sides: Side[];
  roughness: number;
  /** Letter size, for the proportions of the mark. */
  size: number;
  /** How far it may reach past the sides, when other words stand there. */
  room?: number;
  /** The padding was asked for: keep to it. */
  exact?: boolean;
}

/** One pull of the pen, a little bowed. */
function pull(a: Point, b: Point, bow: number, rnd: () => number): Point[] {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(dx, dy) || 1;
  const at = (t: number, o: number): Point => [a[0] + dx * t - (dy / l) * o, a[1] + dy * t + (dx / l) * o];
  return [a, ...cubic(a, at(0.25 + rnd() * 0.15, bow), at(0.6 + rnd() * 0.15, bow * (0.5 + rnd() * 0.6)), b)];
}

/** Through the corners in one go, each one turned rather than hit. */
function turning(p: Point[], radius: number, bow: number, rnd: () => number): Point[] {
  const toward = (from: Point, to: Point): Point => {
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const t = Math.min(radius, l * 0.4) / l;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  };
  const out: Point[] = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const end = c ? toward(b, a) : b;
    out.push(...pull(out[out.length - 1], end, (rnd() - 0.5) * bow, rnd).slice(1));
    if (c) out.push(...cubic(end, b, b, toward(b, c), 1.5));
  }
  return even(out, 2.5);
}

/** Half the width and height of a loop round a box, and how square it must be to clear the corners. */
export function loopShape({ w, h }: Box, [pv, ph]: [number, number], room = Infinity, exact = false): [rx: number, ry: number, square: number] {
  const ry = Math.max(4, h / 2 + pv, exact ? 0 : (h / 2) * 1.24);
  const need = w / 2 / Math.max(0.01, 1 - (h / 2 / ry) ** 2.5) ** 0.4;
  const rx = Math.max(4, exact ? w / 2 + ph : Math.min(w / 2 + room, Math.max(w / 2 + ph, Math.min(need, (w / 2) * 1.2 + ph))));
  let n = 2.4;
  while (n < 4 && (h / 2 / ry) ** n + (w / 2 / rx) ** n > 1.02) n += 0.2;
  return [rx, ry, n];
}

/** Once round, or more: in from outside, over its own start, and off. */
function loop(b: Box, m: MarkShape, rnd: () => number): Point[] {
  const [rx, ry, square] = loopShape(b, m.pad, m.room, m.exact);
  const k = m.roughness;
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
  // Anticlockwise from the top right, as a right hand goes.
  const from = -Math.PI * (0.3 + rnd() * 0.12);
  const over = 0.1 + rnd() * 0.05;
  const turns = m.passes + over;
  const [f2, f3] = [rnd() * 6.3, rnd() * 6.3];
  const lean = (0.05 + rnd() * 0.07) * ry * Math.min(1, k);
  const [head, tail] = [(0.1 + rnd() * 0.1) * ry * k, (0.22 + rnd() * 0.14) * ry * k];
  const steps = Math.ceil(140 * turns);
  const out: Point[] = [];
  const round = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / square);
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * turns;
    const g = from - t * Math.PI * 2;
    // Each time round is its own oval: it drifts, and the ends stand off.
    const wob = 1 + k * (0.018 * Math.sin(2 * g + f2 + t * 0.7) + 0.014 * Math.sin(3 * g + f3 + t));
    const start = head * clamp(1 - t / 0.16) ** 2;
    const end = tail * clamp((t - turns + over + 0.05) / (over + 0.05)) ** 2;
    const pass = (t - turns / 2) * 0.05 * ry * k * (m.passes > 1 ? 1.6 : 0.4);
    const off = start + end + pass;
    const x = round(Math.cos(g)) * (rx * (m.room ? 1 : wob) + off);
    out.push([cx + x, cy + round(Math.sin(g)) * (ry * wob + off) - (x / rx) * lean]);
  }
  return even(out, 2.5);
}

/** The pen's path for a mark, stroke by stroke: over each line of text, or round the box. */
export function markLines(type: MarkType, ls: Line[], b: Box, m: MarkShape, rnd: () => number): Point[][] {
  const [pv, ph] = m.pad;
  const k = m.roughness;
  const j = (n: number) => (rnd() - 0.5) * 2 * n * k;
  const out: Point[][] = [];
  /** Back and forth along each line, each pass a little off the last. `past` and the rest are shares of the letter size. */
  const along = (level: number, step: number, rise: number, past = 0) => {
    for (const l of ls) {
      const s = l.size;
      const y = l.base + s * level + (type == 'underline' ? pv : 0);
      for (let i = 0; i < m.passes; i++) {
        const tilt = rise * Math.min(s, l.w * 0.25) * (0.4 + rnd() * 0.6) * k;
        const a: Point = [l.x - ph - s * past + j(s * 0.05) + i * s * 0.06, y + step * s * i + tilt / 2];
        const z: Point = [l.x + l.w + ph + s * past + j(s * 0.05), y + step * s * i - tilt / 2];
        const bow = j(Math.min(l.w * 0.014, s * 0.07));
        out.push(i % 2 ? pull(z, a, bow, rnd) : pull(a, z, bow, rnd));
      }
    }
  };
  const [x, y, r, u] = [b.x - ph, b.y - pv, b.x + b.w + ph, b.y + b.h + pv];
  const off = Math.min(m.size * 0.05, 3);
  const radius = clamp(m.size * 0.14, 2.5, 12);
  if (type == 'underline') along(0.17, 0.12, 0.06);
  else if (type == 'strike' || type == 'strike-through') along(-0.25, 0.11, 0.14, 0.1);
  else if (type == 'highlight') along(-0.2, 0.07, 0.035, 0.1);
  else if (type == 'circle') out.push(loop(b, m, rnd));
  else if (type == 'cross' || type == 'crossed-off') {
    for (let i = 0; i < m.passes; i++) {
      const bow = Math.min(b.w, b.h) * 0.12;
      out.push(pull([x + j(off), y + j(off)], [r + j(off), u + j(off)], j(bow), rnd));
      out.push(pull([r + j(off), y + j(off)], [x + j(off), u + j(off)], j(bow), rnd));
    }
  } else if (type == 'box') {
    for (let i = 0; i < m.passes; i++) {
      const o = off * 2;
      const [sx, sy] = [x + j(off), y + j(off)];
      // The last side runs past the first corner, as it does when nobody lifts the pen.
      out.push(turning([
        [sx - m.size * 0.08 * k, sy], [r + j(o), y + j(o)], [r + j(o), u + j(o)], [x + j(o), u + j(o)], [sx + j(off), sy - m.size * 0.12 * k],
      ], radius, off * 1.6 * k, rnd));
    }
  } else if (type == 'bracket') {
    const arm = Math.min(clamp(m.size * 0.3, 5, 18), Math.max(3, (m.room ?? 99) - ph));
    for (const side of m.sides) {
      const far = side == 'left' ? x - arm : side == 'right' ? r + arm : side == 'top' ? y - arm : u + arm;
      const near = side == 'left' ? x : side == 'right' ? r : side == 'top' ? y : u;
      const p: Point[] = side == 'left' || side == 'right'
        ? [[near, y], [far, y], [far, u], [near, u]]
        : [[x, near], [x, far], [r, far], [r, near]];
      for (let i = 0; i < m.passes; i++) out.push(turning(p.map(([a, c]) => [a + j(off), c + j(off)]), radius, off * 1.6 * k, rnd));
    }
  }
  return out;
}

// ── The arrow ────────────────────────────────────────────────────────────────

export type Side = 'top' | 'right' | 'bottom' | 'left';

export interface ArrowShape {
  fromSide?: Side;
  toSide?: Side;
  /** How far the shaft bends, as a share of its length; negative bends the other way. */
  bend?: number;
  /** A loop in the middle of the shaft. */
  loop?: boolean;
  /** Pixels between the arrow and what it joins. */
  gap?: number;
  /** Length of the head's strokes in pixels. */
  head?: number;
}

const OUT: Record<Side, Point> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };

/** Which sides an arrow leaves and arrives by when nobody says. */
export function sidesFor(a: Box, b: Box): [Side, Side] {
  const dx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const dy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  const across: Side = b.x + b.w / 2 > a.x + a.w / 2 ? 'right' : 'left';
  const down: Side = b.y + b.h / 2 > a.y + a.h / 2 ? 'bottom' : 'top';
  const flip: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
  // Side by side, one above the other, or on the diagonal: out sideways, in from above or below.
  if (dy < 12) return [across, flip[across]];
  if (dx < 12) return [down, flip[down]];
  return [across, flip[down]];
}

/** The hand goes once round on its way: a round curl on the shaft, or none when there is no room for one. */
function curl(shaft: Point[], boxes: Box[]): Point[] {
  const n = shaft.length;
  if (n * 2.5 < 160) return shaft;
  const R = clamp(n * 2.5 * 0.13, 14, 60);
  const at = (i: number) => shaft[clamp(Math.round(i), 0, n - 1)];
  const angle = (i: number) => Math.atan2(at(i + 3)[1] - at(i - 3)[1], at(i + 3)[0] - at(i - 3)[0]);
  const bent = Math.sin(angle(n * 0.7) - angle(n * 0.2)) < 0 ? -1 : 1;
  for (const [t, turn] of [[0.47, bent], [0.47, -bent], [0.54, bent], [0.42, bent]]) {
    const i = Math.round(n * t);
    const g = angle(i);
    const q = at(i);
    const c: Point = [q[0] - Math.sin(g) * turn * R, q[1] + Math.cos(g) * turn * R];
    const clear = boxes.every((o) => Math.hypot(c[0] - clamp(c[0], o.x, o.x + o.w), c[1] - clamp(c[1], o.y, o.y + o.h)) > R + 5);
    if (!clear) continue;
    // Forward along the shaft while it goes round, as in a written l: the line crosses itself at an angle.
    const go = Math.min((R * 2.2) / 2.5, n * 0.36);
    const round: Point[] = [];
    const steps = Math.ceil((Math.PI * 2 * R) / 2.5);
    for (let k = 0; k <= steps; k++) {
      const w = (k / steps) * Math.PI * 2;
      const f = clamp(i + go * (k / steps - 0.5), 0, n - 1);
      const [u, v] = [at(Math.floor(f)), at(Math.floor(f) + 1)];
      const o: Point = [u[0] + (v[0] - u[0]) * (f % 1), u[1] + (v[1] - u[1]) * (f % 1)];
      const h = angle(f);
      const [lx, ly] = [Math.sin(w) * R, turn * (1 - Math.cos(w)) * R];
      round.push([o[0] + Math.cos(h) * lx - Math.sin(h) * ly, o[1] + Math.sin(h) * lx + Math.cos(h) * ly]);
    }
    return even([...shaft.slice(0, Math.max(1, Math.floor(i - go / 2))), ...round, ...shaft.slice(Math.ceil(i + go / 2) + 1)], 2.5);
  }
  return shaft;
}

/** An arrow from one box to another: the shaft, then two flicks for the head. */
export function arrowLines(a: Box, b: Box, shape: ArrowShape, rnd: () => number): Point[][] {
  const auto = sidesFor(a, b);
  const fromSide = shape.fromSide ?? auto[0];
  const toSide = shape.toSide ?? auto[1];
  const gap = shape.gap ?? 8;
  /** A point on a side, as near `toward` as a hand would aim, never on a corner. */
  const anchor = (box: Box, side: Side, toward: Point, reach: number): Point => {
    const o = OUT[side];
    const along = (lo: number, size: number, v: number) => {
      const mid = lo + size / 2;
      return mid + clamp(v - mid, -size * reach, size * reach);
    };
    return o[0]
      ? [(o[0] > 0 ? box.x + box.w : box.x) + o[0] * gap, along(box.y, box.h, toward[1])]
      : [along(box.x, box.w, toward[0]), (o[1] > 0 ? box.y + box.h : box.y) + o[1] * gap];
  };
  const mid = (q: Box): Point => [q.x + q.w / 2, q.y + q.h / 2];
  const s = anchor(a, fromSide, mid(b), 0.18);
  const e = anchor(b, toSide, mid(a), 0.24);
  const len = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1;
  const nx = -(e[1] - s[1]) / len;
  const ny = (e[0] - s[0]) / len;
  // Turning a corner already bends the shaft; a straight run needs a bow of its own.
  const turns = !!OUT[fromSide][0] !== !!OUT[toSide][0];
  const bend = (shape.bend ?? (turns ? 0.04 : 0.2) * (rnd() > 0.5 || turns ? 1 : -1)) * len;
  const k = turns ? 0.5 : 0.3;
  const c1: Point = [s[0] + OUT[fromSide][0] * len * k + nx * bend, s[1] + OUT[fromSide][1] * len * k + ny * bend];
  const c2: Point = [e[0] + OUT[toSide][0] * len * k + nx * bend * 0.8, e[1] + OUT[toSide][1] * len * k + ny * bend * 0.8];
  let shaft: Point[] = [s, ...cubic(s, c1, c2, e)];

  shaft = even(shaft, 2.5);
  if (shape.loop) shaft = curl(shaft, [a, b]);

  const head = shape.head ?? Math.min(clamp(len * 0.17, 9, 20), len * 0.5);
  let back = shaft.length - 1;
  while (back > 0 && Math.hypot(e[0] - shaft[back][0], e[1] - shaft[back][1]) < head * 0.9) back--;
  const g = Math.atan2(shaft[back][1] - e[1], shaft[back][0] - e[0]);
  const flick = (spread: number, size: number): Point[] => {
    const tip: Point = [e[0] + (rnd() - 0.5) * 1.5, e[1] + (rnd() - 0.5) * 1.5];
    const q: Point = [e[0] + Math.cos(g + spread) * size, e[1] + Math.sin(g + spread) * size];
    const bow = (rnd() - 0.3) * size * 0.16 * Math.sign(spread);
    const m: Point = [(tip[0] + q[0]) / 2 - Math.sin(g + spread) * bow, (tip[1] + q[1]) / 2 + Math.cos(g + spread) * bow];
    return [tip, ...cubic(tip, m, m, q, 2)];
  };
  return [shaft, flick(0.5 + rnd() * 0.12, head * (0.95 + rnd() * 0.15)), flick(-0.46 - rnd() * 0.14, head * (0.85 + rnd() * 0.2))];
}
