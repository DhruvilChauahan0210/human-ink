/*
 * The opening screen. Five sites set the sentence; one line, changing pen at every border,
 * writes its last word. One clock moves that line, so it is always one hand.
 */
import { circle, sketch, write, type Ink, type PenTool } from 'human-ink';
import { $, $$, flip, fonts, inkOn, onInk, seen, still } from '../page';
import { word } from './hero-word';

/** Milliseconds: the first writing, writing again, taking it back, the beat at a border, and the small marks. */
const FIRST = 4400;
const AGAIN = 2200;
const BACK = 780;
const BEAT = 120;
const MARKS = 620;

/** `tall`: the width on an upright screen, where every border is crossed going straight down, so all five must be as wide there. */
const PENS: { pen: PenTool; width: number; tall: number; seed: number; tallSeed?: number }[] = [
  { pen: 'chalk', width: 29, tall: 40, seed: 4 },
  { pen: 'fountain', width: 38, tall: 33, seed: 4 },
  { pen: 'brush', width: 44, tall: 29, seed: 9, tallSeed: 12 },
  { pen: 'pencil', width: 27, tall: 32, seed: 4 },
  { pen: 'marker', width: 29, tall: 26, seed: 4 },
];

const tall = () => innerWidth <= innerHeight;
const unit = () => (tall() ? Math.min(innerWidth / 390, innerHeight / 720) : Math.min(innerWidth / 1440, innerHeight / 900));
const part = (t: number) => Math.min(1, Math.max(0, t));

// ── Drawings ─────────────────────────────────────────────────────────────────
function drawings() {
  $('#hero-spokes').innerHTML = [43, 173].map((x) => Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2 + 0.1;
    return `<path d="M${x} 88L${(x + 41 * Math.cos(a)).toFixed(1)} ${(88 + 41 * Math.sin(a)).toFixed(1)}"/>`;
  }).join('')).join('');

  // A section through the stair, going down to the garden: 226 wide, 190 tall.
  const [go, rise, n] = [13, 9.5, 12];
  const [x0, y0] = [44, 40];
  const steps = Array.from({ length: n }, () => `v${rise}h${go}`).join('');
  const end = [x0 + go * n, y0 + rise * n];
  const posts = Array.from({ length: n / 2 }, (_, i) => `M${x0 + go * (i * 2 + 0.5)} ${y0 + rise * (i * 2 + 1)}v-31`).join('');
  $('#hero-stair').innerHTML = `<svg viewBox="0 0 226 190" aria-hidden="true">
    <defs><pattern id="hero-earth" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V5" stroke-width="1.1"/></pattern></defs>
    <path d="M0 ${y0}H${x0}${steps}H226V${end[1] + 12}H${end[0] - 6}L${x0 - 4} ${y0 + 14}H0Z" fill="#22262a"/>
    <path d="M0 ${y0 + 14}H${x0 - 4}L${end[0] - 6} ${end[1] + 12}H226V190H0Z" fill="url(#hero-earth)" stroke="none"/>
    <path d="${posts}" stroke-width=".8"/>
    <path d="M0 ${y0 - 31}H${x0}L${end[0]} ${end[1] - 31}H214" stroke-width="2"/>
  </svg>`;
}

// ── The line and the small marks ─────────────────────────────────────────────
/** A slice's piece of the line. Its ink is laid when the hand gets there: that is the slow part. */
interface Part { lay: () => Ink; ink?: Ink; from: number; to: number; at: number }
let parts: Part[] = [];
let marks: Ink[] | undefined;
let ring: Ink | undefined;
let line: ReturnType<typeof word>;

function lay() {
  parts.forEach((p) => p.ink?.remove());
  marks?.forEach((m) => m.remove());
  marks = undefined;
  // The notes to be handwritten stay out of sight until there is ink for them.
  $('#hero').setAttribute('data-bare', '');
  const stage = $('#hero .stage');
  const [W, H] = [stage.clientWidth, stage.clientHeight];
  const [up, u] = [tall(), unit()];
  line = word({ W, H, u, tall: up });
  const k = up ? Math.min(u, H / 728) * 0.5 : u;
  parts = $$('#hero .ink').map((el, i) => {
    const { pen } = PENS[i];
    const seed = (up && PENS[i].tallSeed) || PENS[i].seed;
    const width = up ? PENS[i].tall : PENS[i].width;
    const reach = width * k * 11 + 60;
    const cut = line.cut(i, up ? 0 : W * 0.05, reach, pen == 'brush' && !up ? 40 * k : reach);
    // No tremor of the pen's own: each piece would shake differently, and they must meet at the borders.
    return { from: cut.from, to: cut.to, at: -1, lay: () => sketch(el, cut.d, { pen, color: 'var(--paint)', seed, width: width * k, roughness: 0, draw: 'manual' }) };
  });
}
function small() {
  $('#hero').removeAttribute('data-bare');
  const u = unit();
  return tall() ? [] : [
    write('#hero-pie', { pen: 'chalk', color: 'var(--paint)', draw: 'manual' }),
    write('#hero-addr', { pen: 'fountain', draw: 'manual' }),
    circle('#hero-nine', { pen: 'brush', color: 'var(--paint)', width: 6 * u, draw: 'manual' }),
    write('#hero-cat', { pen: 'pencil', color: 'var(--paint)', draw: 'manual' }),
    circle('#hero-four', { pen: 'marker', color: 'var(--paint)', width: 5 * u, draw: 'manual' }),
  ];
}

// ── One clock ────────────────────────────────────────────────────────────────
/** How far along the line the hand is (its own length, 0 to 1), and how far the small marks are. */
let pos = 0;
let extra = 0;
let frame = 0;
/** How many pieces the hand has a pen for. */
let laid = 0;
const READY = 1e-6;

