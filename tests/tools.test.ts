import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as h from '../src/index';
import { cubic, random, type Point } from '../src/pen';
import { lay, reach, TOOLS } from '../src/tools';
import { inks, layout, motion, page, place } from './dom';

type Tool = Parameters<typeof lay>[1];
const PENS = Object.keys(TOOLS) as Tool[];
const curve = (n = 1): Point[] => cubic([20, 160], [90 * n, -60], [160 * n, 300], [260 * n, 100], 3);
const total = (d: string | null) => (d ? d.length : 0);

describe('laying a line down', () => {
  test('there are five tools beside the plain ink', () => {
    expect(PENS).toEqual(['fountain', 'pencil', 'marker', 'brush', 'chalk']);
  });

  test.each(PENS)('%s: finite, whole, and the same for the same seed', (pen) => {
    for (const width of [3, 8, 44]) {
      const make = () => lay(curve(), pen, width, 1, random(7));
      const strands = make();
      expect(strands.length).toBeGreaterThan(0);
      for (const s of strands) {
        expect(s.half).toHaveLength(s.points.length);
        expect(s.at).toHaveLength(s.points.length);
        expect([...s.points.flat(), ...s.half, s.length].every(Number.isFinite)).toBe(true);
        expect(Math.min(...s.half)).toBeGreaterThanOrEqual(0);
        expect(s.opacity).toBeGreaterThan(0);
        expect(s.opacity).toBeLessThanOrEqual(1);
      }
      expect(JSON.stringify(make())).toBe(JSON.stringify(strands));
      expect(JSON.stringify(lay(curve(), pen, width, 1, random(8)))).not.toBe(JSON.stringify(strands));
    }
  });

  test.each(PENS)('%s keeps to its width, and what uncovers it covers all of it', (pen) => {
    const line = curve();
    const strands = lay(line, pen, 30, 0, random(3));
    const cover = reach(strands);
    strands.forEach((s) =>
      s.points.forEach((q, i) => {
        const off = Math.hypot(q[0] - cover.points[i][0], q[1] - cover.points[i][1]) + s.half[i];
        expect(off).toBeLessThanOrEqual(cover.half[i]);
      }),
    );
    // Nothing strays: a 30px pen stays within about its own width of the line.
    expect(Math.max(...cover.half)).toBeLessThan(30);
    expect(Math.max(...cover.half)).toBeGreaterThan(8);
  });

  test.each(PENS)('%s survives a dot and a hairpin', (pen) => {
    for (const line of [[[5, 5], [5.5, 5]], [[0, 0], [60, 0], [0, 0.5]]] as Point[][]) {
      const all = lay(line, pen, 12, 1, random(1)).flatMap((s) => [...s.points.flat(), ...s.half]);
      expect(all.every(Number.isFinite)).toBe(true);
    }
  });

  test.each(PENS)('%s: the start of a line does not change while the line grows', (pen) => {
    const long = curve(3);
    const [a, b] = [long.slice(0, 200), long.slice(0, 215)].map((l) => lay(l, pen, 8, 1, random(5)));
    expect(a).toHaveLength(b.length);
    // Away from its end, which lifts, a stroke keeps the place of every strand.
    a.forEach((s, k) => s.points.slice(0, 60).forEach((q, i) => {
      expect(Math.hypot(q[0] - b[k].points[i][0], q[1] - b[k].points[i][1])).toBeLessThan(1.5);
    }));
  });

  test('a fountain nib is thin going up and thick coming down', () => {
    const wide = (line: Point[]) => {
      const [s] = lay(line, 'fountain', 20, 0, random(2));
      return s.half[Math.floor(s.half.length / 2)];
    };
    const run = (a: Point, b: Point) => cubic(a, a, b, b, 3);
    expect(wide(run([50, 0], [50, 400]))).toBeGreaterThan(2 * wide(run([50, 400], [250, 0])));
  });
});

describe('a pen on the page', () => {
  let $: ReturnType<typeof page>;
  beforeEach(() => {
    motion.reduced = false;
    layout();
    $ = page('<main><p>It is <b id="a">$12</b> a month</p></main>');
    place($('#a'), 400, 100, 60, 24);
  });
  afterEach(() => {
    h.setInk(true, 0);
    vi.restoreAllMocks();
  });
  const strands = () => Array.from(inks()[0].querySelectorAll('[data-ink-stroke]'));

  test.each(PENS)('%s draws, clips while it draws, and is whole at the end', (pen) => {
    const ink = h.circle('#a', { pen, draw: 'manual' });
    expect(strands().every((p) => !p.getAttribute('d'))).toBe(true);
    expect(inks()[0].querySelector('[clip-path]')).toBeNull();
    ink.seek(0.4);
    expect(strands().some((p) => total(p.getAttribute('d')) > 0)).toBe(true);
    const early = total(inks()[0].querySelector('clipPath path')!.getAttribute('d'));
    ink.seek(0.8);
    expect(total(inks()[0].querySelector('clipPath path')!.getAttribute('d'))).toBeGreaterThan(early);
    ink.seek(1);
    expect(inks()[0].querySelector('[clip-path]')).toBeNull();
    ink.seek(0);
    expect(strands().every((p) => !p.getAttribute('d'))).toBe(true);
    ink.remove();
    expect(inks()).toHaveLength(0);
  });

  test('colour: the option, then --ink, then the pen’s own', () => {
    h.circle('#a', { pen: 'brush', draw: 'manual' });
    expect((strands()[0] as SVGElement).style.fill).toBe(`var(--ink, ${TOOLS.brush.color})`);
    inks()[0].remove();
    h.circle('#a', { pen: 'brush', color: 'teal', draw: 'manual' });
    expect((strands()[0] as SVGElement).style.fill).toBe('teal');
  });

  test('two pens on a page do not share a filter', () => {
    h.circle('#a', { pen: 'chalk', draw: 'manual' });
    h.underline('#a', { pen: 'pencil', draw: 'manual' });
    const ids = Array.from(document.querySelectorAll('filter,clipPath'), (f) => f.id);
    expect(ids.length).toBeGreaterThan(3);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('no pen, or ink, is one plain path as in 0.1', () => {
    for (const o of [{}, { pen: 'ink' as const }]) {
      const ink = h.underline('#a', { ...o, draw: 'manual' });
      ink.seek(1);
      expect(inks()[0].querySelectorAll('g,filter,clipPath')).toHaveLength(0);
      expect(strands()).toHaveLength(1);
      ink.remove();
    }
  });

  test('data-ink-pen picks one, and ignores a name it does not know', () => {
    $('#a').dataset.ink = 'circle';
    $('#a').dataset.inkPen = 'marker';
    h.inkAll()[0].seek(1);
    expect(inks()[0].querySelector('filter')).not.toBeNull();
    const c = document.createElement('i');
    c.dataset.ink = 'box';
    c.dataset.inkPen = 'constructor';
    $('p').append(c);
    place(c, 10, 10, 50, 20);
    expect(() => h.inkAll()).not.toThrow();
  });

  test('sketch draws your own strokes and takes them away', () => {
    const ink = h.sketch('p', ['M0 0C10 10 20 10 30 0', 'M0 20C10 30 20 30 30 20'], { pen: 'brush', draw: 'manual' });
    ink.seek(1);
    expect(inks()[0].querySelectorAll('g')).toHaveLength(2);
    ink.remove();
    expect(inks()).toHaveLength(0);
    expect(h.sketch('#missing', 'M0 0C1 1 2 2 3 3').seek(1)).toBeUndefined();
  });
});
