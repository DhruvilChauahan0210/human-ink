import '@fontsource/rozha-one/latin-400.css';
import '@fontsource/spline-sans-mono/latin-400.css';
import '@fontsource-variable/familjen-grotesk';
import { highlight, mark, type Ink, type MarkOptions, type MarkType, type PenTool } from 'human-ink';
import { ART } from './tools-art';

type Name = keyof typeof ART;
type Kind = 'circle' | 'underline' | 'box' | 'strike' | 'highlight';
interface Mark { from: number; to: number; type: Kind; passes?: number }
interface Drawn extends Mark { ink: Ink; run: HTMLElement; raf: number }

/** `suits`: the mark a pen makes unless told otherwise. `wide`: its line, as a share of the type size. */
const PENS: Record<Name, { label: string; suits: Kind; wide: number; ground: string; tip: [number, number]; poster: [string, string, Kind, number?][] }> = {
  fountain: { label: 'Fountain pen', suits: 'underline', wide: 0.075, ground: '#c6d9f5', tip: [60, 4], poster: [['bread', 'bread', 'underline', 2]] },
  pencil: { label: 'Pencil', suits: 'circle', wide: 0.05, ground: '#f6d743', tip: [60, 6], poster: [['runs', 'out.', 'circle', 2]] },
  marker: { label: 'Marker', suits: 'box', wide: 0.1, ground: '#ff6a2b', tip: [74, 8], poster: [['bread', 'bread', 'box']] },
  highlighter: { label: 'Highlighter', suits: 'highlight', wide: 0.12, ground: '#ffffff', tip: [77, 7], poster: [['the', 'bread', 'highlight']] },
  brush: { label: 'Brush', suits: 'circle', wide: 0.13, ground: '#f6b0c3', tip: [64, 2], poster: [['bread', 'bread', 'circle']] },
  // Open, struck out: the bread has run out.
  chalk: { label: 'Chalk', suits: 'strike', wide: 0.11, ground: '#1c3a32', tip: [62, 25], poster: [['open', 'open', 'strike'], ['runs', 'out.', 'underline']] },
};
const KINDS: Kind[] = ['circle', 'underline', 'box', 'strike'];
const FIRST = 'Open until the bread runs out.';
/** The sign as it was set: the word that ends each line. */
const ENDS = [1, 3];
const asSet = () => words.join(' ') == FIRST;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const root = document.documentElement;
const h1 = $('line');
const stage = h1.parentElement!;
const still = matchMedia('(prefers-reduced-motion: reduce)');

let pen: Name = 'brush';
let kind: Kind = 'circle';
let words: string[] = FIRST.split(' ');
let drawn: Drawn[] = [];
let last: Mark | undefined;
/** Until you mark something yourself, each pen shows its own poster. */
let mine = false;

// ── Ink ──────────────────────────────────────────────────────────────────────

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
function run(d: { ink: Ink; raf: number }, from: number, to: number, ms: number, wait = 0, done?: () => void) {
  cancelAnimationFrame(d.raf);
  if (still.matches) return d.ink.seek(to), done?.();
  let t0 = 0;
  const step = (now: number) => {
    t0 ||= now + wait;
    const t = Math.min(1, Math.max(0, (now - t0) / ms));
    d.ink.seek(from + (to - from) * ease(t));
    if (t < 1) d.raf = requestAnimationFrame(step);
    else done?.();
  };
  d.raf = requestAnimationFrame(step);
}

function ink(el: HTMLElement, type: Kind, size: number, passes = 1, neat = false): Ink {
  const o: MarkOptions = { draw: 'manual', color: 'var(--paint)', passes };
  if (type == 'highlight') return highlight(el, o);
  o.pen = (pen == 'highlighter' ? 'marker' : pen) as PenTool;
  o.width = Math.max(2, size * PENS[pen].wide);
  if (type == 'strike') o.width *= 0.8;
  // Set this tight, a loop has to keep close to its word.
  if (el.className == 'run' && type == 'circle') {
    o.padding = neat ? [size * 0.075, size * 0.14] : [size * 0.125, size * 0.155];
    if (neat) o.roughness = 0.5;
  }
  if (el.className == 'run' && type == 'box') o.padding = [size * 0.05, size * 0.12];
  return mark(el, type as MarkType, o);
}

