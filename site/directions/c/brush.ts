/* A very wide loaded brush. Every hair is a thin polygon of its own, with its own load of paint. */
import { cubic, drift, random, resample, type Point } from '../../../src/pen';

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const soft = (t: number) => t * t * (3 - 2 * t);

export interface Hair { x: Float32Array; y: Float32Array; nx: Float32Array; ny: Float32Array; half: Float32Array; tone: number; late: number }
export interface Sweep { hairs: Hair[]; n: number; lag: number }

/** Lay one sweep along a curve. `dry` is how much of its end runs out of paint, `start` how raggedly it lands (both in brush widths). */
export function sweep(path: Point[], width: number, seed: number, dry = 1.4, start = 0.35): Sweep {
  const rnd = random(seed);
  const pts = resample([path[0], ...cubic(path[0], path[1], path[2], path[3], 4)], Math.max(6, width / 36));
  const n = pts.length;
  const at = [0];
  for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = at[n - 1];
  const way = pts.map((_, i) => {
    const [a, b] = [pts[Math.max(0, i - 3)], pts[Math.min(n - 1, i + 3)]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
  const count = Math.round(clamp(width * 0.5, 40, 320));
  // Hairs stick together in clumps: the load, the ends and the gaps go by clump first, by hair second.
  const clump = drift(rnd, 5.5);
  const land = drift(rnd, 9);
  const press = drift(rnd, width * 1.3);
  // Mid-stroke the tip is not a straight edge either: some hairs trail.
  const lag = (width * 0.55) / Math.max(6, width / 36);
  const hairs = Array.from({ length: count }, (_, k): Hair => {
    const u = ((k + (rnd() - 0.5) * 0.9) / (count - 1)) * 2 - 1;
    const edge = Math.abs(u);
    const c = clump(k);
    const wander = drift(rnd, 90 + rnd() * 120);
    // The outermost hairs shiver: little ridges along the side of the stroke.
    const rim = clamp((edge - 0.95) / 0.03);
    const ridge = drift(rnd, width * (0.045 + rnd() * 0.09));
    const gap = drift(rnd, 50 + rnd() * 130);
    const stray = edge > 0.93 ? (rnd() - 0.3) * width * 0.012 * Math.sign(u) : 0;
    const from = width * start * (0.45 * edge ** 2 + 0.4 * (land(k) * 0.5 + 0.5) + 0.22 * rnd());
    const to = L - width * dry * (0.08 + 0.46 * (c * 0.5 + 0.5) + 0.3 * rnd() ** 1.6 + 0.16 * edge ** 3);
    const base = (width / count) * (1.3 + rnd() * 0.5);
    const h: Hair = { x: new Float32Array(n), y: new Float32Array(n), nx: new Float32Array(n), ny: new Float32Array(n), half: new Float32Array(n), tone: Math.floor(clamp((c * 0.7 + rnd() * 0.9 + 0.25) * 2, 0, 2.99)), late: Math.round(lag * clamp(0.3 * edge ** 2 + 0.3 * (land(k + 40) * 0.5 + 0.5) + 0.4 * rnd())) };
    for (let i = 0; i < n; i++) {
      const s = at[i];
      const off = (u * width * (1 + press(s) * 0.05) * (0.9 + 0.1 * soft(clamp(s / width)))) / 2 + wander(s) * (width / count) * 0.9 + stray + rim * ridge(s) * width * 0.009;
      const [wx, wy] = way[i];
      h.x[i] = pts[i][0] - wy * off;
      h.y[i] = pts[i][1] + wx * off;
      h.nx[i] = -wy;
      h.ny[i] = wx;
      if (s < from || s > to) continue;
      // Thinner and gappier toward the end, and always along the rim.
      const spent = clamp((s - (L - width * dry * 1.5)) / (width * dry * 1.5));
      const thirst = spent * (0.95 - c * 0.35) + clamp((edge - 0.86) / 0.14) * 0.42;
      const wet = clamp(1.5 - thirst * 1.35 + gap(s) * (0.07 + thirst * 1.15));
      h.half[i] = base * (1 + rim * 0.5) * wet * clamp((s - from) / (width * 0.05)) ** 0.5 * clamp((to - s) / Math.min(width * 0.35, width * dry * 0.6 + 10)) ** 0.6;
    }
    return h;
  });
  return { hairs, n, lag: Math.ceil(lag) };
}

/** Add the part of a sweep between two points along it to the current path. */
export function trace(ctx: CanvasRenderingContext2D, s: Sweep, a: number, b: number, tone = -1) {
  const tip = (t: number, h: Hair) => Math.min(s.n - 1, Math.max(0, Math.floor(t * (s.n - 1 + s.lag)) - h.late));
  ctx.beginPath();
  for (const h of s.hairs) {
    if (tone >= 0 && h.tone != tone) continue;
    const [i0, i1] = [Math.max(0, tip(a, h) - 7), tip(b, h)];
    // While it moves, every hair ends in a point.
    const half = (i: number) => h.half[i] * (b < 1 ? Math.min(1, (i1 - i) / 6) : 1);
    for (let i = i0; i < i1; i++) {
      if (h.half[i] < 0.05 && h.half[i + 1] < 0.05) continue;
      let j = i;
      while (j < i1 && (h.half[j + 1] >= 0.05 || j == i)) j++;
      ctx.moveTo(h.x[i] + h.nx[i] * half(i), h.y[i] + h.ny[i] * half(i));
      for (let q = i + 1; q <= j; q++) ctx.lineTo(h.x[q] + h.nx[q] * half(q), h.y[q] + h.ny[q] * half(q));
      for (let q = j; q >= i; q--) ctx.lineTo(h.x[q] - h.nx[q] * half(q), h.y[q] - h.ny[q] * half(q));
      ctx.closePath();
      i = j - 1;
      if (j <= i) i = j;
    }
  }
}

/** The brush in the visitor's hand: it lags a little, presses when it moves and lifts as it slows. */
export class HandBrush {
  private x = 0; private y = 0; private tx = 0; private ty = 0;
  private angle = 0; private press = 0; private down = false; private run = 0; private idle = 0;
  private hairs: { u: number; need: number; load: number; w: number; tone: number; gap: (s: number) => number; px: number; py: number; on: boolean }[] = [];
  constructor(private width: number, seed = 11) { this.size(width, seed); }
  size(width: number, seed = 11) {
    this.width = width;
    const rnd = random(seed);
    const n = Math.round(clamp(width * 0.5, 44, 110));
    const clump = drift(rnd, 4.5);
    this.hairs = Array.from({ length: n }, (_, k) => {
      const u = ((k + (rnd() - 0.5) * 0.9) / (n - 1)) * 2 - 1;
      return { u, need: clamp(0.12 + Math.abs(u) ** 2 * 0.4 + (clump(k) + 1) * 0.16 + rnd() * 0.16), load: 0.75 + rnd() * 0.6 - clump(k) * 0.3, w: (width / n) * (1.7 + rnd() * 1.1), tone: Math.floor(clamp((clump(k) * 0.7 + rnd() * 0.9 + 0.25) * 2, 0, 2.99)), gap: drift(rnd, 40 + rnd() * 90), px: 0, py: 0, on: false };
    });
  }
  to(x: number, y: number) {
    this.tx = x; this.ty = y; this.idle = 0;
    if (this.down) return;
    this.x = x; this.y = y; this.down = true; this.run = 0; this.press = 0;
    this.hairs.forEach((h) => (h.on = false));
  }
  lift() { this.down = false; }
  /** One frame. Hands every bit of hair that touched to `put`; false when the brush is at rest. */
  step(ms: number, put: (x0: number, y0: number, x1: number, y1: number, w: number, tone: number) => void): boolean {
    if (!this.down) return false;
    const parts = 3;
    const k = 1 - Math.exp(-ms / parts / 55);
    let moved = 0;
    for (let q = 0; q < parts; q++) {
      const [dx, dy] = [(this.tx - this.x) * k, (this.ty - this.y) * k];
      const d = Math.hypot(dx, dy);
      moved += d;
      this.x += dx; this.y += dy; this.run += d;
      if (d > 0.05) {
        // Across the way it goes. A brush pulled back does not turn round.
        let turn = Math.atan2(dy, dx) - this.angle;
        turn -= Math.PI * Math.round(turn / Math.PI);
        this.angle += this.run < 14 ? turn : turn * clamp(d / 26);
      }
      const speed = (d / (ms / parts)) * 1.5 * Math.max(1, 190 / this.width);
      this.press += (clamp(speed) - this.press) * clamp(ms / parts / 45);
      const [cx, cy] = [-Math.sin(this.angle), Math.cos(this.angle)];
      const spread = (this.width / 2) * (0.72 + 0.28 * this.press);
      const reach = this.width * 11;
      for (const h of this.hairs) {
        const [x, y] = [this.x + cx * h.u * spread, this.y + cy * h.u * spread];
        const wet = clamp((this.press - h.need) * 3.2) * clamp((h.load + 0.35 - (this.run / reach) * 0.8) * 1.6 + h.gap(this.run) * 0.55);
        if (h.on && wet > 0.06) put(h.px, h.py, x, y, h.w * wet, h.tone);
        h.px = x; h.py = y; h.on = true;
      }
    }
    this.idle += ms;
    if (moved < 0.25 && this.press < 0.05 && this.idle > 180) { this.down = false; return false; }
    return true;
  }
}
