/*
 * The example on the line: "human" and a flourish, in one stroke of the hand.
 * Knots the pen passes through, x and height above the line, with the way it is
 * going in degrees; Hobby's rule finds the relaxed curve between two of them.
 */
type Knot = [x: number, y: number, dir: number];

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
  // a
  [543, 44, 86], [588, 97.5, 2], [611, 91, -28], [611.2, 91.3, 62], [611, 91.6, 152], [588, 98, 182], [542, 42, -90], [568, -1, 0],
  [621, 97, 74], [621.4, 97.4, -10], [621.7, 97, -90], [620, 30, -90], [644, -1, 0],
  // n
  [701, 99, 0], [721, 66, -90], [717, 1, -91],
  [717.3, 0.6, 0], [717.6, 1, 88], [745, 78, 60], [777, 102, 0], [801, 70, -90], [798, 28, -90], [832, -4, 8],
  // Away, round, and back under the lot.
  [960, 70, 40], [1010, 128, 100], [972, 142, 215], [900, 20, -112], [780, -38, 184], [560, -34, 178],
];

const SLANT = 0.32;

/** Path data for sketch(): `x` along and the line at 0, up is negative. */
export function human(x: number, scale: number): string {
  const rad = Math.PI / 180;
  const at = (px: number, py: number) => `${(x + (px + py * SLANT) * scale).toFixed(1)} ${(-py * scale).toFixed(1)}`;
  let d = 'M' + at(LINE[0][0], LINE[0][1]);
  for (let i = 1; i < LINE.length; i++) {
    const [a, b] = [LINE[i - 1], LINE[i]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const chord = Math.atan2(dy, dx);
    const [t, f] = [a[2] * rad - chord, chord - b[2] * rad].map((v) => Math.atan2(Math.sin(v), Math.cos(v)));
    const reach = (p: number, q: number) => {
      const n = 2 + Math.SQRT2 * (Math.sin(p) - Math.sin(q) / 16) * (Math.sin(q) - Math.sin(p) / 16) * (Math.cos(p) - Math.cos(q));
      const m = 3 * (1 + 0.5 * (Math.sqrt(5) - 1) * Math.cos(p) + 0.5 * (3 - Math.sqrt(5)) * Math.cos(q));
      return Math.min(0.75, Math.max(0.1, n / m)) * Math.hypot(dx, dy);
    };
    const [u, v] = [reach(t, f), reach(f, t)];
    d += `C${at(a[0] + Math.cos(a[2] * rad) * u, a[1] + Math.sin(a[2] * rad) * u)} ${at(b[0] - Math.cos(b[2] * rad) * v, b[1] - Math.sin(b[2] * rad) * v)} ${at(b[0], b[1])}`;
  }
  return d;
}
