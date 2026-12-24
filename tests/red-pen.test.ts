// @vitest-environment node
import { describe, expect, test } from 'vitest';
import { gap, nearest, overlap, place, wrap, type Grid, type Want } from '../src/red-pen/place';
import type { Box } from '../src/pen';
// @ts-expect-error: plain JavaScript, it ships as it is
import { address, facts, find, lines, options, prepare, rows, total } from '../skills/red-pen/scripts/red-pen.mjs';

/** A page of `w` by `h` with text in these boxes. */
function paper(w: number, h: number, text: Box[]): Grid {
  const cell = 8;
  const [cols, rows] = [w / cell, h / cell];
  const busy = new Float32Array(cols * rows);
  for (const b of text) for (let y = Math.floor(b.y / cell); y < (b.y + b.h) / cell; y++) for (let x = Math.floor(b.x / cell); x < (b.x + b.w) / cell; x++) busy[y * cols + x] = 1;
  return { cell, cols, rows, busy };
}
const want = (target: Box): Want => ({ target, shapes: [{ w: 200, h: 40 }, { w: 110, h: 76 }], seed: 1 });

describe('where a note goes', () => {
  const text = [{ x: 200, y: 200, w: 400, h: 60 }, { x: 200, y: 280, w: 400, h: 40 }];

  test('in empty space, near its word and off the text', () => {
    const [s] = place(paper(1200, 800, text), [want({ x: 540, y: 210, w: 60, h: 40 })]);
    expect(s).toBeTruthy();
    for (const t of text) expect(overlap(s!, t)).toBe(false);
    expect(gap(s!, { x: 540, y: 210, w: 60, h: 40 })).toBeLessThan(140);
  });

  test('two notes about the same line keep off each other', () => {
    const [a, b] = place(paper(1200, 800, text), [want({ x: 540, y: 210, w: 60, h: 40 }), want({ x: 440, y: 210, w: 60, h: 40 })]);
    expect(a && b).toBeTruthy();
    expect(overlap(a!, b!)).toBe(false);
  });

  test('none where the page is full, and one again when it gets a margin', () => {
    const full = [{ x: 0, y: 0, w: 800, h: 800 }];
    const about = [want({ x: 700, y: 300, w: 60, h: 30 })];
    expect(place(paper(800, 800, full), about)).toEqual([null]);
    const [s] = place(paper(1120, 800, full), about);
    expect(s!.x).toBeGreaterThan(800);
  });

  test('keeps off what is taken', () => {
    const taken = { x: 620, y: 0, w: 580, h: 800 };
    const [s] = place(paper(1200, 800, text), [want({ x: 540, y: 210, w: 60, h: 40 })], [taken]);
    expect(overlap(s!, taken)).toBe(false);
  });

  test('the score stands as near its corner as there is room', () => {
    const at = nearest(paper(1200, 800, [{ x: 800, y: 0, w: 400, h: 80 }]), { x: 1000, y: 24, w: 160, h: 90 }, [], { x: 1200, y: 400 });
    expect(at!.y).toBeGreaterThan(80);
    expect(at!.y).toBeLessThan(120);
  });

  test('one word in the way is too much, also for something big', () => {
    const word = { x: 900, y: 120, w: 24, h: 16 };
    const at = nearest(paper(1200, 800, [word]), { x: 700, y: 24, w: 460, h: 260 }, [], { x: 1200, y: 600 });
    expect(overlap(at!, word)).toBe(false);
  });

  test('a note breaks into lines of about the same length', () => {
    expect(wrap('every site says this. what do you do?', 2)).toEqual(['every site says this.', 'what do you do?']);
    expect(wrap('name one.', 3)).toBeNull();
  });
});

describe('finding words on the page', () => {
  const row = (text: string, b: string, y = 0) => text.split(' ').map((t, i) => ({ t, b, x: i * 50, y, w: 45, h: 20, size: 16 }));
  const words = [...row('Start the art of “no time” repairs.', 'e1'), ...row('Start again', 'e2', 100)];
  const say = (ws: { t: string }[] | null) => ws?.map((w) => w.t).join(' ');

  test('whatever the case and the quotes, whole words only', () => {
    expect(say(find(words, 'ART'))).toBe('art');
    expect(say(find(words, '"no time"'))).toBe('“no time”');
    expect(say(find(words, 'repairs'))).toBe('repairs.');
    expect(find(words, 'epair')).toBeNull();
    expect(find(words, ' ')).toBeNull();
  });
  test('a later one, and never across two blocks', () => {
    expect(find(words, 'start', 2)[0].b).toBe('e2');
    expect(find(words, 'start', 3)).toBeNull();
    expect(find(words, 'repairs. Start')).toBeNull();
  });
  test('words on one line are one piece, a wrapped phrase is two', () => {
    expect(lines(row('two words', 'e1'))).toHaveLength(1);
    expect(lines([...row('two words', 'e1'), ...row('and more', 'e1', 24)])).toHaveLength(2);
  });
});

