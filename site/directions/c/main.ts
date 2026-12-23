import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource-variable/inter';
import '@fontsource-variable/familjen-grotesk';
import '@fontsource/spline-sans-mono/latin-500.css';
import '@fontsource/zhi-mang-xing/latin-400.css';
import { sketch, underline, write, type Ink } from 'human-ink';
import type { Point } from '../../../src/pen';
import { HandBrush, sweep, trace, type Sweep } from './brush';

const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)!;
const stage = $('#stage');
const grey = $<HTMLCanvasElement>('#grey').getContext('2d')!;
const tone = $<HTMLCanvasElement>('#tone').getContext('2d')!;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = matchMedia('(max-aspect-ratio:1/1)');
const TONES = ['#0f55d0', '#1463ea', '#2a76f3'];
const INTER = '"Inter Variable", Inter, sans-serif';

let W = 0, H = 0, dpr = 1;

// ── The grey page ────────────────────────────────────────────────────────────
// Measured off the living one, so the two agree to the pixel.

const DULL = `.red{fill:#d3d7dc}.yel{fill:#eceef1}.pink{fill:#f0f1f4}.navy{fill:#c0c5cc}.white{fill:#fafbfc}.green{fill:#e6e8ec}.lime{fill:#dcdfe4}
.s-red,.s-yel,.s-pink,.s-navy,.s-white{fill:none}.s-red{stroke:#d3d7dc}.s-yel{stroke:#eceef1}.s-pink{stroke:#e2e5e9}.s-navy{stroke:#c0c5cc}.s-white{stroke:#e9ebee}`;
const pictures = new Map<Element, HTMLImageElement>();
async function dullPictures() {
  await Promise.all([...document.querySelectorAll('[data-pic]')].map(async (pic) => {
    const svg = pic.querySelector('svg')!;
    const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number);
    const img = new Image();
    img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * 3}" height="${h * 1.5}" viewBox="${-w} 0 ${w * 3} ${h * 1.5}"><style>${DULL}</style>${$('#defs').innerHTML}${svg.innerHTML}</svg>`);
    await img.decode().catch(() => {});
    pictures.set(pic, img);
  }));
}

