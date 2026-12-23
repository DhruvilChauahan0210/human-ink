/*
 * What the hand is holding. ./pen turns a line into the plain ink of 0.1; the
 * tools here lay the same line down as a fountain nib, a pencil, a felt marker,
 * a loaded brush or a stick of chalk would: each stroke is a bundle of strands
 * with their own weight, gaps and ends. Vector all the way, so it holds at any
 * size; the tooth of the paper is an SVG filter, made at the screen's own
 * resolution.
 *
 * Pure geometry, and one string of SVG per tool. No DOM.
 */
import { drift, pen, random, resample, type Point, type Stroke } from './pen';

export type PenTool = 'ink' | 'fountain' | 'pencil' | 'marker' | 'brush' | 'chalk';

export interface Strand extends Stroke {
  opacity: number;
}

export interface Tool {
  /** Its line beside the plain pen's, for the same text. */
  width: number;
  /** Its colour when none is given. */
  color: string;
  /** The hand it writes notes in, and how big that hand writes beside the plain one. */
  font: string;
  size: number;
  blend?: string;
  /** Inside of an SVG filter, given a seed. */
  grain?: (seed: number, width: number) => string;
}

const FALLBACK = '"Segoe Print", "Bradley Hand", cursive';
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/**
 * Wet ink, for a filter: the whole stroke at `floor` strength, up to `more` stronger in soft patches
 * a few stroke widths long, and `rim` stronger along its edges. Made from the finished shape, so
 * nothing inside the stroke has an outline.
 */
const shade = (seed: number, w: number, patch: number, floor: number, more: number, rim = 0) =>
  `<feTurbulence type="fractalNoise" baseFrequency="${(patch / clamp(w, 6, 60) / 2).toFixed(4)}" numOctaves="2" seed="${seed}" result="n"/>` +
  `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${more} ${floor - more * 0.25}" result="t"/>` +
  (rim
    ? `<feGaussianBlur in="SourceAlpha" stdDeviation="${clamp(w * 0.07, 0.6, 6).toFixed(2)}" result="b"/><feComposite in="t" in2="b" operator="arithmetic" k2="1" k3="${-rim}" k4="${rim * 0.9}" result="t"/>`
    : '') +
  '<feComposite in="SourceGraphic" in2="t" operator="in"/>';

