/*
 * The maker on the pages about arrows, circles and underlines: pull a mark by its ends, pick a pen, save it.
 * Which marks a page has is in its HTML (data-kinds). What only one page does is in arrows.ts, circles.ts
 * and underlines.ts: each says what lies under the ink, if anything does, and calls start().
 */
import '@fontsource/caprasimo/latin-400.css';
import '@fontsource/anton/latin-400.css';
import '@fontsource/spline-sans-mono/latin-500.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/hanken-grotesk';
import '../base.css';
import './page.css';
import { circle, type Ink } from 'human-ink';
import { $, $$, copyButtons, fonts, say, still } from '../page';
import { ART } from '../sections/play-art';
import type { Box } from '../../../src/pen';
import { BOW, drawing, isArrow, isLine, isRepeated, PENS, type Kind, type Pen, type Spec } from './ink-file';
import { ALL } from './shelf';

type Point = [number, number];
type End = 'a' | 'b' | 'm';

/** Something under the ink that a mark belongs to: a picture, or words. The mark keeps its place on it. */
export interface Under {
  /** Where it is on the stage. Nothing while there is nothing. */
  frame(): Box | undefined;
  /** Where on it a mark starts, in shares of the frame. */
  home(kind: Kind): [Point, Point];
  /** The two together, if that is what is wanted. */
  together?(s: Spec): Promise<{ png: Blob; name: string }> | undefined;
  /** Another pen has been picked, or the stage has another size. */
  fit?(): void;
  hint?(): string;
}
let under: Under | undefined;

export const root = $('#maker');
export const stage = $('.stage', root);
const paper = $('.ink', root);
const grips = Object.fromEntries($$('.grip', root).map((g) => [g.dataset.end!, g])) as Record<'a' | 'b', HTMLElement> & { m?: HTMLElement };
export const input = (id: string) => $<HTMLInputElement>('#' + id);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Where a mark starts out, as shares of the stage: the arrow comes round the title, a box stands beside it. */
const wide = () => matchMedia('(min-aspect-ratio: 1/1)').matches;
/** The marks this page has, by the names it gives them: `wave:wavy`. */
const kinds = root.dataset.kinds!.split(' ').map((k) => k.split(':') as [Kind, string?]).map(([k, name = k]) => ({ k, name }));
const level = !kinds.some(({ k }) => isArrow(k));
const home = (line: boolean): [Point, Point] =>
  under?.frame() ? under.home(kind)
  : line && level ? (wide() ? [[0.52, 0.5], [0.93, 0.49]] : [[0.12, 0.8], [0.88, 0.79]])
  : line ? (wide() ? [[0.5, 0.2], [0.93, 0.8]] : [[0.12, 0.68], [0.86, 0.9]])
  : wide() ? [[0.53, 0.2], [0.93, 0.84]] : [[0.12, level ? 0.68 : 0.6], [0.88, 0.96]];

let kind = kinds[0].k;
let pen = root.dataset.pen as Pen;
/** A colour of the visitor's own; without one each pen has its ink. */
let own: string | undefined;
let bend = -0.34;
let seed = 7;
/** Lines and boxes each keep their place while the other is on the paper. Shares of the stage, or of what is under the ink, so they hold when it changes size. */
const place = { line: home(true), box: home(false) };
const spot = () => place[isLine(kind) ? 'line' : 'box'];

const size = () => ({ w: stage.clientWidth, h: stage.clientHeight });
const frame = (): Box => under?.frame() ?? { x: 0, y: 0, ...size() };
const share = (x: number, y: number): Point => {
  const f = frame();
  return [(x - f.x) / f.w, (y - f.y) / f.h];
};
const paint = () => own ?? getComputedStyle(root).getPropertyValue('--paint').trim();
function spec(): Spec {
  const f = frame();
  const [a, b] = spot().map(([x, y]): Point => [f.x + x * f.w, f.y + y * f.h]);
  return {
    kind, pen, a, b, bend, seed, color: paint(),
    thick: +input('thick').value, shake: +input('shake').value, head: +input('head').value, passes: +input('passes').value,
    grain: input('grain').checked,
  };
}

// ── On the paper ─────────────────────────────────────────────────────────────

