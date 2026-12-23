// @vitest-environment node
import { describe, expect, test } from 'vitest';
import {
  arrowLines, cubic, even, flatten, letters, loopShape, markLines, outline, pen, random, sidesFor, split,
  type Box, type Line, type MarkShape, type MarkType, type Point, type Side,
} from '../src/pen';

const line: Point[] = [[0, 0], ...cubic([0, 0], [40, 30], [80, -30], [120, 0])];
const stroke = (seed = 1) => pen(line, { width: 3, roughness: 1 }, random(seed));
const inside = (p: Point, b: Box) => p[0] > b.x && p[0] < b.x + b.w && p[1] > b.y && p[1] < b.y + b.h;
const last = <T>(a: T[]) => a[a.length - 1];

describe('pen', () => {
  test('the same seed draws the same stroke, another seed another', () => {
    expect(outline(stroke(5))).toBe(outline(stroke(5)));
    expect(outline(stroke(5))).not.toBe(outline(stroke(6)));
  });

  test('outline: nothing at 0, part of it part way, all of it at the end', () => {
    const s = stroke();
    expect(outline(s, 0)).toBe('');
    const right = (d: string) => Math.max(...[...d.matchAll(/(-?[\d.]+) -?[\d.]+(?=[LAZ])/g)].map((m) => +m[1]));
    const half = outline(s, s.length / 2);
    expect(half).toMatch(/^M.*Z$/);
    expect(right(half)).toBeGreaterThan(40);
    expect(right(half)).toBeLessThan(80);
    expect(outline(s, s.length)).toBe(outline(s));
    expect(outline(s, s.length + 99)).toBe(outline(s));
  });

  test('a pen thins out where it lifts; a marker has no round caps', () => {
    const s = stroke();
    expect(last(s.half)).toBeLessThan(Math.max(...s.half) * 0.6);
    expect(outline(s)).toContain('A');
    expect(outline(pen(line, { width: 20, roughness: 1, flat: true }, random(1)))).not.toContain('A');
  });

  test('split draws one stroke after another, and all of them at 1', () => {
    expect(split([100, 50], 0)).toEqual([0, 0]);
    expect(split([100, 50], 0.5, 0)).toEqual([75, 0]);
    expect(split([100, 50], 0.8, 0)).toEqual([100, 20]);
    expect(split([100, 50], 1)).toEqual([100, 50]);
    expect(split([], 0.5)).toEqual([]);
  });

  test('flatten follows path data', () => {
    const p = flatten('M10 20C20 20 30 20 40 20');
    expect(p[0]).toEqual([10, 20]);
    expect(last(p)).toEqual([40, 20]);
    expect(flatten('')).toEqual([]);
  });

  test('even spaces the points out and keeps both ends', () => {
    const p = even([[0, 0], [1, 0], [1.5, 0], [30, 0], [30, 10]], 3);
    expect(p[0]).toEqual([0, 0]);
    expect(Math.hypot(last(p)[0] - 30, last(p)[1] - 10)).toBeLessThan(1);
    for (let i = 1; i < p.length; i++) expect(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])).toBeLessThan(3.01);
    expect(even([[4, 4], [4, 4]])).toEqual([[4, 4]]);
  });
});

describe('marks', () => {
  const l: Line = { x: 100, w: 90, base: 100, size: 30 };
  const b = letters([l]);
  const shape: MarkShape = { pad: [8, 12], passes: 1, sides: ['left', 'right'], roughness: 1, size: 30 };
  const draw = (type: MarkType, more: Partial<MarkShape> = {}, seed = 3) => markLines(type, [l], b, { ...shape, ...more }, random(seed));

  test('a circle keeps off the letters and goes past its own start', () => {
    for (let seed = 0; seed < 60; seed++) {
      const [ring] = draw('circle', {}, seed);
      const core = { x: b.x + 6, y: b.y + 3, w: b.w - 12, h: b.h - 6 };
      expect(ring.filter((p) => inside(p, core))).toEqual([]);
      const round = ring.reduce((n, p, i) => {
        if (!i) return 0;
        const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
        const d = Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(ring[i - 1][1] - cy, ring[i - 1][0] - cx);
        return n + Math.atan2(Math.sin(d), Math.cos(d));
      }, 0);
      expect(Math.abs(round)).toBeGreaterThan(Math.PI * 2);
    }
  });

  test('a circle stays within the room it has, and keeps to a padding that was asked for', () => {
    expect(loopShape(b, [6, 9], 10)[0]).toBeLessThanOrEqual(b.w / 2 + 10);
    expect(loopShape(b, [6, 9], undefined, true).slice(0, 2)).toEqual([b.w / 2 + 9, b.h / 2 + 6]);
  });

  test('each mark is where it belongs', () => {
    const ys = (p: Point[]) => p.map((q) => q[1]);
    expect(Math.min(...ys(draw('underline')[0]))).toBeGreaterThan(100);
    const [strike] = draw('strike');
    expect(Math.min(...ys(strike))).toBeGreaterThan(b.y);
    expect(Math.max(...ys(strike))).toBeLessThan(100);
    expect(draw('cross')).toHaveLength(2);
    expect(draw('bracket')).toHaveLength(2);
    expect(draw('bracket', { sides: ['top'] })).toHaveLength(1);
    expect(draw('box')).toHaveLength(1);
    expect(draw('underline', { passes: 3 })).toHaveLength(3);
  });

  test('the long names draw the same as the short ones', () => {
    expect(draw('strike-through')).toEqual(draw('strike'));
    expect(draw('crossed-off')).toEqual(draw('cross'));
  });
});

