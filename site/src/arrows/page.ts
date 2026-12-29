/* The arrow maker: pull a mark by its ends, pick a pen, save it. */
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
import { arrow, circle, type Ink } from 'human-ink';
import { $, $$, copyButtons, fonts, say, still } from '../page';
import { ART } from '../sections/play-art';
import { BOW, drawing, isArrow, isLine, KINDS, PENS, type Kind, type Pen, type Spec } from './ink-file';
import { ALL } from './shelf';

type Point = [number, number];
type End = 'a' | 'b' | 'm';

const root = $('#maker');
const stage = $('.stage', root);
const paper = $('.ink', root);
const grips = Object.fromEntries($$('.grip', root).map((g) => [g.dataset.end!, g])) as Record<End, HTMLElement>;
const input = (id: string) => $<HTMLInputElement>('#' + id);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Where a mark starts out, as shares of the stage: the arrow comes round the title, a box stands beside it. */
const wide = () => matchMedia('(min-aspect-ratio: 1/1)').matches;
const home = (line: boolean): [Point, Point] =>
  line ? (wide() ? [[0.5, 0.2], [0.93, 0.8]] : [[0.12, 0.68], [0.86, 0.9]])
  : wide() ? [[0.53, 0.2], [0.93, 0.84]] : [[0.12, 0.6], [0.88, 0.96]];

let kind: Kind = 'arrow';
let pen: Pen = 'brush';
/** A colour of the visitor's own; without one each pen has its ink. */
let own: string | undefined;
let bend = -0.34;
let seed = 7;
/** Lines and boxes each keep their place while the other is on the paper. Shares of the stage, so they hold when it changes size. */
const place = { line: home(true), box: home(false) };
const spot = () => place[isLine(kind) ? 'line' : 'box'];

const size = () => ({ w: stage.clientWidth, h: stage.clientHeight });
const paint = () => own ?? getComputedStyle(root).getPropertyValue('--paint').trim();
function spec(): Spec {
  const { w, h } = size();
  const [a, b] = spot().map(([x, y]): Point => [x * w, y * h]);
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
  at(grips.m, [(a[0] + b[0]) / 2 - (b[1] - a[1]) * bend * BOW, (a[1] + b[1]) / 2 + (b[0] - a[0]) * bend * BOW]);
}

function move(end: End, x: number, y: number) {
  const { w, h } = size();
  x = clamp(x, 6, w - 6);
  y = clamp(y, 6, h - 6);
  if (end != 'm') spot()[end == 'a' ? 0 : 1] = [x / w, y / h];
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
      const { w, h } = size();
      spot()[0] = [from[0] / w, from[1] / h];
    }
    move('b', x, y);
  });
});

// ── The desk ─────────────────────────────────────────────────────────────────

const radio = (name: string, value: string, inner: string) =>
  `<label><input class="sr" type="radio" name="${name}" value="${value}">${inner}</label>`;
$('.kinds', root).insertAdjacentHTML('beforeend', KINDS.map((k) => radio('kind', k, `<i class="on"></i><span>${k}</span>`)).join(''));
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
  $('#passes-knob').hidden = isArrow(kind);
  grips.m.hidden = !isArrow(kind);
  grips.m.style.display = isArrow(kind) ? '' : 'none';
  $('.grain', root).hidden = pen == 'highlighter';
  input('colour').value = paint();
  $('#hint').textContent = HINTS[pen] ?? (matchMedia('(pointer: fine)').matches ? 'Or draw a new one straight on the paper.' : '');
  circled();
}

root.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.name == 'kind') kind = t.value as Kind;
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

const LONG = 2000;
function give(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
const called = (s: Spec) => `hand-drawn-${s.kind == 'loop' ? 'loop-arrow' : s.kind}`;
const asSvg = (s: Spec, draws = false) => drawing(s, { draws }).svg + '\n';
async function asPng(s: Spec): Promise<Blob> {
  const { box } = drawing(s);
  const scale = LONG / Math.max(box.w, box.h);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(drawing(s, { scale }).svg);
  await img.decode();
  const c = document.createElement('canvas');
  c.width = Math.round(box.w * scale);
  c.height = Math.round(box.h * scale);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/png'));
}
const svgFile = (text: string) => new Blob([text], { type: 'image/svg+xml' });
async function savePng(s: Spec, name: string) {
  try {
    give(await asPng(s), name + '.png');
    say('PNG saved');
  } catch {
    $('#hint').textContent = 'This browser could not make the PNG. The SVG works.';
  }
}
$('#svg').addEventListener('click', () => (give(svgFile(asSvg(spec())), called(spec()) + '.svg'), say('SVG saved')));
$('#moving').addEventListener('click', () => (give(svgFile(asSvg(spec(), true)), called(spec()) + '-animated.svg'), draw(true), say('Animated SVG saved')));
$('#png').addEventListener('click', () => void savePng(spec(), called(spec())));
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
  const { w, h } = size();
  const free = wide() ? { x: 0.5 * w, y: 0.12 * h, w: 0.45 * w, h: 0.76 * h } : { x: 0.12 * w, y: 0.6 * h, w: 0.76 * w, h: 0.34 * h };
  const [dx, dy] = [Math.abs(s.b[0] - s.a[0]), Math.abs(s.b[1] - s.a[1])];
  const bow = isArrow(kind) ? Math.abs(bend) * BOW * Math.hypot(dx, dy) : 0;
  const k = Math.min(free.w / (dx + bow * (dy / Math.hypot(dx, dy))), free.h / (dy + bow * (dx / Math.hypot(dx, dy)) || 1), 2.6);
  const [cx, cy] = [free.x + free.w / 2, free.y + free.h / 2];
  const mid: Point = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
  spot().splice(0, 2, ...[s.a, s.b].map(([x, y]): Point => [(cx + (x - mid[0]) * k) / w, (cy + (y - mid[1]) * k) / h]));
  root.scrollIntoView({ behavior: still() ? 'auto' : 'smooth' });
  shown();
  draw(true);
  grips.b.focus({ preventScroll: true });
});

// ── The library, at work ─────────────────────────────────────────────────────

const words = $('.words');
let at = 0;
$('#move').addEventListener('click', () => (words.className = 'words at-' + (at = (at + 1) % 3)));

// ── Start ────────────────────────────────────────────────────────────────────

copyButtons();
await fonts('40px Anton', '40px Caprasimo', '700 28px "Hanken Grotesk Variable"');
shown();
draw(true);
arrow('#this', '#that', { pen: 'chalk', color: 'var(--paint)', width: 7 });
let was = wide();
new ResizeObserver(() => {
  // A turned phone is another page: start from its own places.
  if (was != wide()) (was = wide()), (place.line = home(true)), (place.box = home(false));
  draw();
}).observe(stage);
document.documentElement.dataset.ready = '';