const spans = () => Array.from(h1.querySelectorAll<HTMLElement>('[data-w]'));
const bare = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const plain = (m: Mark) => words.slice(m.from, m.to + 1).map(bare).filter(Boolean).join('-') || 'word';

function draw(m: Mark, wait = 0): number {
  const all = spans();
  const held = document.activeElement as HTMLElement | null;
  const el = document.createElement('span');
  el.className = 'run';
  all[m.from].before(el);
  // The words and the spaces between them.
  for (let n = el.nextSibling; n; ) {
    const next: ChildNode | null = n.nextSibling;
    el.append(n);
    if (n == all[m.to]) break;
    n = next;
  }
  if (held && el.contains(held)) held.focus({ preventScroll: true });
  const size = parseFloat(getComputedStyle(h1).fontSize);
  const d: Drawn = { ...m, run: el, ink: ink(el, m.type, size, m.passes, h1.classList.contains('as-set')), raf: 0 };
  drawn.push(d);
  all.slice(m.from, m.to + 1).forEach((w) => w.setAttribute('aria-pressed', 'true'));
  const ms = (m.type == 'circle' || m.type == 'box' ? 900 : 480) + (m.to - m.from) * 120;
  run(d, 0, 1, ms, wait);
  return ms;
}

function lift(d: Drawn, slow = false) {
  drawn = drawn.filter((x) => x != d);
  const out = () => {
    d.ink.remove();
    const held = document.activeElement as HTMLElement | null;
    const back = held && d.run.contains(held);
    d.run.replaceWith(...Array.from(d.run.childNodes));
    if (back) held.focus({ preventScroll: true });
  };
  spans().slice(d.from, d.to + 1).forEach((w) => w.setAttribute('aria-pressed', 'false'));
  cancelAnimationFrame(d.raf);
  if (!slow) return out();
  // Drawn backwards, off the page. The words are free again at once.
  const ghost = d.run.nextElementSibling?.classList.contains('human-ink') ? d.run.nextElementSibling : d.run.previousElementSibling;
  if (!ghost || still.matches) return out();
  const copy = ghost.cloneNode(true) as SVGSVGElement;
  const [a, b] = [ghost.getBoundingClientRect(), h1.getBoundingClientRect()];
  copy.style.translate = `${a.left - b.left}px ${a.top - b.top}px`;
  copy.style.top = copy.style.left = '0';
  out();
  h1.append(copy);
  copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(() => copy.remove());
}

/** One run of words may sit on two lines: a mark for each. */
function byLine(from: number, to: number): [number, number][] {
  const tops = spans().map((w) => w.offsetTop);
  const out: [number, number][] = [];
  for (let i = from; i <= to; i++) {
    const l = out[out.length - 1];
    if (l && Math.abs(tops[i] - tops[l[0]]) < 4) l[1] = i;
    else out.push([i, i]);
  }
  return out;
}

function drawAll(ms: Mark[], wait = 0) {
  drawn.slice().forEach((d) => lift(d));
  ms.flatMap((m) => byLine(m.from, m.to).map(([from, to]) => ({ ...m, from, to }))).forEach((m) => (wait += draw(m, wait) + 60));
  last = ms[0];
  code();
}

function poster(): Mark[] {
  const at = words.map(bare);
  return PENS[pen].poster.flatMap(([a, b, type, passes]) => {
    const from = at.indexOf(bare(a));
    const to = at.indexOf(bare(b), from);
    return from < 0 || to < 0 ? [] : [{ from, to, type, passes }];
  });
}

/** The reader's own hand: mark these words, or take the mark off. */
function touch(from: number, to: number) {
  if (from > to) [from, to] = [to, from];
  const under = drawn.filter((d) => d.from <= to && d.to >= from);
  under.forEach((d) => lift(d, true));
  mine = true;
  const say = words.slice(from, to + 1).join(' ');
  if (from == to && under.length) {
    last = drawn[drawn.length - 1];
    $('say').textContent = `Mark removed from ${say}`;
  } else {
    let wait = 0;
    byLine(from, to).forEach(([a, b]) => (wait += draw({ from: a, to: b, type: kind }, wait) + 60));
    last = { from, to, type: kind };
    $('say').textContent = `${say}: ${kind}, ${PENS[pen].label.toLowerCase()}`;
  }
  code();
}

