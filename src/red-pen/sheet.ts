/*
 * The marked page: a picture of the page with red pen on top, drawn stroke by
 * stroke. Built into skills/red-pen/scripts/sheet.js, which red-pen.mjs puts in
 * one HTML file together with the picture and the marks.
 */
import { arrow, mark, sketch, write, type Ink, type MarkType } from '../index';
import { type Box } from '../pen';
import { nearest, place, wrap, type Grid, type Spot, type Want } from './place';
import hand from '@fontsource/nanum-pen-script/files/nanum-pen-script-latin-400-normal.woff2';
import grade from '@fontsource/la-belle-aurore/files/la-belle-aurore-latin-400-normal.woff2';

interface Piece extends Box {
  /** Size of the text there. */
  size?: number;
}

export interface Sheet {
  image: string;
  width: number;
  height: number;
  ink?: string;
  marks: { mark?: MarkType | 'tick' | 'none'; note?: string; pieces: Piece[]; /** Where the block of text starts: a tick goes beside it. */ edge?: number; /** How far the next word on the line is. */ near?: number }[];
  score?: string;
  remark?: string;
}

const HAND = '"Human Ink Hand"';
const GRADE = '"Red Pen Grade"';
const MARGIN = 330;

const lum = (r: number, g: number, b: number) => {
  const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Red that shows on this page: the usual one, or a lighter one when most of the page is dark. */
const inks = ['#d3122a', '#ff6b5e'];

interface Seen {
  grid: Grid;
  ink: string;
  /** The colour at the foot of the page. */
  paper: string;
  /** Is the page dark here? A marker only darkens, so there it has to cover instead. */
  dark(b: Box): boolean;
}

function read(img: HTMLImageElement, s: Sheet, margin: number): Seen {
  const c = document.createElement('canvas');
  c.width = s.width;
  c.height = s.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, s.width, s.height);
  const { data } = ctx.getImageData(0, 0, s.width, s.height);
  const cell = 8;
  const cols = Math.floor((s.width + margin) / cell);
  const rows = Math.floor(s.height / cell);
  const busy = new Float32Array(cols * rows);
  const tone = new Float32Array(cols * rows).fill(1);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < Math.floor(s.width / cell); x++) {
      const lo = [255, 255, 255];
      const hi = [0, 0, 0];
      const mid = [0, 0, 0];
      for (let j = 0; j < cell; j++) {
        for (let i = 0; i < cell; i++) {
          const at = ((y * cell + j) * s.width + x * cell + i) * 4;
          for (let k = 0; k < 3; k++) {
            const v = data[at + k];
            if (v < lo[k]) lo[k] = v;
            if (v > hi[k]) hi[k] = v;
            mid[k] += v / 64;
          }
        }
      }
      const range = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      busy[y * cols + x] = Math.min(1, Math.max(0, (range - 14) / 60));
      tone[y * cols + x] = lum(mid[0], mid[1], mid[2]);
    }
  }
  const sorted = Array.from(tone).sort((a, b) => a - b);
  const ink = s.ink ?? (sorted[sorted.length >> 1] < 0.18 ? inks[1] : inks[0]);
  // Red on a red button cannot be read either.
  if (/^#[\da-f]{6}$/i.test(ink)) {
    const [r, g, b] = rgb(ink);
    const own = lum(r, g, b);
    tone.forEach((t, i) => contrast(t, own) < 2.9 && (busy[i] = 1));
  }
  const dark = (b: Box) => {
    const some: number[] = [];
    for (let y = Math.max(0, Math.floor(b.y / cell)); y < Math.min(rows, (b.y + b.h) / cell); y++) {
      for (let x = Math.max(0, Math.floor(b.x / cell)); x < Math.min(cols, (b.x + b.w) / cell); x++) some.push(tone[y * cols + x]);
    }
    return some.sort((p, q) => p - q)[some.length >> 1] < 0.3;
  };
  const foot = (s.height - 2) * s.width * 4 + 8;
  return { grid: { cell, cols, rows, busy }, ink, dark, paper: `rgb(${data[foot]},${data[foot + 1]},${data[foot + 2]})` };
}

const union = (bs: Box[]): Box => {
  const x = Math.min(...bs.map((b) => b.x));
  const y = Math.min(...bs.map((b) => b.y));
  return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y };
};

function div(parent: Element, b: Partial<Box>, css = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.style.cssText = `position:absolute;left:${b.x ?? 0}px;top:${b.y ?? 0}px;${b.w == null ? 'width:max-content' : `width:${b.w}px`};${b.h == null ? '' : `height:${b.h}px;`}${css}`;
  parent.append(d);
  return d;
}

