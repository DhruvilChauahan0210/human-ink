/*
 * "human", one letter to a site. Each letter is a run of knots the pen passes through (x, height above
 * the baseline on an x-height of 100, direction in degrees), joined by the smoothest curve between them.
 * The letters stand in the middle of their slices, so the joins, and nothing else, cross the borders.
 * It also knows how fast a hand goes: slowly round a tight turn, quickly down a long stroke.
 */
type P = [number, number];
type Knot = [x: number, y: number, dir: number];

/** Where the five slices end, as a share of the whole length. The same numbers are in hero.css. */
const ENDS = [0.2028, 0.3778, 0.6222, 0.8139, 1];
/** And where the five bands of an upright screen do. */
const BANDS = [0.223, 0.41, 0.614, 0.803, 1];

const LETTERS: { mid: number; at: number; knots: Knot[] }[] = [
  { mid: 42, at: 0.108, knots: [
    [4, 100, 66], [50, 172, 84], [27, 205, 180], [2, 160, -91], [-3, 8, -91], [2, 1, 0], [7, 11, 82],
    [30, 78, 60], [60, 101, 0], [84, 70, -90], [82, 29, -90], [106, 0, 4]] },
  { mid: 200, at: 0.281, knots: [
    [150, 84, 62], [163, 101, 8], [170, 87, -91], [165, 32, -90], [189, -1, 0],
    [227, 84, 64], [239, 102, 8], [246, 88, -91], [241, 30, -90], [262, 0, 4]] },
  { mid: 402, at: 0.504, knots: [
    [317, 99, 0], [337, 66, -90], [331, 8, -91], [336, 1, 0], [341, 11, 82], [360, 76, 62], [384, 99, 0], [404, 64, -90],
    [398, 8, -91], [403, 0, 0], [408, 11, 82], [430, 79, 60], [457, 102, 0], [481, 71, -90], [479, 29, -90], [503, 0, 4]] },
  { mid: 582, at: 0.709, knots: [
    [543, 46, 86], [586, 99, 2], [613, 84, -40], [613.3, 84.3, 60], [613, 84.7, 140], [586, 100, 182], [542, 44, -90], [570, -1, 0],
    [615, 92, 78], [619, 100, 0], [622, 91, -92], [618, 30, -90], [644, 0, 4]] },
  { mid: 760, at: 0.904, knots: [
    [701, 99, 0], [721, 66, -90], [714, 8, -91], [719, 1, 0], [724, 11, 82], [745, 78, 60], [776, 102, 0], [800, 70, -90], [798, 28, -90], [824, 0, 6]] },
];

/** The same letters for the upright screen, entered from above: x from the middle of the letter. */
const UPRIGHT: Knot[][] = [
  [[-38, 90, -91], [-41, 8, -91], [-36, 1, 0], [-31, 11, 82], [-8, 78, 60], [18, 101, 0], [42, 70, -90], [40, 29, -90], [62, 0, 4]],
  [[-46, 99, 8], [-38, 84, -90], [-38, 32, -90], [-11, -1, 0], [28, 84, 64], [38, 101, 8], [44, 88, -90], [40, 30, -90], [62, 0, 4]],
  [[-80, 99, 8], [-71, 84, -90], [-75, 8, -91], [-70, 1, 0], [-65, 11, 82], [-43, 78, 60], [-20, 101, 0], [0, 66, -90],
    [-4, 8, -91], [1, 0, 0], [6, 11, 82], [29, 79, 60], [54, 102, 0], [77, 71, -90], [75, 29, -90], [97, 0, 4]],
  [[-8, 100, 4], [35, 56, -90], [-4, 0, 180], [-42, 48, 90], [-2, 101, 2], [41, 66, -90], [40, 28, -90], [62, 0, 4]],
  [[-46, 99, 8], [-38, 84, -90], [-41, 8, -91], [-36, 1, 0], [-31, 11, 82], [-8, 78, 60], [18, 102, 0], [42, 70, -90], [40, 28, -90], [64, 0, 6]],
];

export interface Layout {
  W: number;
  H: number;
  /** A pixel of the design. */
  u: number;
  /** Upright: one letter to a band, read down the page. */
  tall: boolean;
}