let raf = 0;
function draw(draws = false) {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    const s = spec();
    const { svg, box } = drawing(s, { draws: draws && !still() });
    paper.innerHTML = svg;
    (paper.firstElementChild as SVGElement).style.cssText = `left:${box.x}px;top:${box.y}px`;
    grip(s);
  });
}
/** The middle grip sits where the shaft bends. */
function grip({ a, b }: Spec) {
  const at = (el: HTMLElement, [x, y]: Point) => ((el.style.left = x + 'px'), (el.style.top = y + 'px'));
  at(grips.a, a);
  at(grips.b, b);
  if (grips.m) at(grips.m, [(a[0] + b[0]) / 2 - (b[1] - a[1]) * bend * BOW, (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend * BOW]);
}

function move(end: End, x: number, y: number) {
  const { w, h } = size();
  x = clamp(x, 6, w - 6);
  y = clamp(y, 6, h - 6);
  if (end != 'm') spot()[end == 'a' ? 0 : 1] = share(x, y);
  else {
    const { a, b } = spec();
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const off = (-(x - (a[0] + b[0]) / 2) * dy + (y - (a[1] + b[1]) / 2) * dx) / Math.max(1, dx * dx + dy * dy);
    bend = clamp(off / BOW, -1.3, 1.3);
    // Near enough to straight is straight.
    if (Math.abs(bend) < 0.025) bend = 0;
  }
  draw();
}

function follow(e: PointerEvent, el: HTMLElement, fn: (x: number, y: number) => void, done = () => {}) {
  const at = stage.getBoundingClientRect();
  el.setPointerCapture(e.pointerId);
  const go = (q: PointerEvent) => q.pointerId == e.pointerId && fn(q.clientX - at.left, q.clientY - at.top);
  const stop = () => {
    el.removeEventListener('pointermove', go);
    ['pointerup', 'pointercancel'].forEach((n) => el.removeEventListener(n, stop));
    done();
  };
  el.addEventListener('pointermove', go);
  ['pointerup', 'pointercancel'].forEach((n) => el.addEventListener(n, stop));
}

for (const [end, g] of Object.entries(grips) as [End, HTMLElement][]) {
  g.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    // Taken by where it was touched, not by its middle.
    const r = g.getBoundingClientRect();
    const [ox, oy] = [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
    g.classList.add('held');
    follow(e, g, (x, y) => move(end, x - ox, y - oy), () => g.classList.remove('held'));
  });
  g.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 30 : 6;
    const by: Record<string, Point> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (!by[e.key]) return;
    e.preventDefault();
    move(end, parseFloat(g.style.left) + by[e.key][0], parseFloat(g.style.top) + by[e.key][1]);
  });
}

// A new one, straight on the paper. Not with a finger: that scrolls the page.
paper.addEventListener('pointerdown', (e) => {
  if (e.button || e.pointerType == 'touch') return;
  e.preventDefault();
  const at = stage.getBoundingClientRect();
  const from: Point = [e.clientX - at.left, e.clientY - at.top];
  let on = false;
  follow(e, paper, (x, y) => {
    if (!on && Math.hypot(x - from[0], y - from[1]) < 14) return;
    if (!on) {
      on = true;
      seed++;
      spot()[0] = share(...from);
    }
    move('b', x, y);
  });
});

// ── The desk ─────────────────────────────────────────────────────────────────

const radio = (name: string, value: string, inner: string) =>
  `<label><input class="sr" type="radio" name="${name}" value="${value}">${inner}</label>`;
$('.kinds', root).insertAdjacentHTML('beforeend', kinds.map(({ k, name }) => radio('kind', k, `<i class="on"></i><span>${name.replace('-', ' ')}</span>`)).join(''));
$('.tools', root).insertAdjacentHTML('beforeend', PENS.map((p) => radio('pen', p, `<span class="sr">${p}</span>${ART[p]}`)).join(''));

let ring: Ink | undefined;
/** The one that is picked has the library's own circle round it. */
function circled() {
  ring?.remove();
  const el = $(`[name='kind'][value='${kind}'] ~ .on`, root);
  ring = circle(el, { color: 'var(--type)', width: 2.4, padding: [7, 9], draw: 'manual', seed: 4 });
  ring.seek(1);
}

const HINTS: Partial<Record<Pen, string>> = {
  chalk: 'Chalk is white: put it on something dark, or change its colour.',
  highlighter: 'To lay it over words, set the picture to multiply where you use it.',
};
function shown() {
  root.dataset.pen = pen;
  $<HTMLInputElement>(`[name='kind'][value='${kind}']`).checked = true;
  $<HTMLInputElement>(`[name='pen'][value='${pen}']`).checked = true;
  $('#head-knob').hidden = !isArrow(kind);
  $('#passes-knob').hidden = !isRepeated(kind);
  if (grips.m) grips.m.style.display = isArrow(kind) ? '' : 'none';
  input('grain').closest('label')!.hidden = pen == 'highlighter';
  input('colour').value = paint();
  $('#hint').textContent = under?.hint?.() || HINTS[pen] || (matchMedia('(pointer: fine)').matches ? 'Or draw a new one straight on the paper.' : '');
  circled();
  under?.fit?.();
}

root.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name == 'kind') {
    kind = t.value as Kind;
    // Under a word, one kind of line starts lower than another.
    if (under?.frame() && isLine(kind)) place.line = home(true);
  }
  else if (t.name == 'pen') pen = t.value as Pen;
  else return;
  shown();
  draw(true);
});
for (const id of ['thick', 'shake', 'head', 'passes', 'grain']) input(id).addEventListener('input', () => draw());
input('colour').addEventListener('input', () => {
  own = input('colour').value;
  draw();
});
$('#again').addEventListener('click', () => {
  seed = (Math.random() * 1e6) | 0;
  draw(true);
  say('Drawn again');
});