export const TOOLS: Record<Exclude<PenTool, 'ink'>, Tool> = {
  fountain: {
    width: 1.7, color: '#1b2f8f', font: `"La Belle Aurore", ${FALLBACK}`, size: 1.1,
    // Ink dries darker where more of it stood: slow, soft patches, and never an edge.
    grain: (seed, w) => shade(seed, w, 1.1, 0.84, 0.42),
  },
  pencil: {
    width: 1.1, color: '#3b3d42', font: `"Long Cang", ${FALLBACK}`, size: 1.25,
    // The tooth of the paper lightens the lead, it never cuts it to dots.
    grain: (seed, w) =>
      `<feTurbulence type="fractalNoise" baseFrequency="${w > 20 ? 0.83 : 1.27}" numOctaves="2" seed="${seed}" result="n"/>` +
      `<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${w > 14 ? '-1.3 1.4' : '-1.6 1.6'}" result="t"/>` +
      '<feComposite in="SourceGraphic" in2="t" operator="in"/>',
  },
  marker: {
    width: 2, color: '#15161a', font: `"Zhi Mang Xing", ${FALLBACK}`, size: 1.3, blend: 'multiply',
    // A felt tip lays down evenly; a little more ink gathers along the rim.
    grain: (seed, w) => shade(seed, w, 0.5, 0.86, 0.2, 0.16),
  },
  brush: {
    width: 2.9, color: '#d8321a', font: `"Zhi Mang Xing", ${FALLBACK}`, size: 1.3,
    // The hairs leave a slightly torn edge.
    grain: (seed, w) =>
      `<feTurbulence type="fractalNoise" baseFrequency=".05 .09" numOctaves="1" seed="${seed}" result="n"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="n" scale="${clamp(w * 0.1, 1, 3).toFixed(1)}" xChannelSelector="R" yChannelSelector="G"/>`,
  },
  chalk: {
    width: 2.4, color: '#f6f3ea', font: `"Long Cang", ${FALLBACK}`, size: 1.25,
    // Dust: a fine tooth, and slow patches where the stick bore down harder.
    grain: (seed, w) =>
      `<feTurbulence type="fractalNoise" baseFrequency="${w > 20 ? 0.42 : 0.67}" numOctaves="3" seed="${seed}" result="n"/>` +
      `<feTurbulence type="fractalNoise" baseFrequency="${(0.9 / clamp(w, 8, 40)).toFixed(3)}" numOctaves="2" seed="${seed + 9}" result="m"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="n" scale="${clamp(w * 0.3, 2, 8).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
      '<feComposite in="n" in2="m" operator="arithmetic" k2=".7" k3=".3" result="c"/>' +
      '<feColorMatrix in="c" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -6 3.900" result="t"/>' +
      '<feComposite in="d" in2="t" operator="in"/>',
  },
};

interface Path {
  points: Point[];
  at: number[];
  length: number;
  /** Unit direction at each point. */
  way: Point[];
}

/** `turn`: how many points the tip takes to swing round, more for a wide one. */
function survey(points: Point[], turn = 3): Path {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const way = points.map((_, i): Point => {
    const a = points[Math.max(0, i - turn)];
    const b = points[Math.min(points.length - 1, i + turn)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  });
  return { points, at, length: at[at.length - 1] || 0, way };
}

/** A strand: the path moved sideways by `off`, as wide as `half` says. */
function strand(p: Path, off: (i: number) => number, half: (i: number) => number, opacity = 1): Strand {
  const points = p.points.map((q, i): Point => [q[0] - p.way[i][1] * off(i), q[1] + p.way[i][0] * off(i)]);
  const s = survey(points);
  return { points, at: s.at, length: s.length, half: points.map((_, i) => Math.max(0, half(i))), flat: false, opacity };
}

/** A running mean, `n` points to each side. */
function soften(v: number[], n: number): number[] {
  const sum = [0];
  v.forEach((x, i) => sum.push(sum[i] + x));
  return v.map((_, i) => {
    const a = Math.max(0, i - n);
    const b = Math.min(v.length, i + n + 1);
    return (sum[b] - sum[a]) / (b - a);
  });
}

/** Lay `line` down with a tool. The strands are drawn together, each to the same share of its length. */
export function lay(line: Point[], tool: Exclude<PenTool, 'ink'>, width: number, roughness: number, rnd: () => number): Strand[] {
  // Every source of chance gets its own, so that a line still being drawn keeps the look it already has.
  const own = () => random((rnd() * 2 ** 31) | 0);
  // The hand is the same whatever it holds: tremor from the plain pen, then the tool.
  const hand = pen(line, { width: Math.max(3, width * 0.5), roughness }, own());
  const step = clamp(width * 0.12, 1.6, 3);
  const p = survey(resample(hand.points, step), clamp(Math.round((width * 0.28) / step), 3, 14));
  const { at, length, way } = p;
  const W = width / 2;
  const noise = (step: number) => {
    const d = drift(own(), step);
    return at.map((s) => d(s));
  };
  const from = (i: number, n: number) => clamp(at[i] / Math.max(1, Math.min(n, length * 0.3)));
  const to = (i: number, n: number) => clamp((length - at[i]) / Math.max(1, Math.min(n, length * 0.4)));

  if (tool == 'fountain') {
    // A flexible nib: it opens on the way down and closes to a hairline on the way up. Ink pools where it rests.
    const nib = (-42 * Math.PI) / 180;
    const press = noise(60);
    const w = at.map((_, i) => {
      const across = Math.abs(way[i][0] * Math.sin(nib) - way[i][1] * Math.cos(nib));
      const down = Math.max(0, way[i][1]) ** 1.3;
      return W * (0.17 + 0.34 * across + 0.78 * down) * (1 + press[i] * 0.12) * (0.75 + 0.25 * from(i, width * 2)) * (0.3 + 0.7 * to(i, width * 9) ** 0.7);
    });
    // The nib opens and closes over a distance, never at a point.
    const give = Math.max(2, Math.round((width * 0.55) / step));
    const smooth = soften(soften(w, give), give);
    return [strand(p, () => 0, (i) => smooth[i])];
  }

  if (tool == 'pencil') {
    // Graphite is laid in thin passes that run with the stroke: most of them near the middle, the
    // outer ones faint and broken, so the edge is only ever the end of a few hairs.
    const press = noise(64);
    const n = clamp(Math.round(width * 3), 12, 90);
    const lead = clamp((width / n) * 1.5, 0.4, 1.3);
    return Array.from({ length: n }, () => {
      const wander = noise(60 + rnd() * 140);
      const skip = noise(8 + rnd() * 26);
      // Two throws of the dice: the middle comes up most.
      const side = (rnd() + rnd() - 1) * W * 0.98;
      const out = Math.abs(side) / W;
      const late = rnd() * width * (0.25 + out);
      const early = rnd() * width * (0.5 + out * 1.5);
      return strand(
        p,
        (i) => side + wander[i] * W * 0.18,
        (i) => {
          const s = at[i];
          if (s < late || s > length - early) return 0;
          return lead * clamp(0.74 - out * 0.85 + press[i] * 0.3 + skip[i] * 1.35, 0, 1.6) * clamp((s - late) / 6) * clamp((length - early - s) / 14);
        },
        0.62 - out * 0.22,
      );
    });
  }

  if (tool == 'marker') {
    // A chisel tip: an even body that lands and lifts with worn corners.
    const press = noise(80);
    const worn = W * 0.75;
    return [
      strand(p, () => 0, (i) => {
        const d = Math.max(0, worn - Math.min(at[i], length - at[i]));
        return W * (0.78 + press[i] * 0.05 + 0.22 * Math.sqrt(1 - (d / worn) ** 2));
      }),
    ];
  }

  if (tool == 'chalk') {
    const press = noise(44);
    const crumb = noise(9);
    const n = clamp(Math.round(width / 2.4), 3, 22);
    // The stick's flat drags: a thin even layer, and streaks along the way.
    return [
      strand(p, (i) => crumb[i] * W * 0.05, (i) => W * (0.88 + press[i] * 0.1 + crumb[i] * 0.07) * (0.7 + 0.3 * from(i, W)) * (0.7 + 0.3 * to(i, width)), 0.62),
      ...Array.from({ length: n }, (_, k) => {
        const drag = noise(30 + rnd() * 60);
        const x = (k / (n - 1)) * 2 - 1;
        return strand(p, (i) => x * W * 0.8, (i) => (W / n) * clamp(0.75 + drag[i] * 1.1, 0, 1.5) * from(i, 4 + rnd() * W) * to(i, W + rnd() * W), 0.8);
      }),
    ];
  }

  // A loaded round brush: presses into a turn and down the page, then runs dry, hair by hair.
  const press = noise(90);
  const belly = at.map((s, i) => {
    const down = way[i][1] > 0 ? way[i][1] * 0.3 : way[i][1] * 0.12;
    const swell = Math.sin(clamp(s / length) * Math.PI) ** 0.5;
    return W * (0.62 + swell * 0.3 + down + press[i] * 0.16) * (0.25 + 0.75 * from(i, width * 1.6) ** 0.7);
  });
  const hairs = clamp(Math.round(width * 0.6), 9, 64);
  // Drier the farther it has gone since the last dip.
  const reach = Math.max(width * 14, 260, length * 0.82);
  const out = Array.from({ length: hairs }, (_, k) => {
    const x = (k / (hairs - 1)) * 2 - 1;
    const gap = noise(38 + rnd() * 50);
    const load = 0.72 + rnd() * 0.75 - Math.abs(x) * 0.22;
    const stop = length * (0.93 + rnd() * 0.07) - Math.abs(x) * width * 0.9;
    const start = (Math.abs(x) * 0.5 + rnd() * 0.25) * W;
    const hair = (W / hairs) * 1.75;
    // Paint sits unevenly among the hairs, so the stroke is never one flat tone.
    const thin = rnd() < 0.3 ? 0.5 : 0;
    return strand(
      p,
      (i) => x * belly[i] * 0.94,
      (i) => {
        if (at[i] < start) return 0;
        const dry = clamp((load - at[i] / reach) * 2.4 + 0.8 + gap[i] * (0.62 + thin));
        return hair * (belly[i] / W) * dry * clamp((stop - at[i]) / (width * 1.4)) ** 0.6;
      },
      0.84 + rnd() * 0.16,
    );
  });
  return out;
}

/** How far the ink of `strands` reaches from their line: uncovering this much of it draws them all at once. */
export function reach(strands: Strand[]): Stroke {
  const [s] = strands;
  const mid = s.points.map((_, i): Point => {
    let [x, y] = [0, 0];
    for (const q of strands) (x += q.points[i][0]), (y += q.points[i][1]);
    return [x / strands.length, y / strands.length];
  });
  const at = survey(mid).at;
  const half = mid.map((m, i) => 2 + Math.max(...strands.map((q) => Math.hypot(q.points[i][0] - m[0], q.points[i][1] - m[1]) + q.half[i])));
  return { points: mid, at, length: at[at.length - 1] || 0, half, flat: false, opacity: 1 } as Strand;
}
