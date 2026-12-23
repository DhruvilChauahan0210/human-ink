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
import { drift, pen, resample, type Point, type Stroke } from './pen';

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

export const TOOLS: Record<Exclude<PenTool, 'ink'>, Tool> = {
  fountain: { width: 1.15, color: '#1b2f8f', font: `"La Belle Aurore", ${FALLBACK}`, size: 1.1 },
  pencil: {
    width: 1.1, color: '#3b3d42', font: `"Long Cang", ${FALLBACK}`, size: 1.25,
    // Fine tooth: the paper shows through wherever the lead skipped.
    grain: (seed) =>
      `<feTurbulence type="fractalNoise" baseFrequency=".78" numOctaves="3" seed="${seed}" result="n"/>` +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -3.6 2.72" result="t"/>' +
      '<feComposite in="SourceGraphic" in2="t" operator="in"/>',
  },
  marker: { width: 2, color: '#15161a', font: `"Zhi Mang Xing", ${FALLBACK}`, size: 1.3, blend: 'multiply' },
  brush: {
    width: 2.9, color: '#d8321a', font: `"Zhi Mang Xing", ${FALLBACK}`, size: 1.3,
    // The hairs leave a slightly torn edge.
    grain: (seed, w) =>
      `<feTurbulence type="fractalNoise" baseFrequency=".05 .09" numOctaves="1" seed="${seed}" result="n"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="n" scale="${clamp(w * 0.1, 1, 3).toFixed(1)}" xChannelSelector="R" yChannelSelector="G"/>`,
  },
  chalk: {
    width: 2.4, color: '#f6f3ea', font: `"Long Cang", ${FALLBACK}`, size: 1.25,
    grain: (seed, w) =>
      `<feTurbulence type="fractalNoise" baseFrequency=".34" numOctaves="3" seed="${seed}" result="n"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="n" scale="${clamp(w * 0.5, 2, 7).toFixed(1)}" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
      '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -5.200 3.700" result="t"/>' +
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

function survey(points: Point[]): Path {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const way = points.map((_, i): Point => {
    const a = points[Math.max(0, i - 2)];
    const b = points[Math.min(points.length - 1, i + 2)];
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

/** Lay `line` down with a tool. The strands are drawn together, each to the same share of its length. */
export function lay(line: Point[], tool: Exclude<PenTool, 'ink'>, width: number, roughness: number, rnd: () => number): Strand[] {
  // The hand is the same whatever it holds: tremor from the plain pen, then the tool.
  const hand = pen(line, { width: Math.max(3, width * 0.5), roughness }, rnd);
  const p = survey(resample(hand.points, clamp(width * 0.3, 2, 5)));
  const { at, length, way } = p;
  const W = width / 2;
  const noise = (step: number) => {
    const d = drift(rnd, step);
    return at.map((s) => d(s));
  };
  const from = (i: number, n: number) => clamp(at[i] / Math.max(1, Math.min(n, length * 0.3)));
  const to = (i: number, n: number) => clamp((length - at[i]) / Math.max(1, Math.min(n, length * 0.4)));

  if (tool == 'fountain') {
    // A broad nib held at 42 degrees: hairline along it, full width across it. Ink pools where the pen rests.
    const nib = (-42 * Math.PI) / 180;
    const press = noise(60);
    const w = at.map((_, i) => {
      const across = Math.abs(way[i][0] * Math.sin(nib) - way[i][1] * Math.cos(nib));
      return W * (0.24 + 1.16 * across ** 1.25) * (1 + press[i] * 0.12) * (0.75 + 0.25 * from(i, width * 2)) * (0.3 + 0.7 * to(i, width * 9) ** 0.7);
    });
    const smooth = w.map((_, i) => (w[Math.max(0, i - 2)] + w[Math.max(0, i - 1)] + w[i] + w[Math.min(w.length - 1, i + 1)] + w[Math.min(w.length - 1, i + 2)]) / 5);
    const wet = noise(90);
    return [
      strand(p, () => 0, (i) => smooth[i], 0.9),
      strand(p, () => 0, (i) => smooth[i] * clamp(0.5 + wet[i] * 0.55 + (1 - from(i, width * 5)) * 0.7) * 0.86, 0.45),
    ];
  }

  if (tool == 'pencil') {
    // The lead goes over nearly the same place a few times; every pass misses a little.
    const press = noise(52);
    return Array.from({ length: 6 }, (_, k) => {
      const wander = noise(70 + k * 17);
      const skip = noise(24);
      const side = ((k - 2.5) / 2.5) * W * 0.62;
      const late = k * 0.35;
      return strand(
        p,
        (i) => side + wander[i] * W * 0.34,
        (i) => W * (0.4 + press[i] * 0.12 + skip[i] * 0.16) * from(i, 8 + late * 22) ** 0.6 * (0.2 + 0.8 * to(i, 30 + rnd() * 6)),
        0.62,
      );
    });
  }

  if (tool == 'marker') {
    // A chisel tip: even body, a darker rim where the ink gathers, a blot where it lands and stops.
    const press = noise(80);
    const body = (i: number) => {
      const worn = W * 0.75;
      const d = Math.max(0, worn - Math.min(at[i], length - at[i]));
      return W * (1 + press[i] * 0.05) - worn * 0.55 + Math.sqrt(worn * worn - d * d) * 0.55;
    };
    const dry = noise(120);
    return [
      strand(p, () => 0, body, 0.88),
      strand(p, (i) => body(i) - W * 0.13, (i) => W * 0.13 * from(i, W) * to(i, W), 0.4),
      strand(p, (i) => -body(i) + W * 0.13, (i) => W * 0.13 * from(i, W) * to(i, W), 0.4),
      strand(p, (i) => press[i] * W * 0.3, (i) => W * 0.34 * clamp(0.4 + dry[i]), 0.28),
    ];
  }

  if (tool == 'chalk') {
    const press = noise(44);
    const crumb = noise(9);
    return [
      strand(p, (i) => crumb[i] * W * 0.1, (i) => W * (0.86 + press[i] * 0.2 + crumb[i] * 0.12) * (0.7 + 0.3 * from(i, W)) * (0.65 + 0.35 * to(i, width * 3)), 0.8),
      strand(p, (i) => press[i] * W * 0.4, (i) => W * (0.5 + crumb[i] * 0.2) * to(i, width * 2), 0.6),
    ];
  }

  // A loaded round brush: presses into a turn and down the page, then runs dry, hair by hair.
  const press = noise(90);
  const belly = at.map((s, i) => {
    const down = way[i][1] > 0 ? way[i][1] * 0.3 : way[i][1] * 0.12;
    const swell = Math.sin(clamp(s / length) * Math.PI) ** 0.5;
    return W * (0.62 + swell * 0.3 + down + press[i] * 0.16) * (0.25 + 0.75 * from(i, width * 1.6) ** 0.7);
  });
  const hairs = clamp(Math.round(width * 0.9), 7, 22);
  // Drier the farther it has gone since the last dip.
  const reach = Math.max(width * 14, 260, length * 0.82);
  const out = Array.from({ length: hairs }, (_, k) => {
    const x = (k / (hairs - 1)) * 2 - 1;
    const gap = noise(38 + rnd() * 50);
    const load = 0.72 + rnd() * 0.75 - Math.abs(x) * 0.22;
    const stop = length * (0.93 + rnd() * 0.07) - Math.abs(x) * width * 0.9;
    const start = (Math.abs(x) * 0.5 + rnd() * 0.25) * W;
    const hair = (W / hairs) * 1.95;
    return strand(
      p,
      (i) => x * belly[i] * 0.94,
      (i) => {
        if (at[i] < start) return 0;
        const dry = clamp((load - at[i] / reach) * 2.4 + 0.8 + gap[i] * 0.62);
        return hair * (belly[i] / W) * dry * clamp((stop - at[i]) / (width * 1.4)) ** 0.6;
      },
    );
  });
  return out;
}