function paint() {
  const s = pos * line.length;
  for (const [i, q] of parts.entries()) {
    // A piece that is ready but not reached holds a dot of ink, out of sight beyond its border.
    const t = i < laid ? Math.max(READY, part((s - q.from) / (q.to - q.from))) : 0;
    if (t && !q.ink) q.ink = q.lay();
    if (t !== q.at) q.ink?.seek((q.at = t));
  }
}
const paintMarks = () => (extra ? (marks ??= small()) : marks)?.forEach((m, i) => m.seek(part((extra - i * 0.12) / 0.52)));

function stop() {
  cancelAnimationFrame(frame);
  frame = 0;
}
function settle(on: boolean) {
  stop();
  laid = on ? parts.length : 0;
  pos = extra = +on;
  paint();
  paintMarks();
}
/** Write from wherever the hand is to the end. */
function writeOn(ms: number) {
  stop();
  if (still()) return settle(true);
  const go = line.rhythm(ms, (BEAT * ms) / FIRST);
  // The pen is already down: the first ink comes with the first picture of the page.
  pos ||= (line.enters + 24 * unit()) / line.length;
  laid ||= 1;
  paint();
  const had = extra;
  let t = go.when(pos * line.length);
  let was = 0;
  const tick = (now: number) => {
    // The hand waits for a slow machine: it never skips ahead.
    t += Math.min(50, now - (was || now));
    was = now;
    // At a border: the next pen, and in the same rest one more section of the page made ready.
    if (laid < parts.length && pos * line.length >= line.rests[laid - 1]) {
      laid++;
      paint();
      void chores.shift()?.();
      was = 0;
      frame = requestAnimationFrame(tick);
      return;
    }
    if (pos < 1) {
      pos = t >= ms ? 1 : go.at(t) / line.length;
      paint();
    }
    if (t > ms) {
      extra = Math.min(1, had + (t - ms) / MARKS);
      paintMarks();
    }
    frame = pos < 1 || extra < 1 ? requestAnimationFrame(tick) : 0;
  };
  frame = requestAnimationFrame(tick);
}
/** Take it back, quicker than it came, the marks with it. */
function unwrite(then: () => void) {
  stop();
  const end = () => {
    settle(false);
    then();
  };
  if (still()) return end();
  const [from, had] = [pos, extra];
  const ms = 260 + (BACK - 260) * from;
  let t0 = 0;
  const tick = (now: number) => {
    const t = part((now - (t0 ||= now)) / ms);
    if (t >= 1) return end();
    pos = from * (1 - t * t * (1.6 - 0.6 * t));
    extra = had * part(1 - t * 2.4);
    paint();
    paintMarks();
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
}

// ── The rest of the page ─────────────────────────────────────────────────────
/** Making the other sections ready is slow too. It waits for the rests in the writing, or for the first sign of a reader who wants more. */
let chores: (() => Promise<void>)[] = [];
const hurry = () => chores.splice(0).forEach((c) => void c());

// ── The switch ───────────────────────────────────────────────────────────────
/** What the visitor asked for last; the page's ink follows once the line is gone. */
let want = true;
let mine = false;
function set(on: boolean) {
  want = on;
  $('#ink-switch').setAttribute('aria-checked', String(on));
  if (on) {
    if (!inkOn()) tell(true, 200);
    ring?.replay();
    writeOn(AGAIN);
  } else {
    ring?.seek(0);
    unwrite(() => want || tell(false, 0));
  }
}
function tell(on: boolean, ms: number) {
  mine = true;
  flip(on, ms);
  mine = false;
}

export function init(others: (() => Promise<void>)[]) {
  drawings();
  const all = others.map((job) => new Promise<void>((done) => chores.push(() => job().then(done))));
  lay();
  settle(false);
  const hero = $('#hero');
  const top = !location.hash && !scrollY;
  if (top) writeOn(FIRST);
  else seen(hero, () => {
    if (want) writeOn(FIRST);
  }, 0.2);
  // Nobody watching: finish at once rather than draw off screen.
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting && frame && want) settle(true);
    if (!e.isIntersecting) hurry();
  }).observe(hero);
  if (still() || !top) hurry();
  for (const e of ['scroll', 'wheel', 'touchmove', 'keydown', 'pointerdown', 'hashchange']) addEventListener(e, hurry, { once: true, passive: true });
  setTimeout(hurry, 7000);
  return Promise.all([type(), ...all]);
}

/** What has to wait for the typefaces. */
async function type() {
  await fonts('30px "La Belle Aurore"', '30px "Long Cang"', '20px "Alegreya Variable"', '20px "Archivo Variable"', '800 20px "Hanken Grotesk Variable"');
  ring = circle('#ink-switch b', { pen: 'marker', color: '#d4001a', padding: [9, 17], draw: 'manual' });

  if (still()) ring.seek(1);
  else ring.replay();

  $('#ink-switch').addEventListener('click', () => set(!want));
  // Ink switched from somewhere else on the page.
  onInk((on) => {
    if (mine || on == want) return;
    want = on;
    $('#ink-switch').setAttribute('aria-checked', String(on));
    ring?.seek(+on);
    settle(on);
  });

  let was = `${innerWidth} ${innerHeight}`;
  let wait = 0;
  addEventListener('resize', () => {
    clearTimeout(wait);
    wait = window.setTimeout(() => {
      if (was == (was = `${innerWidth} ${innerHeight}`)) return;
      lay();
      settle(want);
      if (!want && inkOn()) tell(false, 0);
    }, 80);
  });
}