export function word({ W, H, u, tall }: Layout) {
  const len = tall ? H : W;
  const ends = tall ? BANDS : ENDS;
  const rad = Math.PI / 180;
  const f = (n: number) => +n.toFixed(2);
  const knots: { p: P; dir: P }[] = [];
  /** A point on the page (y down), and the direction there (90 is up). */
  const at = (x: number, y: number, deg: number) => knots.push({ p: [x, -y], dir: [Math.cos(deg * rad), Math.sin(deg * rad)] });
  /** A letter standing at (x, y) on its baseline. The lean and the two scales turn the directions as well. */
  const letter = (ks: Knot[], mid: number, x: number, y: number, sx: number, sy: number, lean: number, high: number) => {
    for (const [a, b, deg] of ks) {
      const up = b > 110 ? 100 + ((b - 100) * (high - 1)) / 1.05 : b;
      const d: P = [Math.cos(deg * rad) * sx + Math.sin(deg * rad) * sy * lean, Math.sin(deg * rad) * sy];
      const l = Math.hypot(...d);
      knots.push({ p: [x + (a - mid) * sx + (up - 50) * sy * lean, up * sy - y], dir: [d[0] / l, d[1] / l] });
    }
  };

  if (tall) {
    // The exit swings back under its letter, drops through the border and comes round into the shoulder of the next one.
// Shorter bands take a smaller hand, not a squashed one.
    const v = Math.min(u, H / 728);
        UPRIGHT.forEach((ks, i) => {
      const top = (ends[i - 1] ?? 0) * H;
      const foot = ends[i] * H;
      const m = i == 2;
      const X = W - (m ? 114 : 104) * u - (W - 390 * u) * 0.32;
      const sx = (m ? 0.86 : 1.08) * v * (1 + (W / u / 390 - 1) * 0.55);
      const base = foot - (i == 4 ? 30 : 47) * v;
      const sy = i == 0 ? 0.7 * v : (base - top - 30 * v) / 100;
      const [first, last] = [X + ks[0][0] * sx, X + ks[ks.length - 1][0] * sx];
      if (i == 0) at(first + 4 * v, -30 * v, -90);
      else at(first - 24 * v, top + 3 * v, -90);
      letter(ks, 0, X, base, sx, sy, 0.1, 1.75);
      if (i == 4) return void at(W + 40 * u, base - 18 * v, 24);
      at(last + 11 * v, base + 12 * v, -92);
      at(last - 26 * v, base + 27 * v, 181);
    });
  } else {
    const slack = H - 836 * u;
    const base = 598 * u + 0.6 * slack;
    const sy = 1.72 * u + slack * 0.0014;
    at(-0.06 * W, base - 22 * sy, 7);
    for (const { mid, at: where, knots: ks } of LETTERS) letter(ks, mid, where * W, base, (W / 1440) * 1.72, sy, 0.26, 2.02);
    at(1.06 * W, base - 40 * sy, 26);
  }

  // Hobby's rule: what a relaxed hand does between two directions.
  const segs = knots.slice(1).map((b, i) => {
    const a = knots[i];
    const [dx, dy] = [b.p[0] - a.p[0], b.p[1] - a.p[1]];
    const d = Math.hypot(dx, dy);
    const turn = (v: P, w: P) => Math.atan2(v[0] * w[1] - v[1] * w[0], v[0] * w[0] + v[1] * w[1]);
    const [t, g] = [turn([dx, dy], a.dir), turn(b.dir, [dx, dy])];
    const reach = (p: number, q: number) => {
      const n = 2 + Math.SQRT2 * (Math.sin(p) - Math.sin(q) / 16) * (Math.sin(q) - Math.sin(p) / 16) * (Math.cos(p) - Math.cos(q));
      const m = 3 * (1 + 0.5 * (Math.sqrt(5) - 1) * Math.cos(p) + 0.5 * (3 - Math.sqrt(5)) * Math.cos(q));
      return Math.min(0.75, Math.max(0.1, n / m)) * d;
    };
    const [r, s] = [reach(t, g), reach(g, t)];
    const c: P[] = [a.p, [a.p[0] + a.dir[0] * r, a.p[1] + a.dir[1] * r], [b.p[0] - b.dir[0] * s, b.p[1] - b.dir[1] * s], b.p];
    let length = 0;
    let [lo, hi] = [Infinity, -Infinity];
    let was = c[0];
    for (let k = 0; k <= 60; k++) {
      const [v, w] = [k / 60, 1 - k / 60];
      const q = [0, 1].map((j) => w ** 3 * c[0][j] + 3 * w * w * v * c[1][j] + 3 * w * v * v * c[2][j] + v ** 3 * c[3][j]) as P;
      length += Math.hypot(q[0] - was[0], q[1] - was[1]);
      const along = tall ? -q[1] : q[0];
      lo = Math.min(lo, along);
      hi = Math.max(hi, along);
      was = q;
    }
    return { c, length, lo, hi };
  });
  const starts = [0];
  segs.forEach((s) => starts.push(starts[starts.length - 1] + s.length));
  const xy = ([x, y]: P) => `${f(x)} ${f(-y)}`;

  // The hand's speed: the tighter the turn, the slower (people write with speed ~ curvature to a negative power).
  const STEP = 3 * u;
  const pts: { q: P; s: number }[] = [];
  segs.forEach((g, i) => {
    const n = Math.max(4, Math.ceil(g.length / STEP));
    let s = starts[i];
    let was = g.c[0];
    for (let k = i ? 1 : 0; k <= n; k++) {
      const [v, w] = [k / n, 1 - k / n];
      const q = [0, 1].map((j) => w ** 3 * g.c[0][j] + 3 * w * w * v * g.c[1][j] + 3 * w * v * v * g.c[2][j] + v ** 3 * g.c[3][j]) as P;
      s += Math.hypot(q[0] - was[0], q[1] - was[1]);
      was = q;
      pts.push({ q, s });
    }
  });
  const way = (i: number) => {
    const [a, b] = [pts[Math.max(0, i - 1)].q, pts[Math.min(pts.length - 1, i + 1)].q];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  /** Where the hand rests, along the line: just short of each border, to change pens. */
  const short = (tall ? 14 : 24) * u;
  const over = ends.slice(0, 4).map((e) => pts.find(({ q }) => (tall ? -q[1] : q[0]) >= e * len - short)!.s);
  const bend = pts.map((_, i) => {
    const [a, b] = [Math.max(0, i - 4), Math.min(pts.length - 1, i + 4)];
    let turn = 0;
    for (let k = a; k < b; k++) {
      const d = way(k + 1) - way(k);
      turn += Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    }
    return turn / Math.max(1, pts[b].s - pts[a].s);
  });
  const size = (tall ? 26 : 60) * u;
  const cost = [0];
  for (let i = 1; i < pts.length; i++) {
    const s = pts[i].s;
    const near = Math.min(s + size * 0.2, ...over.map((o) => Math.abs(s - o)));
    const speed = (bend[i] * size + 0.12) ** -0.42 * Math.min(1, 0.3 + near / size);
    cost.push(cost[i - 1] + (s - pts[i - 1].s) / speed);
  }

  return {
    length: starts[segs.length],
    rests: over,
    /** Where it comes onto the screen. */
    enters: pts.find(({ q }) => (tall ? -q[1] : q[0]) >= 0)!.s,
    /** The whole line in `ms`, resting `beat` at each border: how far along it is at a time, and the way back. */
    rhythm(ms: number, beat: number) {
      const k = (ms - beat * over.length) / cost[cost.length - 1];
      const line: { t: number; s: number }[] = [];
      let rest = 0;
      let next = 0;
      pts.forEach(({ s }, i) => {
        line.push({ t: cost[i] * k + rest, s });
        if (next < over.length && s >= over[next]) {
          next++;
          rest += beat;
          line.push({ t: cost[i] * k + rest, s });
        }
      });
      const look = (from: 't' | 's', to: 't' | 's') => (v: number) => {
        if (v <= 0) return 0;
        let [lo, hi] = [0, line.length - 1];
        if (v >= line[hi][from]) return line[hi][to];
        while (hi - lo > 1) {
          const m = (lo + hi) >> 1;
          if (line[m][from] <= v) lo = m;
          else hi = m;
        }
        const [a, b] = [line[lo], line[hi]];
        return a[to] + ((b[to] - a[to]) * (v - a[from])) / (b[from] - a[from] || 1);
      };
      return { ms, at: look('t', 's'), when: look('s', 't') };
    },
    /** The part of the line that slice `i` can show when it is `extra` wider each side, and `spare` more of it before, `after` more behind. */
    cut(i: number, extra: number, spare: number, after = spare) {
      const [lo, hi] = [(ends[i - 1] ?? 0) * len - extra, ends[i] * len + extra];
      const seen = segs.map((s) => s.hi >= lo && s.lo <= hi);
      let first = seen.indexOf(true);
      let last = seen.lastIndexOf(true);
      const [a, z] = [starts[first] - spare, starts[last + 1] + after];
      while (first > 0 && starts[first] > a) first--;
      while (last < segs.length - 1 && starts[last + 1] < z) last++;
      const run = segs.slice(first, last + 1);
      return {
        d: `M${xy(run[0].c[0])}` + run.map((s) => `C${xy(s.c[1])} ${xy(s.c[2])} ${xy(s.c[3])}`).join(''),
        from: starts[first],
        to: starts[last + 1],
      };
    },
  };
}
