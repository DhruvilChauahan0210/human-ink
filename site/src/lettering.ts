/*
 * The signature: "human" in one joined-up brush-pen line.
 *
 * The line is written the way a hand writes it: knots the pen passes through,
 * each with the direction it is travelling, joined by the smoothest curve
 * between them. It is drawn upright on an x-height of 100, then slanted.
 * Weight comes from pressure: heavy when the pen pulls down, light going up.
 */
import { cubic, outline, pen, random, type Point, type Stroke } from '../../src/pen';
import { drive } from '../../src/drive';

/** x, height above the baseline, direction in degrees (0 right, 90 up, -90 down), and how loosely the curve swings. */
type Knot = [x: number, y: number, dir: number, swing?: number];

const LINE: Knot[] = [
  // h
  [-84, 18, -6], [2, 92, 60], [52, 216, 86], [28, 266, 180], [0, 206, -90], [-3, 4, -91],
  [-2.7, 3.6, 0], [-2.4, 4, 88], [30, 78, 60], [60, 101, 0], [84, 70, -90], [81, 29, -90], [106, -1, 0],
  // u
  [163, 99, 72], [163.4, 99.4, -10], [163.7, 99, -90], [162, 30, -90], [188, -1, 0],
  [238, 103, 76], [238.4, 103.4, -10], [238.7, 103, -90], [237, 30, -90], [262, -2, 0],
  // m
  [317, 99, 0], [337, 66, -90], [334, 1, -91],
  [334.3, 0.6, 0], [334.6, 1, 88], [360, 74, 62], [385, 97, 0], [404, 62, -90], [401, 0, -91],
  [401.3, -0.4, 0], [401.6, 0, 88], [430, 78, 60], [459, 103, 0], [482, 71, -90], [478, 29, -90], [503, -2, 0],
  // a: up and over the bowl, then back down it
  [543, 44, 86], [588, 97.5, 2], [611, 91, -28], [611.2, 91.3, 62], [611, 91.6, 152], [588, 98, 182], [542, 42, -90], [568, -1, 0],
  [621, 97, 74], [621.4, 97.4, -10], [621.7, 97, -90], [620, 30, -90], [644, -1, 0],
  // n, and away
  [701, 99, 0], [721, 66, -90], [717, 1, -91],
  [717.3, 0.6, 0], [717.6, 1, 88], [745, 78, 60], [777, 102, 0], [801, 70, -90], [798, 28, -90], [828, -3, 0],
  [926, 37, 14], [996, 36, -7], [1092, 60, 29],
];

const SLANT = 0.32;
const THICK = 26;
const THIN = 6.5;
const BASE = 280;
const LEFT = 90;
const VIEW = [1210, 300];

/** One curve between two knots, by Hobby's rule: what a relaxed hand does between two directions. */
function join(a: Knot, b: Knot): Point[] {
  const rad = Math.PI / 180;
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const d = Math.hypot(dx, dy);
  const chord = Math.atan2(dy, dx);
  const t = a[2] * rad - chord;
  const f = chord - b[2] * rad;
  const reach = (p: number, q: number) => {
    const n = 2 + Math.SQRT2 * (Math.sin(p) - Math.sin(q) / 16) * (Math.sin(q) - Math.sin(p) / 16) * (Math.cos(p) - Math.cos(q));
    const m = 3 * (1 + 0.5 * (Math.sqrt(5) - 1) * Math.cos(p) + 0.5 * (3 - Math.sqrt(5)) * Math.cos(q));
    return Math.min(0.75, Math.max(0.1, n / m)) * d;
  };
  const [u, v] = [reach(t, f) * (a[3] ?? 1), reach(f, t) * (b[3] ?? 1)];
  return cubic(
    [a[0], a[1]],
    [a[0] + Math.cos(a[2] * rad) * u, a[1] + Math.sin(a[2] * rad) * u],
    [b[0] - Math.cos(b[2] * rad) * v, b[1] - Math.sin(b[2] * rad) * v],
    [b[0], b[1]],
    1,
  );
}

/** The same line with its points an even `step` apart, so neither the ink nor the pen's speed has bumps. */
function even(p: Point[], step: number): Point[] {
  const out = [p[0]];
  let left = step;
  for (let i = 1; i < p.length; i++) {
    let a = p[i - 1];
    let d = Math.hypot(p[i][0] - a[0], p[i][1] - a[1]);
    while (d >= left) {
      a = [a[0] + ((p[i][0] - a[0]) * left) / d, a[1] + ((p[i][1] - a[1]) * left) / d];
      out.push(a);
      d -= left;
      left = step;
    }
    left -= d;
  }
  return out;
}