/** The mark and what it needs round it. */
const room = (type: string | undefined, b: Box, size: number, near = Infinity): Box => {
  const [v, h] = type == 'circle' ? [0.34, 0.5] : type == 'box' ? [0.24, 0.38] : type == 'tick' ? [0.1, 0.1] : [0.06, 0.08];
  const side = Math.min(h * size, Math.max(4, near + 0.2 * size + 2));
  return { x: b.x - side, y: b.y - v * size, w: b.w + 2 * side, h: b.h + 2 * v * size };
};

export interface Drawn {
  width: number;
  height: number;
  /** Seconds the pen takes. */
  duration: number;
  /** Notes the page had no room for, even with a margin. */
  lost: string[];
  notes: Box[];
  seek(t: number): void;
  play(): void;
}

export async function draw(root: HTMLElement, s: Sheet): Promise<Drawn> {
  const faces = [new FontFace('Human Ink Hand', `url(${hand})`), new FontFace('Red Pen Grade', `url(${grade})`)];
  await Promise.all(faces.map((f) => f.load().then((l) => document.fonts.add(l))));
  const img = new Image();
  img.src = s.image;
  img.alt = 'The page, marked in red pen';
  img.style.cssText = `position:absolute;left:0;top:0;width:${s.width}px;height:${s.height}px`;
  await img.decode();

  const marks = s.marks.map((m) => {
    const all = union(m.pieces);
    const size = Math.max(...m.pieces.map((p) => p.size ?? Math.min(p.h, 60)));
    const from = m.mark == 'tick' ? Math.min(all.x, m.edge ?? all.x) - size * 1.3 : all.x;
    return { ...m, all, size, room: room(m.mark, { ...all, x: from, w: all.x + all.w - from }, size, m.near) };
  });

  const probe = div(root, {}, 'visibility:hidden;white-space:pre');
  const measure = (text: string, size: number, font: string) => {
    probe.style.font = `400 ${size}px/1.05 ${font}`;
    probe.textContent = text;
    return { w: Math.ceil(probe.offsetWidth) + 4, h: Math.ceil(probe.offsetHeight) + 4 };
  };

  /** Everything at one size of handwriting, with or without a margin to write in. */
  const plan = (size: number, margin: number) => {
    const { grid, ink, paper, dark } = read(img, s, margin);
    const rooms = marks.map((m) => m.room);
    const wide = s.width + margin;
    let score: { box: Box; size: number; line: number } | null = null;
    if (s.score) {
      for (const big of [size * 2.5, size * 2]) {
        const a = measure(s.score, big, GRADE);
        const b = s.remark ? measure(s.remark, size, HAND) : { w: 0, h: 0 };
        const want = { w: Math.max(a.w, b.w) + 44, h: a.h + 34 + b.h };
        const at = nearest(grid, { ...want, x: wide - want.w - 44, y: 26 }, rooms, { x: wide, y: Math.min(s.height, 800) * 0.55 });
        if (at) {
          score = { box: at, size: big, line: a.h };
          break;
        }
      }
    }
    const lines = marks.map((m) => (m.note ? [1, 2, 3].map((n) => wrap(m.note!, n)).filter((l) => l != null) : []));
    const which = marks.map((m, i) => i).filter((i) => marks[i].note);
    const wants: Want[] = which.map((i) => ({
      target: marks[i].room,
      shapes: lines[i].map((l) => measure(l.join('\n'), size, HAND)),
      seed: 11 + i,
    }));
    const got = place(grid, wants, [...rooms, ...(score ? [score.box] : [])]);
    const spots = new Map<number, Spot | null>(which.map((i, k) => [i, got[k]]));
    const missing = got.filter((x) => !x).length + (s.score && !score ? 1 : 0);
    // An arrow across the page, or through a paragraph, is as good as no room.
    const poor = got.filter((x) => x && x.cost > 4.2).length;
    return { size, margin, ink, paper, dark, score, lines, spots, missing, poor };
  };

  let best = plan(40, 0);
  for (const [size, margin] of [[36, 0], [32, 0], [38, MARGIN]]) {
    if (!best.missing && !best.poor) break;
    const next = plan(size, margin);
    if (next.missing < best.missing || (next.missing == best.missing && next.poor < best.poor)) best = next;
  }
  probe.remove();

  const { ink: color, size } = best;
  const width = s.width + best.margin;
  // A mark round the last line of the page needs a little more page.
  const height = Math.ceil(Math.max(s.height, ...marks.map((m) => m.room.y + m.room.h + 22)));
  root.style.cssText = `position:relative;width:${width}px;height:${height}px;overflow:hidden;background:#fffdf9`;
  root.replaceChildren(img);
  if (height > s.height) div(root, { x: 0, y: s.height, w: s.width, h: height - s.height }, `background:${best.paper}`);
  if (best.margin) img.style.boxShadow = '0 0 0 1px #0000001f';

  const steps: { ink: Ink; from: number; to: number }[] = [];
  let clock = 0.5;
  const step = (ink: Ink, seconds: number, pause = 0.08) => {
    steps.push({ ink, from: clock, to: clock + seconds });
    clock += seconds + pause;
  };
  const by = { draw: 'manual' as const, color };
  const order = marks.map((_, i) => i).sort((a, b) => marks[a].all.y - marks[b].all.y || marks[a].all.x - marks[b].all.x);
  for (const i of order) {
    const m = marks[i];
    const type = m.mark ?? 'circle';
    const css = (p: Piece) => `font-size:${p.size ?? m.size}px;color:${best.dark(m.room) ? '#fff' : '#000'}`;
    const perLine = /^(underline|strike|highlight)$/.test(type);
    const els = (perLine || type == 'tick' ? m.pieces : [{ ...m.pieces[0], ...m.all }]).map((p) => div(root, p, css(p)));
    // Words in the middle of a sentence: a loop that hardly touches its neighbours.
    const tight = /^(circle|box)$/.test(type) && (m.near ?? Infinity) < m.size * 0.7 ? { padding: [m.size * 0.36, m.near! + m.size * 0.2] as [number, number], width: Math.max(2.6, m.size * 0.12) } : {};
    if (type == 'tick') {
      // Beside the words, where a teacher would put it.
      const h = Math.min(54, Math.max(26, m.size * 0.95));
      const left = (m.edge ?? m.all.x) - h * 1.25;
      const t = div(root, { x: left > 4 ? left : m.all.x + m.all.w + h * 0.25, y: m.all.y + m.all.h / 2 - h * 0.6, w: h, h }, `color:${best.dark(m.room) ? '#fff' : '#000'}`);
      step(sketch(t, 'M4 58C12 66 20 78 28 92C42 56 62 26 96 6', { ...by, pen: 'marker', viewBox: [100, 100], width: Math.max(5, h * 0.13), seed: 5 + i }), 0.32);
      // With something to say about it, the words are underlined too.
      if (m.note) els.forEach((e, k) => step(mark(e, 'underline', { ...by, pen: 'marker', seed: 3 + i * 7 + k }), 0.3));
    } else if (type != 'none') {
      els.forEach((e, k) => step(mark(e, type, { ...by, pen: type == 'highlight' ? undefined : 'marker', color: type == 'highlight' ? undefined : color, seed: 3 + i * 7 + k, ...tight }), type == 'circle' ? 0.5 : 0.34));
    }
    const spot = best.spots.get(i);
    if (!spot) continue;
    const text = best.lines[i][spot.shape];
    const n = div(root, { x: spot.x, y: spot.y }, `transform:rotate(${(-3.4 + (i % 3)).toFixed(1)}deg);line-height:1.05;z-index:2`);
    n.textContent = text.join('\n');
    n.style.whiteSpace = 'pre';
    step(write(n, { ...by, size, font: HAND }), 0.25 + m.note!.length * 0.032, 0.02);
    const near = els.map((e) => ({ e, d: Math.hypot(e.offsetLeft + e.offsetWidth / 2 - spot.x - spot.w / 2, (e.offsetTop - spot.y) * 2) })).sort((a, b) => a.d - b.d)[0].e;
    step(arrow(n, near, { ...by, bend: spot.bend, gap: 8, width: size / 13, seed: 11 + i }), 0.34, 0.22);
  }
  if (best.score) {
    const { box, size: big, line } = best.score;
    const g = div(root, { x: box.x + 22, y: box.y + 6 }, 'transform:rotate(-5deg);z-index:2');
    g.textContent = s.score!;
    step(write(g, { ...by, size: big, font: GRADE }), 0.7, 0.05);
    const u = div(root, { x: box.x + 12, y: box.y + line + 12, w: box.w - 24, h: 10 }, 'z-index:2');
    step(sketch(u, `M2 7C${box.w * 0.3} 1 ${box.w * 0.6} 3 ${box.w - 26} 0`, { ...by, pen: 'marker', width: big / 11 }), 0.28);
    if (s.remark) {
      const r = div(root, { x: box.x + 20, y: box.y + line + 30 }, 'transform:rotate(-3deg);line-height:1.05;z-index:2');
      r.textContent = s.remark;
      step(write(r, { ...by, size, font: HAND }), 0.25 + s.remark.length * 0.032);
    }
  }

  let raf = 0;
  const seek = (t: number) => steps.forEach((q) => q.ink.seek((t - q.from) / (q.to - q.from)));
  const lost = [...best.spots].filter(([, v]) => !v).map(([i]) => marks[i].note!);
  if (s.score && !best.score) lost.push(s.score);
  return {
    width,
    height,
    duration: clock,
    lost,
    notes: [...best.spots.values()].filter((v) => v != null).map(({ x, y, w, h }) => ({ x, y, w, h })),
    seek,
    play() {
      cancelAnimationFrame(raf);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return seek(clock);
      const t0 = performance.now();
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        seek(t);
        if (t < clock) raf = requestAnimationFrame(tick);
      };
      tick();
    },
  };
}