function code() {
  const el = $('code');
  if (!last) {
    el.textContent = 'Mark a word to see its code.';
    $('copy').hidden = true;
    return;
  }
  $('copy').hidden = false;
  const id = plain(last);
  const more = last.passes ? `, passes: ${last.passes}` : '';
  el.textContent =
    last.type == 'highlight' ? `highlight('#${id}', { color: '#e2fb12' })`
    : pen == 'highlighter' ? `${last.type}('#${id}', { pen: 'marker', color: '#e2fb12' })`
    : `${last.type}('#${id}', { pen: '${pen}'${more} })`;
}

// ── The headline ─────────────────────────────────────────────────────────────

function build() {
  h1.replaceChildren(
    ...words.flatMap((w, i) => {
      const s = document.createElement('span');
      s.textContent = w;
      s.dataset.w = String(i);
      s.tabIndex = i ? -1 : 0;
      s.setAttribute('role', 'button');
      s.setAttribute('aria-pressed', 'false');
      // Its own line breaks, while the words are the ones it was set for.
      return i ? [asSet() && ENDS.includes(i - 1) ? document.createElement('br') : ' ', s] : [s];
    }),
  );
  h1.classList.toggle('as-set', asSet());
}

/** As big as the words can go. */
function fit() {
  h1.style.setProperty('--hang', '0px');
  const cs = getComputedStyle(stage);
  const w = stage.clientWidth - 2 * parseFloat(cs.paddingLeft);
  const h = stage.clientHeight;
  let [lo, hi] = [28, 640];
  while (hi - lo > 0.5) {
    const s = (lo + hi) / 2;
    h1.style.fontSize = s + 'px';
    // Room above and below for a mark.
    if (h1.offsetHeight + s * (h1.classList.contains('as-set') ? 0 : w < 700 ? 0.3 : 0.1) <= h && h1.scrollWidth <= w + 1) lo = s;
    else hi = s;
  }
  // A little smaller is better when it saves a line.
  if (h1.classList.contains('as-set')) {
    const size = Math.floor(lo * 10) / 10;
    h1.style.fontSize = size + 'px';
    // The middle line hangs to the right, short of the edge by the room a loop needs.
    const row = spans();
    const over = row[3].getBoundingClientRect().right - row[2].getBoundingClientRect().left;
    h1.style.setProperty('--hang', Math.max(0, w - over - size * 0.14) + 'px');
    return;
  }
  const lines = (s: number) => ((h1.style.fontSize = s + 'px'), Math.round(h1.offsetHeight / (s * 0.98)));
  const most = lines(lo);
  let best = lo;
  for (let s = lo; s > lo * 0.88; s -= lo * 0.005) {
    if (lines(s) >= most) continue;
    best = s;
    break;
  }
  h1.style.fontSize = Math.floor(best * 10) / 10 + 'px';
}

const at = (e: PointerEvent) => {
  const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-w]');
  return el ? +el.dataset.w! : -1;
};
let start = -1;
let end = -1;
const aim = () => {
  const [a, b] = start < end ? [start, end] : [end, start];
  spans().forEach((w, i) => w.classList.toggle('aim', start != end && i >= a && i <= b));
};
h1.addEventListener('pointerdown', (e) => {
  if (h1.isContentEditable || e.button) return;
  start = end = at(e);
});
addEventListener('pointermove', (e) => {
  if (start < 0) return;
  const i = at(e);
  if (i >= 0 && i != end) (end = i), aim();
});
addEventListener('pointerup', () => {
  if (start < 0) return;
  const [a, b] = [start, end];
  start = end = -1;
  aim();
  touch(a, b);
});
addEventListener('pointercancel', () => ((start = end = -1), aim()));