describe('arrow', () => {
  const a: Box = { x: 0, y: 0, w: 100, h: 40 };
  test('sidesFor', () => {
    expect(sidesFor(a, { x: 300, y: 0, w: 50, h: 40 })).toEqual(['right', 'left']);
    expect(sidesFor(a, { x: -300, y: 0, w: 50, h: 40 })).toEqual(['left', 'right']);
    expect(sidesFor(a, { x: 20, y: 200, w: 50, h: 40 })).toEqual(['bottom', 'top']);
    expect(sidesFor(a, { x: 20, y: -200, w: 50, h: 40 })).toEqual(['top', 'bottom']);
    expect(sidesFor(a, { x: 300, y: 200, w: 50, h: 40 })).toEqual(['right', 'top']);
  });

  test('it starts and ends outside both boxes, and points at the target', () => {
    for (const [x, y] of [[300, 0], [300, 200], [0, 200], [-300, 200], [-300, 0], [-300, -200], [0, -200], [300, -200]]) {
      for (const loop of [false, true]) {
        for (let seed = 0; seed < 10; seed++) {
          const b: Box = { x, y, w: 80, h: 30 };
          const [shaft, h1, h2] = arrowLines(a, b, { loop }, random(seed));
          for (const p of [shaft[0], last(shaft), last(h1), last(h2)]) {
            expect(inside(p, a)).toBe(false);
            expect(inside(p, b)).toBe(false);
          }
          // Straight on from the tip is the target.
          const [tip, from] = [last(shaft), shaft[shaft.length - 5]];
          const d = Math.hypot(tip[0] - from[0], tip[1] - from[1]);
          const on: Point = [tip[0] + ((tip[0] - from[0]) / d) * 14, tip[1] + ((tip[1] - from[1]) / d) * 14];
          expect(inside(on, b)).toBe(true);
          // Both flicks go back along the shaft.
          for (const f of [h1, h2]) {
            expect((last(f)[0] - tip[0]) * (from[0] - tip[0]) + (last(f)[1] - tip[1]) * (from[1] - tip[1])).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  test('a loop has room or is left out, and joins without a kink', () => {
    const near: Box = { x: 180, y: 0, w: 50, h: 40 };
    expect(arrowLines(a, near, { loop: true }, random(1))[0]).toEqual(arrowLines(a, near, {}, random(1))[0]);
    const far: Box = { x: 500, y: 0, w: 50, h: 40 };
    const [s] = arrowLines(a, far, { loop: true }, random(1));
    expect(s.length).toBeGreaterThan(arrowLines(a, far, {}, random(1))[0].length * 1.2);
    for (let i = 2; i < s.length - 1; i++) {
      const [u, v] = [[s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]], [s[i + 1][0] - s[i][0], s[i + 1][1] - s[i][1]]];
      if (Math.hypot(v[0], v[1]) < 1) continue;
      expect(Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]))).toBeLessThan(0.7);
    }
  });
});

test('no stroke ever holds a number that is not finite', () => {
  const g = random(42);
  const size = () => (g() < 0.2 ? 0 : g() < 0.3 ? g() * 4 : g() * 400);
  const types: MarkType[] = ['circle', 'underline', 'highlight', 'box', 'bracket', 'strike', 'cross'];
  const sides: (Side | undefined)[] = ['top', 'right', 'bottom', 'left', undefined];
  const bad: string[] = [];
  const check = (what: string, lines: Point[][], flat: boolean, rnd: () => number, roughness: number) => {
    for (const l of lines) {
      const s = pen(l, { width: flat ? 20 : 2.6, roughness, flat }, rnd);
      const d = [0.01, 0.5, 1].map((t) => outline(s, s.length * t)).join();
      if (!l.flat().every(Number.isFinite) || ![...s.at, ...s.half, s.length].every(Number.isFinite) || /NaN|Infinity|undefined/.test(d)) bad.push(what);
    }
  };
  for (let seed = 0; seed < 3000; seed++) {
    const a: Box = { x: g() * 900, y: g() * 600, w: size(), h: size() };
    const far = g() < 0.3 ? 0 : g() * 900;
    const b: Box = { x: a.x + (g() - 0.5) * far, y: a.y + (g() - 0.5) * far, w: size(), h: size() };
    const rnd = random(seed);
    const roughness = [0, 1, 3][seed % 3];
    const o = { loop: seed % 2 == 0, bend: seed % 5 ? undefined : g() - 0.5, gap: seed % 7 ? undefined : 0, fromSide: sides[seed % 5], toSide: sides[(seed >> 3) % 5] };
    check(`arrow ${seed}`, arrowLines(a, b, o, rnd), false, rnd, roughness);
    const type = types[seed % 7];
    const m: MarkShape = { pad: [g() * 60 - 30, g() * 60 - 30], passes: 1 + (seed % 3), sides: ['left', 'top'], roughness, size: g() * 90, exact: seed % 2 == 0, room: seed % 4 ? undefined : 8 };
    check(`${type} ${seed}`, markLines(type, [{ x: a.x, w: a.w, base: a.y + a.h, size: m.size }], a, m, rnd), type == 'highlight', rnd, roughness);
  }
  expect(bad).toEqual([]);
}, 20_000);
