/*
 * Where a teacher's note goes on somebody else's page: in the empty space
 * nearest to what it is about, with an arrow that does not cross the words.
 *
 * Pure geometry. "Empty" comes from the picture of the page (see sheet.ts), so
 * it is what the eye calls empty, whatever the page is built with.
 */
import { arrowLines, random, type Box, type Point } from '../pen';

/** How busy each small square of the page is: 0 is bare paper, 1 is text. */
export interface Grid {
  cell: number;
  cols: number;
  rows: number;
  busy: Float32Array;
}

export interface Want {
  /** What the note is about, with the mark that is drawn round it. */
  target: Box;
  /** The note set on one line, on two, on three: any will do. */
  shapes: { w: number; h: number }[];
  seed: number;
}

export interface Spot extends Box {
  /** Which of the shapes. */
  shape: number;
  bend: number;
  cost: number;
}

interface Candidate extends Spot {
  path: Point[];
}

/** Room kept round a note, and between a note and what it points at (the arrow needs some length). */
const PAD = 9;
const NEAR = 44;
const FAR = 460;
/** A note may touch a hairline or the edge of a card, not a letter: busier squares than this are letters. */
const CLEAN = 0.022;
const LETTER = 0.45;

/** Sum of any rectangle in four look-ups. A box with a letter in it counts as full, however big it is. */
export function totals(g: Grid): (b: Box) => number {
  const w = g.cols + 1;
  const sum = new Float64Array(w * (g.rows + 1));
  for (let y = 0; y < g.rows; y++) {
    let row = 0;
    for (let x = 0; x < g.cols; x++) {
      const v = g.busy[y * g.cols + x];
      row += v > LETTER ? 1e6 : v;
      sum[(y + 1) * w + x + 1] = sum[y * w + x + 1] + row;
    }
  }
  /** How busy the box is on average; off the page counts as full. */
  return (b) => {
    const x0 = Math.floor(b.x / g.cell);
    const y0 = Math.floor(b.y / g.cell);
    const x1 = Math.ceil((b.x + b.w) / g.cell);
    const y1 = Math.ceil((b.y + b.h) / g.cell);
    if (x0 < 0 || y0 < 0 || x1 > g.cols || y1 > g.rows) return 1;
    return Math.min(1, (sum[y1 * w + x1] - sum[y0 * w + x1] - sum[y1 * w + x0] + sum[y0 * w + x0]) / Math.max(1, (x1 - x0) * (y1 - y0)));
  };
}

export const grow = (b: Box, by: number): Box => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by });
export const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const within = (p: Point, b: Box) => p[0] > b.x && p[0] < b.x + b.w && p[1] > b.y && p[1] < b.y + b.h;