// Arrows walk the words, with Shift they take in more than one; Enter or Space marks.
let anchor = -1;
h1.addEventListener('keydown', (e) => {
  if (h1.isContentEditable) {
    if (e.key == 'Enter' || e.key == 'Escape') e.preventDefault(), finish();
    return;
  }
  const i = +((e.target as HTMLElement).dataset?.w ?? -1);
  if (i < 0) return;
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (step) {
    e.preventDefault();
    const all = spans();
    const to = Math.min(all.length - 1, Math.max(0, i + step));
    anchor = e.shiftKey ? (anchor < 0 ? i : anchor) : -1;
    all.forEach((w, k) => {
      w.tabIndex = k == to ? 0 : -1;
      w.classList.toggle('aim', anchor >= 0 && k >= Math.min(anchor, to) && k <= Math.max(anchor, to));
    });
    all[to].focus();
  } else if (e.key == 'Enter' || e.key == ' ') {
    e.preventDefault();
    touch(anchor < 0 ? i : anchor, i);
    anchor = -1;
    aim();
  }
});

// ── Changing the words ───────────────────────────────────────────────────────

let kept: { text: string; type: Kind }[] = [];
function edit() {
  if (h1.isContentEditable) return finish();
  kept = drawn.map((d) => ({ text: words.slice(d.from, d.to + 1).map(bare).join(' '), type: d.type }));
  drawn.slice().forEach((d) => lift(d));
  h1.classList.remove('as-set');
  h1.textContent = words.join(' ');
  h1.contentEditable = 'plaintext-only';
  if (!h1.isContentEditable) h1.contentEditable = 'true';
  h1.setAttribute('role', 'textbox');
  h1.setAttribute('aria-label', 'Your words');
  h1.spellcheck = false;
  $('edit').textContent = 'Done';
  $('hint').textContent = 'Type anything, then press Enter.';
  h1.focus();
  getSelection()?.selectAllChildren(h1);
}
function finish() {
  if (!h1.isContentEditable) return;
  const next = h1.textContent!.trim().split(/\s+/).filter(Boolean);
  words = next.length ? next : FIRST.split(' ');
  h1.removeAttribute('contenteditable');
  h1.removeAttribute('role');
  h1.removeAttribute('aria-label');
  $('edit').textContent = 'Change the words';
  $('hint').textContent = 'Pick a pen, click a word.';
  build();
  fit();
  const now = words.map(bare);
  let next2: Mark[] = kept.flatMap(({ text, type }) => {
    const t = text.split(' ');
    const from = now.findIndex((_, i) => t.every((w, k) => now[i + k] == w));
    return from < 0 ? [] : [{ from, to: from + t.length - 1, type }];
  });
  // New words: ink the longest one, so there is something to look at.
  if (!next2.length && kept.length) {
    const from = now.reduce((b, w, i) => (w.length > now[b].length ? i : b), 0);
    next2 = [{ from, to: from, type: kind }];
    mine = true;
  }
  drawAll(next2, 100);
}
h1.addEventListener('input', () => {
  if (h1.textContent!.length > 90) h1.textContent = h1.textContent!.slice(0, 90), getSelection()?.selectAllChildren(h1), getSelection()?.collapseToEnd();
  fit();
});
h1.addEventListener('blur', () => setTimeout(() => h1.isContentEditable && document.activeElement != h1 && finish()));
$('edit').addEventListener('pointerdown', (e) => e.preventDefault());
$('edit').addEventListener('click', edit);

// ── The desk ─────────────────────────────────────────────────────────────────

/** Radio buttons made of buttons: one tab stop, arrows move and choose. */
function radios(box: HTMLElement, pick: (value: string) => void) {
  box.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[role=radio]');
    if (b) pick(b.dataset.v!);
  });
  box.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const all = Array.from(box.querySelectorAll<HTMLElement>('[role=radio]'));
    const i = all.findIndex((b) => b.getAttribute('aria-checked') == 'true');
    const v = all[(i + step + all.length) % all.length].dataset.v!;
    pick(v);
    box.querySelector<HTMLElement>(`[data-v=${v}]`)?.focus();
  });
}
const check = (box: HTMLElement, v: string) =>
  box.querySelectorAll<HTMLElement>('[role=radio]').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.v == v));
    b.tabIndex = b.dataset.v == v ? 0 : -1;
  });