describe('the score', () => {
  test('is the sum of five answers', () => {
    expect(total({ clear: 1, specific: 0, next: 1, own: 0, easy: 1 })).toBe(3);
    expect(total(undefined)).toBeNull();
  });
  test('and nothing else', () => {
    expect(() => total({ clear: 9 })).toThrow(/clear, specific, next, own, easy/);
    expect(() => total({ clear: 1, specific: 0, next: 1, own: 0, easy: 1, charm: 2 })).toThrow();
  });
});

describe('checking the marks', () => {
  const page = {
    words: [{ t: 'Hello', b: 'e1', x: 40, y: 10, w: 50, h: 20, size: 16 }, { t: 'there', b: 'e1', x: 40, y: 34, w: 50, h: 20, size: 16 }],
    blocks: [{ id: 'e1', kind: 'text', x: 0, y: 0, w: 900, h: 60, size: 16, text: 'Hello there' }, { id: 'e2', kind: 'img', x: 0, y: 90, w: 300, h: 200, size: 16, text: '' }],
  };
  test('all the mistakes at once, in words that help', () => {
    const run = () => prepare({ marks: [{ find: 'Goodbye', note: 'x' }, { on: 'e9' }, { find: 'Hello', mark: 'star' }, {}, { on: 'e2', note: 'a'.repeat(61) }] }, page);
    for (const m of [/"Goodbye" is not on the page/, /no block e9/, /"star" is not a mark/, /Mark 4: say what it is about/, /61 letters/]) expect(run).toThrow(m);
    expect(() => prepare({}, page)).toThrow(/"marks"/);
  });
  test('a block of text is as wide as its words, a picture as the picture', () => {
    const { marks } = prepare({ marks: [{ on: 'e1' }, { on: 'e2' }] }, page);
    expect(marks[0].pieces.every((p: Box) => p.w == 50)).toBe(true);
    expect(marks[1].pieces[0]).toMatchObject({ w: 300, h: 200 });
  });
  test('a phrase on two lines is underlined, not circled', () => {
    const { marks } = prepare({ marks: [{ find: 'Hello there' }, { find: 'Hello' }] }, page);
    expect(marks.map((m: { mark: string }) => m.mark)).toEqual(['underline', 'circle']);
  });
});

describe('the command line', () => {
  test('blocks are listed the way they are read', () => {
    const b = (id: string, x: number, y: number, h = 40) => ({ id, x, y, h });
    expect(rows([b('more', 300, 99), b('start', 100, 100), b('title', 100, 20), b('foot', 0, 300)]).map((r: { id: string }) => r.id)).toEqual(['title', 'start', 'more', 'foot']);
  });
  test('addresses', () => {
    expect(address('example.com/a')).toBe('https://example.com/a');
    expect(address('localhost:3000')).toBe('http://localhost:3000');
    expect(address('https://x.dev')).toBe('https://x.dev');
    expect(address('package.json')).toMatch(/^file:\/\/.*package\.json$/);
    expect(() => address('nothing here')).toThrow(/neither/);
    expect(() => address(undefined)).toThrow(/Which page/);
  });
  test('options', () => {
    expect(options(['a', '--width', '1440', '--film'])).toEqual({ rest: ['a'], o: { width: 1440, film: true } });
    expect(() => options(['--width', 'wide'])).toThrow(/320 to 2560/);
    expect(() => options(['--out'])).toThrow(/needs a value/);
    expect(() => options(['--fast'])).toThrow(/Unknown option/);
  });
  test('what is counted', () => {
    const p = { title: '', description: '', h1: 1, weak: [], small: [], blocks: [{ id: 'e1', kind: 'h1', y: 0, text: 'Unlock seamless art ✨' }] };
    const said = facts(p, { over: 12, who: '<div>' }, 800).join('\n');
    expect(said).toMatch(/Stock phrases: unlock, seamless\./);
    expect(said).toMatch(/Emoji in 1 place: e1/);
    expect(said).toMatch(/No button on the first screen/);
    expect(said).toMatch(/12px too wide/);
  });
});