/** The gap between two boxes, edge to edge. */
export function gap(a: Box, b: Box): number {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

function candidates(g: Grid, share: (b: Box) => number, want: Want): Candidate[] {
  const step = 10;
  const found: Omit<Candidate, 'path' | 'bend'>[] = [];
  const t = want.target;
  want.shapes.forEach((s, shape) => {
    for (let y = Math.max(PAD, t.y - FAR - s.h); y < t.y + t.h + FAR; y += step) {
      for (let x = Math.max(PAD, t.x - FAR - s.w); x < t.x + t.w + FAR; x += step) {
        const b = { x, y, w: s.w, h: s.h };
        const d = gap(b, t);
        if (d < NEAR || d > FAR) continue;
        const busy = share(grow(b, PAD));
        if (busy > CLEAN) continue;
        // Close is good; so is level with it, or squarely above or below.
        const off = Math.min(Math.abs(y + s.h / 2 - t.y - t.h / 2) / 260, Math.abs(x + s.w / 2 - t.x - t.w / 2) / 420);
        found.push({ ...b, shape, cost: Math.max(0, d - 70) / 90 + off + busy * 55 + shape * 0.25 });
      }
    }
  });
  found.sort((a, b) => a.cost - b.cost);
  // The best few of every neighbourhood, so there is a choice when notes compete.
  const seen = new Map<string, number>();
  const some = found.filter((c) => {
    const k = `${Math.round(c.x / 70)},${Math.round(c.y / 50)}`;
    const n = seen.get(k) ?? 0;
    seen.set(k, n + 1);
    return n < 2;
  }).slice(0, 260);

  const out: Candidate[] = [];
  for (const c of some) {
    for (const bend of [0.18, -0.18]) {
      const [path, ...head] = arrowLines(c, t, { bend, gap: 8 }, random(want.seed));
      const at = (p: Point) => {
        const [cx, cy] = [Math.floor(p[0] / g.cell), Math.floor(p[1] / g.cell)];
        return cx < 0 || cy < 0 || cx >= g.cols || cy >= g.rows ? 1 : g.busy[cy * g.cols + cx];
      };
      let hit = 0;
      let n = 0;
      for (const p of path) {
        // The last stretch has to reach the word, through whatever stands beside it.
        if (Math.hypot(p[0] - path[path.length - 1][0], p[1] - path[path.length - 1][1]) < 16) continue;
        n++;
        hit += at(p);
      }
      // A head on the word next door seems to point at that one.
      const tip = head.flat();
      const wrong = tip.reduce((sum, p) => sum + at(p), 0) / tip.length;
      out.push({ ...c, bend, path, cost: c.cost + (n ? (hit / n) * 7 : 0) + Math.min(4, hit * 0.2) + wrong * 2 });
    }
  }
  return out.sort((a, b) => a.cost - b.cost);
}

/**
 * A place for every note, or null where the page has none. `taken` is what
 * notes and arrows both keep off: the marks themselves, and the score.
 */
export function place(g: Grid, wants: Want[], taken: Box[] = []): (Spot | null)[] {
  const share = totals(g);
  const lists = wants.map((w) => candidates(g, share, w));
  const clear = (c: Candidate, others: (Candidate | null)[], own: Box) => {
    const room = grow(c, PAD);
    if (taken.some((t) => overlap(room, t))) return false;
    if (c.path.some((p) => taken.some((t) => t !== own && !overlap(own, t) && within(p, t)))) return false;
    return others.every((o) => {
      if (!o) return true;
      if (overlap(room, grow(o, PAD))) return false;
      if (c.path.some((p) => within(p, grow(o, 5))) || o.path.some((p) => within(p, grow(c, 5)))) return false;
      // Two arrows never touch.
      return !c.path.some((p, i) => i % 3 == 0 && o.path.some((q, j) => j % 3 == 0 && Math.hypot(p[0] - q[0], p[1] - q[1]) < 12));
    });
  };

  // Whoever has least choice goes first; then a few other orders, and the best result wins.
  const first = wants.map((_, i) => i).sort((a, b) => lists[a].length - lists[b].length);
  const rnd = random(7);
  let best: (Candidate | null)[] = wants.map(() => null);
  let bestCost = Infinity;
  for (let round = 0; round < 24; round++) {
    const order = round ? first.map((i) => [rnd(), i]).sort((a, b) => a[0] - b[0]).map((q) => q[1]) : first;
    const got: (Candidate | null)[] = wants.map(() => null);
    let cost = 0;
    for (const i of order) {
      got[i] = lists[i].find((c) => clear(c, got, wants[i].target)) ?? null;
      cost += got[i]?.cost ?? 1000;
    }
    if (cost < bestCost) [best, bestCost] = [got, cost];
  }
  return best.map((c) => c && { x: c.x, y: c.y, w: c.w, h: c.h, shape: c.shape, bend: c.bend, cost: c.cost });
}

/** A clean spot as near as can be to where the box would like to stand. */
export function nearest(g: Grid, want: Box, taken: Box[], reach: { x: number; y: number }): Box | null {
  const share = totals(g);
  let best: Box | null = null;
  let least = Infinity;
  for (let y = Math.max(PAD, want.y - reach.y); y <= want.y + reach.y; y += 8) {
    for (let x = Math.max(PAD, want.x - reach.x); x <= want.x + reach.x; x += 8) {
      const d = Math.hypot(x - want.x, (y - want.y) * 1.5);
      if (d >= least) continue;
      const b = { x, y, w: want.w, h: want.h };
      if (share(grow(b, PAD)) > CLEAN || taken.some((t) => overlap(grow(b, PAD), t))) continue;
      [best, least] = [b, d];
    }
  }
  return best;
}

/** Break a note into `n` lines of about the same length. */
export function wrap(text: string, n: number): string[] | null {
  const words = text.trim().split(/\s+/);
  if (n > words.length) return null;
  let best: string[] | null = null;
  const go = (from: number, left: number, lines: string[]) => {
    if (left == 1) {
      const all = [...lines, words.slice(from).join(' ')];
      // As even as can be, but rather at the end of a sentence than in the middle of one.
      const long = (l: string[]) => Math.max(...l.map((s) => s.length)) - 4 * l.slice(0, -1).filter((s) => /[.,!?:;]$/.test(s)).length;
      if (!best || long(all) < long(best)) best = all;
      return;
    }
    for (let i = from + 1; i <= words.length - left + 1; i++) go(i, left - 1, [...lines, words.slice(from, i).join(' ')]);
  };
  go(0, n, []);
  return best;
}