const radio = (v: string, inside: string, label = '') =>
  `<button type="button" role="radio" data-v="${v}" ${label && `aria-label="${label}" title="${label}"`}>${inside}</button>`;

/** The chosen kind of mark wears itself. */
let badge: { ink: Ink; raf: number } | undefined;
function setKind(k: Kind) {
  kind = k;
  const box = $('types');
  const list = pen == 'highlighter' ? ['highlight' as Kind, ...KINDS] : KINDS;
  if (box.children.length != list.length) box.innerHTML = list.map((t) => radio(t, `<span>${t}</span>`)).join('');
  check(box, k);
  if (badge) cancelAnimationFrame(badge.raf), badge.ink.remove();
  const el = box.querySelector<HTMLElement>(`[data-v=${k}] span`)!;
  const size = parseFloat(getComputedStyle(el).fontSize);
  badge = { ink: ink(el, k, size * 1.35), raf: 0 };
  run(badge, 0, 1, 380);
}

/** The pen in the hand: the same drawing, tilted, its point on the pointer. */
function cursor() {
  const [x, y] = PENS[pen].tip;
  const inner = ART[pen].replace(/^<svg[^>]*>|<\/svg>$/g, '');
  const s = 0.3;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><g transform="translate(6 6) rotate(-38) scale(${s}) translate(${-x} ${-y})">${inner}</g></svg>`;
  h1.style.cursor = h1.isContentEditable ? '' : `url("data:image/svg+xml,${encodeURIComponent(svg)}") 6 6, pointer`;
}

function setPen(next: Name) {
  if (next == pen && drawn.length) return;
  pen = next;
  root.dataset.pen = pen;
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', PENS[pen].ground);
  check($('tools'), pen);
  cursor();
  setKind(PENS[pen].suits);
  if (h1.isContentEditable) return;
  // Your own marks stay, gone over with the new pen.
  drawAll(
    mine ? drawn.map(({ from, to, type }) => ({ from, to, type: type == 'highlight' && pen != 'highlighter' ? 'underline' : type }) as Mark) : poster(),
    260,
  );
}

$('tools').innerHTML = (Object.keys(ART) as Name[]).map((n) => radio(n, ART[n], PENS[n].label)).join('');
radios($('tools'), (v) => setPen(v as Name));
radios($('types'), (v) => setKind(v as Kind));
$('clear').addEventListener('click', () => {
  drawn.slice().forEach((d) => lift(d, true));
  mine = true;
  last = undefined;
  code();
  $('say').textContent = 'All marks cleared';
});

async function copy(b: HTMLElement, text: string) {
  try {
    await navigator.clipboard.writeText(text);
    b.textContent = 'Copied';
  } catch {
    b.textContent = 'Press Ctrl+C';
    getSelection()?.selectAllChildren(b.previousElementSibling!);
  }
  setTimeout(() => (b.textContent = 'Copy'), 1500);
}
document.querySelectorAll<HTMLElement>('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(b, b.dataset.copy!)));
$('copy').addEventListener('click', () => copy($('copy'), $('code').textContent!));

// ── Begin ────────────────────────────────────────────────────────────────────

build();
check($('tools'), pen);
await Promise.all(['400 90px "Rozha One"', '600 20px "Familjen Grotesk Variable"'].map((f) => document.fonts.load(f)));
const asked = new URLSearchParams(location.search).get('pen') as Name | null;
if (asked && asked in ART) pen = asked;
root.dataset.pen = pen;
check($('tools'), pen);
cursor();
fit();
setKind(PENS[pen].suits);
drawAll(poster(), 250);

let wide = innerWidth;
let tall = innerHeight;
new ResizeObserver(() => {
  if (innerWidth == wide && innerHeight == tall) return;
  // A phone's keyboard changes only the height: leave the words be while they are typed.
  [wide, tall] = [innerWidth, innerHeight];
  fit();
  if (h1.isContentEditable) return;
  const ms = drawn.map(({ from, to, type, passes }) => ({ from, to, type, passes }));
  drawAll(ms);
  drawn.forEach((d) => (cancelAnimationFrame(d.raf), d.ink.seek(1)));
}).observe(stage);