function dullPage() {
  const g = grey;
  const o = stage.getBoundingClientRect();
  const at = (r: DOMRect) => ({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  for (const [pic, img] of pictures) {
    const b = at(pic.getBoundingClientRect());
    if (b.w) g.drawImage(img, b.x - b.w, b.y, b.w * 3, b.h * 1.5); // with room either side
  }
  g.textBaseline = 'alphabetic';

  // The headline, letter over letter.
  const h1 = $('#h1');
  const cs = getComputedStyle(h1);
  const size = parseFloat(cs.fontSize);
  g.font = `400 ${size}px ${cs.fontFamily}`;
  const face = g.measureText('x');
  g.font = `600 100px ${INTER}`;
  const k = face.actualBoundingBoxAscent / g.measureText('x').actualBoundingBoxAscent;
  g.font = `600 ${100 * k}px ${INTER}`;
  g.fillStyle = '#b3b8c0';
  g.textAlign = 'center';
  const range = document.createRange();
  const walk = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode as Text;
    [...text.data].forEach((c, i) => {
      if (c == ' ') return;
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      const b = at(range.getBoundingClientRect());
      g.fillText(c, b.x + b.w / 2, b.y + b.h - face.fontBoundingBoxDescent);
    });
  }

  g.textAlign = 'left';
  for (const el of document.querySelectorAll<HTMLElement>('[data-g]')) {
    const b = at(el.getBoundingClientRect());
    const s = parseFloat(getComputedStyle(el).fontSize);
    const kind = el.dataset.g;
    if (kind == 'field' || kind == 'button') {
      g.fillStyle = kind == 'field' ? '#eef0f2' : '#c9cdd3';
      g.beginPath();
      g.roundRect(b.x, b.y, b.w, b.h, 8);
      g.fill();
      if (kind == 'field') continue;
    }
    g.fillStyle = kind == 'button' ? '#fff' : kind == 'nav' ? '#6d727a' : '#8d929b';
    g.font = `${kind == 'text' || kind == 'code' ? 400 : 500} ${s * (kind == 'nav' && el.classList.contains('name') ? 0.82 : 0.94)}px ${INTER}`;
    if (kind == 'text') {
      const lines = [''];
      for (const w of el.dataset.dull!.split(' ')) {
        const next = (lines[lines.length - 1] + ' ' + w).trim();
        if (g.measureText(next).width > b.w * 0.94) lines.push(w);
        else lines[lines.length - 1] = next;
      }
      const lh = parseFloat(getComputedStyle(el).lineHeight);
      lines.forEach((l, i) => g.fillText(l, b.x, b.y + lh * (i + 0.74)));
      continue;
    }
    const t = el.textContent!.trim();
    g.textAlign = kind == 'button' ? 'center' : 'left';
    g.fillText(t, kind == 'button' ? b.x + b.w / 2 : b.x + parseFloat(getComputedStyle(el).paddingLeft), b.y + b.h / 2 + s * 0.33);
    g.textAlign = 'left';
  }
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = g.strokeStyle = '#000';
  g.lineCap = 'round';
}

// ── The sweeps ───────────────────────────────────────────────────────────────

let sweeps: { s: Sweep; from: number; to: number; done: number }[] = [];
function plan() {
  const add = (p: [number, number][], width: number, from: number, to: number, seed: number, dry?: number, start?: number) =>
    sweeps.push({ s: sweep(p as Point[], width, seed, dry, start), from, to, done: 0 });
  sweeps = [];
  // The name gets a dab of its own.
  const name = $('.name').getBoundingClientRect();
  const nh = name.height;
  const ny = name.top + nh * 0.55;
  const dab: [number, number][] = [[name.left - nh * 0.9, ny + nh * 0.14], [name.left + name.width * 0.3, ny - nh * 0.16], [name.left + name.width * 0.7, ny + nh * 0.14], [name.right + nh * 2, ny - nh * 0.12]];
  if (portrait.matches) {
    add(dab, nh * 2, 1420, 1640, 12, 0.9, 0.2);
    // Across the headline first, its side cutting the second line in half, then down the page from inside that.
    const h1 = $('#h1').getBoundingClientRect();
    const line = h1.height / 4;
    const p = (x: number, y: number): [number, number] => [x * W, y];
    const cut = h1.top + line * 1.6;
    const across = line * 2.9;
    const mid = cut + across / 2;
    add([p(-0.12, mid + line * 0.08), p(0.3, mid - line * 0.06), p(0.65, mid + line * 0.07), p(1.1, mid - line * 0.08)], across, 0, 520, 4, 0.12, 0.2);
    const w = W * 0.44;
    const [land, end, low] = [0.2, 40 / w, H + 14];
    const top = cut + line * 0.9;
    add([p(0.8, top), p(0.84, H * 0.5), p(0.76, H * 0.7), p(0.8, low)], w, 430, 860, 9, end, land);
    add([p(0.2, top), p(0.23, H * 0.5), p(0.17, H * 0.7), p(0.21, low)], w, 760, 1190, 14, end, land);
    add([p(0.5, top), p(0.47, H * 0.5), p(0.54, H * 0.7), p(0.5, low + 4)], w, 1090, 1500, 21, end, land);
    return;
  }
  add(dab, nh * 2.1, 1560, 1780, 12, 0.9, 0.2);
  // In the headline's own units, from the top left; the right-hand ends follow the screen.
  const u = Math.min(W / 100, H * 0.016);
  const p = (x: number, y: number): [number, number] => [x * u, y * u];
  const r = W / u;
  add([p(r + 6, 9), p(r - 22, 15.5), p(r - 34, 10.5), p(r - 58, 15)], 23 * u, 0, 560, 4, 1.5, 0.2);
  add([p(0.4, 36), p(r * 0.3, 31.5), p(r * 0.62, 37), p(r + 8, 29)], 22 * u, 470, 1080, 17, 0.3, 0.36);
  add([p(0.3, 49.2), p(r * 0.35, 53), p(r * 0.6, 47.5), p(r - 0.5, 51)], 18.4 * u, 1000, 1640, 30, 0.95, 0.2);
}

/** The shades of the paint lie on the sky from the start, hidden: the brush only has to take the grey away. */
function shade(q: (typeof sweeps)[number]) {
  for (const t of [0, 1, 2]) {
    trace(tone, q.s, 0, 1, t);
    tone.fillStyle = TONES[t];
    tone.fill();
  }
}
function paint(q: (typeof sweeps)[number], to: number) {
  if (to <= q.done) return;
  trace(grey, q.s, q.done, to);
  grey.fill();
  q.done = to;
}

// ── The visitor's own paint ──────────────────────────────────────────────────

const mine: number[] = []; // x0 y0 x1 y1 w tone, as shares of the stage
const hand = new HandBrush(160);
const dab = (x0: number, y0: number, x1: number, y1: number, w: number, shadeOf: number) => {
  tone.strokeStyle = TONES[shadeOf];
  for (const g of [grey, tone]) {
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
};
let raf = 0, last = 0;
function brushFrame(now: number) {
  const more = hand.step(Math.min(40, now - last || 16), (x0, y0, x1, y1, w, t) => {
    dab(x0, y0, x1, y1, w, t);
    if (mine.length < 1.5e6) mine.push(x0 / W, y0 / H, x1 / W, y1 / H, w, t);
  });
  last = now;
  raf = more ? requestAnimationFrame(brushFrame) : 0;
}
/** The dare has been taken: the note goes before the paint gets there. */
const taken = () => $('#over').classList.add('gone');
function follow(x: number, y: number) {
  taken();
  hand.to(x, y);
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(brushFrame); }
}

// ── Pen marks ────────────────────────────────────────────────────────────────

let inks: Ink[] = [];
function pens(delay: number) {
  inks.forEach((i) => i.remove());
  const u = Math.min(W / 100, H * 0.016);
  const when = (ms: number, duration: number) => ({ draw: 'view' as const, delay: delay && delay + ms, duration: delay ? duration : 1 });
  const navy = '#0c1a57';
  const red = '#f4401c';
  inks = portrait.matches
    ? [
        sketch('#tall', 'M322 611C304 586 272 556 229 533', { pen: 'ink', color: navy, width: 2.4, viewBox: [390, 844], seed: 3, ...when(0, 420) }),
        underline('#hand', { pen: 'brush', color: '#fff', seed: 4, ...when(300, 350) }),
        write('#dare', { pen: 'brush', color: red, ...when(550, 500) }),
        sketch('#over', ['M98 80C84 79 73 85 69 100', 'M61 93C64 96 67 99 69 102C72 99 76 96 80 95'], { pen: 'brush', color: red, width: 3.2, seed: 6, ...when(850, 280) }),
      ]
    : [
        // The string: from the hand on the hill to the kite.
        sketch('#wide', 'M1209 712C1202 640 1168 520 1096 424', { pen: 'ink', color: navy, width: 0.3 * u, viewBox: [1440, 900], seed: 3, ...when(0, 420) }),
        underline('#hand', { pen: 'brush', color: '#fff', width: 1.1 * u, seed: 4, ...when(300, 350) }),
        ...(H <= 520 ? [] : [write('#dare', { pen: 'brush', color: red, ...when(550, 420) }), sketch('#over', [`M${26.2 * u} ${4.6 * u}C${23.4 * u} ${4.4 * u} ${21.6 * u} ${5.6 * u} ${21.2 * u} ${8 * u}`, `M${20.1 * u} ${6.7 * u}C${20.5 * u} ${7.3 * u} ${20.8 * u} ${7.8 * u} ${21.1 * u} ${8.3 * u}C${21.6 * u} ${7.8 * u} ${22.2 * u} ${7.4 * u} ${22.8 * u} ${7.1 * u}`], { pen: 'brush', color: red, width: 0.42 * u, seed: 6, ...when(850, 280) })]),
      ];
}

// ── Go ───────────────────────────────────────────────────────────────────────

function fit() {
  W = stage.clientWidth;
  H = stage.clientHeight;
  dpr = Math.min(2, devicePixelRatio || 1);
  for (const c of [grey, tone]) {
    c.canvas.width = Math.round(W * dpr);
    c.canvas.height = Math.round(H * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  hand.size(Math.min(210, Math.max(104, W * 0.12)));
  dullPage();
  plan();
  sweeps.forEach(shade);
}

let settled = false;
function settle() {
  sweeps.forEach((q) => paint(q, 1));
  tone.lineCap = 'round';
  for (let i = 0; i < mine.length; i += 6) dab(mine[i] * W, mine[i + 1] * H, mine[i + 2] * W, mine[i + 3] * H, mine[i + 4], mine[i + 5]);
  settled = true;
}

async function open() {
  await Promise.all([
    dullPictures(),
    ...['400 80px "Bagel Fat One"', `600 80px ${INTER}`, '500 16px "Familjen Grotesk Variable"', '500 16px "Spline Sans Mono"', '400 40px "Zhi Mang Xing"'].map((f) => document.fonts.load(f)),
  ]);
  fit();
  stage.classList.add('on');
  if (still.matches) {
    settle();
    pens(0);
  } else {
    pens(1800);
    let t0 = 0;
    const tick = (now: number) => {
      if (settled) return;
      const t = now - (t0 ||= now) - 300;
      let more = false;
      for (const q of sweeps) {
        const k = Math.min(1, Math.max(0, (t - q.from) / (q.to - q.from)));
        // An arm: quick to start, slowing as the paint runs out.
        paint(q, k < 0.5 ? 1.7 * k * k + 0.15 * k : 1 - (1 - k) ** 2 * 1.7 * 0.882 - (1 - k) * 0.118);
        more ||= k < 1;
      }
      if (more) requestAnimationFrame(tick);
      else settle();
    };
    requestAnimationFrame(tick);
  }

  let was = `${W} ${H}`;
  new ResizeObserver(() => {
    if (`${stage.clientWidth} ${stage.clientHeight}` == was) return;
    fit();
    was = `${W} ${H}`;
    settle();
    pens(0);
  }).observe(stage);
}
open();

stage.addEventListener('pointermove', (e) => settled && follow(e.clientX, e.clientY), { passive: true });
stage.addEventListener('pointerdown', (e) => settled && follow(e.clientX, e.clientY), { passive: true });
for (const e of ['pointerup', 'pointercancel'] as const) stage.addEventListener(e, (v) => (v as PointerEvent).pointerType != 'mouse' && setTimeout(() => hand.lift(), 160));

// What the keyboard reaches gets painted in, so its focus ring is never under the grey.
stage.addEventListener('focusin', (e) => {
  const el = e.target as HTMLElement;
  if (!W || !el.matches(':focus-visible')) return;
  taken();
  const b = el.getBoundingClientRect();
  const y = b.top + b.height / 2;
  const q = { s: sweep([[b.left - 60, y + 6], [b.left, y - 6], [b.right, y + 6], [b.right + 70, y - 4]], b.height + 64, 8, 0.4, 0.2), from: 0, to: 1, done: 0 };
  sweeps.push(q);
  shade(q);
  let k = still.matches ? 0.999 : 0;
  const go = () => { k = Math.min(1, k + 0.07); paint(q, k); if (k < 1) requestAnimationFrame(go); };
  go();
});

const button = $<HTMLButtonElement>('#copy');
let back = 0;
button.addEventListener('click', async () => {
  let ok = true;
  try {
    await navigator.clipboard.writeText('npm i human-ink');
  } catch {
    const r = document.createRange();
    r.selectNodeContents($('code'));
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(r);
    ok = document.execCommand('copy');
  }
  button.textContent = ok ? 'Copied' : 'Press Ctrl C';
  $('#said').textContent = ok ? 'Copied npm i human-ink' : 'Selected. Press Ctrl C to copy.';
  clearTimeout(back);
  back = window.setTimeout(() => (button.textContent = 'Copy'), 1800);
});