const STEP = 1.2;
/** How far the pen travels before it presses fully. */
const ONSET = 24;

/** Average each value with its neighbours, `reach` units either way, twice: no corners left. */
function soften(v: number[], reach: number): number[] {
  const n = Math.round(reach / STEP);
  for (let pass = 0; pass < 2; pass++) {
    v = v.map((_, i) => {
      let sum = 0;
      for (let k = -n; k <= n; k++) sum += v[Math.min(v.length - 1, Math.max(0, i + k))];
      return sum / (2 * n + 1);
    });
  }
  return v;
}

function write(): Stroke {
  const line: Point[] = [[LINE[0][0], LINE[0][1]]];
  for (let i = 1; i < LINE.length; i++) line.push(...join(LINE[i - 1], LINE[i]));
  const slanted = line.map(([x, y]): Point => [LEFT + x + y * SLANT, BASE - y]);
  const s = pen(even(slanted, STEP), { width: 1, roughness: 0.08 }, random(7));
  const { points: p, at, length } = s;
  const lean = Math.hypot(1, SLANT);
  const way = p.map((_, i): Point => {
    const a = p[Math.max(0, i - 1)];
    const b = p[Math.min(p.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
  // Where the pen doubles back it changes pressure at once, so each run between two such points is weighed alone.
  const press: number[] = [];
  let from = 0;
  for (let i = 1; i <= p.length; i++) {
    const back = i < p.length && way[i - 1][0] * way[i][0] + way[i - 1][1] * way[i][1] < 0.3;
    if (!back && i < p.length) continue;
    // 1 pulling down the slant, 0 going across or up.
    const down = way.slice(from, i).map(([, y]) => Math.min(1, Math.max(0, y * lean)) ** 1.25);
    // The turn itself has no direction to speak of: it takes the weight of what follows.
    if (from) down.fill(down[Math.min(8, down.length - 1)], 0, 8);
    // Not until it is round the corner, and then gradually.
    const n = Math.round(4 / STEP);
    const eased = down.map((_, k) => Math.min(...down.slice(Math.max(0, k - n), k + n + 1), (from ? 0.55 : 0) + (k * STEP) / ONSET));
    for (let k = 1; k < eased.length; k++) eased[k] = Math.min(eased[k], eased[k - 1] + STEP / ONSET);
    press.push(...soften(eased, 9));
    from = i;
  }
  // The way out swells once more in the middle.
  const tail = length - 190;
  const soft = press.map((w, i) => Math.max(w, 0.34 * Math.exp(-(((at[i] - tail) / 60) ** 2))));
  s.half = soft.map((w, i) => {
    const land = Math.min(1, at[i] / 40);
    const lift = Math.min(1, (length - at[i]) / 200);
    return ((THIN + (THICK - THIN) * w) / 2) * (0.35 + 0.65 * Math.sqrt(land)) * (0.12 + 0.88 * lift ** 0.7);
  });
  return s;
}

/** Where the line turns tighter than the ink is wide its two edges cross; a round nib fills those. */
function nibs(s: Stroke): { at: number; d: string }[] {
  const out: { at: number; d: string }[] = [];
  const n = (v: number) => v.toFixed(2);
  for (let i = 2; i < s.points.length - 2; i++) {
    const [a, b, c] = [s.points[i - 2], s.points[i], s.points[i + 2]];
    const turn = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
    const h = s.half[i];
    if (turn * h < STEP * 1.6) continue;
    const [x, y] = b;
    out.push({ at: s.at[i], d: `M${n(x - h)} ${n(y)}a${n(h)} ${n(h)} 0 1 0 ${n(2 * h)} 0a${n(h)} ${n(h)} 0 1 0 ${n(-2 * h)} 0Z` });
  }
  return out;
}

export interface Lettering {
  /** Write to `p`, 0 to 1. */
  seek(p: number): void;
  replay(): void;
  remove(): void;
}

/** Write "human" inside `host`, at once. */
export function lettering(host: Element, { duration = 1600 }: { duration?: number } = {}): Lettering {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${VIEW[0]} ${VIEW[1]}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'display:block;width:100%;height:auto;overflow:visible;pointer-events:none;fill:var(--ink)';
  const path = svg.appendChild(document.createElementNS(NS, 'path'));
  host.append(svg);
  const stroke = write();
  const dots = nibs(stroke);
  return drive(host, { draw: 'auto', duration }, (p) => {
    const to = stroke.length * p;
    path.setAttribute('d', p > 0 ? outline(stroke, to) + dots.filter((n) => n.at <= to).map((n) => n.d).join('') : '');
  }, () => svg.remove());
}