// ── Saving ───────────────────────────────────────────────────────────────────

export const LONG = 2000;
function give(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
const CALLED: Partial<Record<Kind, string>> = { loop: 'loop-arrow', filled: 'scribble-circle', wave: 'wavy-underline', zigzag: 'zigzag-underline', swoosh: 'swoosh-underline' };
const called = (s: Spec) => 'hand-drawn-' + (CALLED[s.kind] ?? s.kind);
const asSvg = (s: Spec, draws = false) => drawing(s, { draws }).svg + '\n';
/** The ink as an image, `scale` times its size on the stage, and where it lies there. */
export async function inked(s: Spec, scale: number): Promise<{ img: HTMLImageElement; box: Box }> {
  const { svg, box } = drawing(s, { scale });
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  return { img, box };
}
export function canvas(w: number, h: number) {
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h) });
  const png = () => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'));
  return { c, g: c.getContext('2d')!, png };
}
async function asPng(s: Spec): Promise<Blob> {
  const { box } = drawing(s);
  const scale = LONG / Math.max(box.w, box.h);
  const { c, g, png } = canvas(box.w * scale, box.h * scale);
  g.drawImage((await inked(s, scale)).img, 0, 0, c.width, c.height);
  return png();
}
const svgFile = (text: string) => new Blob([text], { type: 'image/svg+xml' });
async function savePng(s: Spec, name: string, together?: Under['together']) {
  try {
    const both = await together?.(s);
    give(both?.png ?? (await asPng(s)), (both?.name ?? name) + '.png');
    say('PNG saved');
  } catch {
    $('#hint').textContent = 'This browser could not make the PNG. The SVG works.';
  }
}
$('#svg').addEventListener('click', () => (give(svgFile(asSvg(spec())), called(spec()) + '.svg'), say('SVG saved')));
$('#moving').addEventListener('click', () => (give(svgFile(asSvg(spec(), true)), called(spec()) + '-animated.svg'), draw(true), say('Animated SVG saved')));
$('#png').addEventListener('click', () => void savePng(spec(), called(spec()), under?.together));
// Copied from the button itself, so that it is always what is on the paper.
$('#copy').addEventListener('pointerdown', () => ($('#copy').dataset.copy = asSvg(spec())));
$('#copy').addEventListener('keydown', () => ($('#copy').dataset.copy = asSvg(spec())));
$('#copy').dataset.copy = ' ';

// ── Ready-made ───────────────────────────────────────────────────────────────

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-png],[data-change]');
  const made = b && ALL.find((m) => m.slug == b.closest<HTMLElement>('[data-slug]')!.dataset.slug);
  if (!made) return;
  if ('png' in b.dataset) return void savePng(made.spec, made.slug);
  // The same mark, as big as the paper allows, in the middle of what the title leaves free.
  const s = made.spec;
  ({ kind, pen, bend, seed } = s);
  own = undefined;
  for (const k of ['thick', 'shake', 'head', 'passes'] as const) input(k).value = String(s[k]);
  input('grain').checked = true;
  if (under?.frame()) return void (fresh(), up());
  const { w, h } = size();
  const free = wide() ? { x: 0.5 * w, y: 0.12 * h, w: 0.45 * w, h: 0.76 * h } : { x: 0.12 * w, y: 0.6 * h, w: 0.76 * w, h: 0.34 * h };
  const [dx, dy] = [Math.abs(s.b[0] - s.a[0]), Math.abs(s.b[1] - s.a[1])];
  const bow = isArrow(kind) ? Math.abs(bend) * BOW * Math.hypot(dx, dy) : 0;
  const k = Math.min(free.w / (dx + bow * (dy / Math.hypot(dx, dy))), free.h / (dy + bow * (dx / Math.hypot(dx, dy)) || 1), 2.6);
  const [cx, cy] = [free.x + free.w / 2, free.y + free.h / 2];
  const mid: Point = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
  spot().splice(0, 2, ...[s.a, s.b].map(([x, y]): Point => [(cx + (x - mid[0]) * k) / w, (cy + (y - mid[1]) * k) / h]));
  up();
});
function up() {
  root.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
  shown();
  draw(true);
  grips.b.focus({ preventScroll: true });
}

// ── Start ────────────────────────────────────────────────────────────────────

/** The mark goes back to where it starts. */
export const fresh = () => ((place.line = home(true)), (place.box = home(false)));
/** What is under the ink has changed. */
export function changed(draws = false) {
  shown();
  draw(draws);
}

export async function start(on?: Under) {
  under = on;
  copyButtons();
  await fonts('40px Anton', '40px Caprasimo', '700 28px "Hanken Grotesk Variable"');
  under?.fit?.();
  fresh();
  changed(true);
  let was = wide();
  new ResizeObserver(() => {
    under?.fit?.();
    // A turned phone is another page: start from its own places. On a picture or a word a mark stays where it is.
    if (was != wide()) (was = wide()), under?.frame() || fresh();
    draw();
  }).observe(stage);
}
