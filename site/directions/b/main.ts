import '@fontsource/caprasimo/latin-400.css';
import '@fontsource/anton/latin-400.css';
import '@fontsource/spline-sans-mono/latin-500.css';
import '@fontsource/la-belle-aurore/latin-400.css';
import '@fontsource/long-cang/latin-400.css';
import '@fontsource-variable/alegreya/wght.css';
import '@fontsource-variable/alegreya/wght-italic.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/hanken-grotesk';
import { arrow, circle, sketch, underline, write, type Ink, type PenTool } from 'human-ink';
import { word } from './word';

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;
const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));

// ── Drawings ─────────────────────────────────────────────────────────────────
$('#spokes').innerHTML = [43, 173].map((x) => Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2 + 0.1;
  return `<path d="M${x} 88L${(x + 41 * Math.cos(a)).toFixed(1)} ${(88 + 41 * Math.sin(a)).toFixed(1)}"/>`;
}).join('')).join('');

{
  // A section through the stair, going down to the garden: 226 wide, 190 tall.
  const [go, rise, n] = [13, 9.5, 12];
  const [x0, y0] = [44, 40];
  const steps = Array.from({ length: n }, () => `v${rise}h${go}`).join('');
  const end = [x0 + go * n, y0 + rise * n];
  const posts = Array.from({ length: n / 2 }, (_, i) => `M${x0 + go * (i * 2 + 0.5)} ${y0 + rise * (i * 2 + 1)}v-31`).join('');
  $('#stair').innerHTML = `<svg viewBox="0 0 226 190" aria-hidden="true">
    <defs><pattern id="earth" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V5" stroke-width="1.100"/></pattern></defs>
    <path d="M0 ${y0}H${x0}${steps}H226V${end[1] + 12}H${end[0] - 6}L${x0 - 4} ${y0 + 14}H0Z" fill="#22262a"/>
    <path d="M0 ${y0 + 14}H${x0 - 4}L${end[0] - 6} ${end[1] + 12}H226V190H0Z" fill="url(#earth)" stroke="none"/>
    <path d="${posts}" stroke-width=".8"/>
    <path d="M0 ${y0 - 31}H${x0}L${end[0]} ${end[1] - 31}H214" stroke-width="2"/>
  </svg>`;
}

// ── Type that fills its measure ──────────────────────────────────────────────
function fit() {
  for (const s of $$('.bill span')) {
    s.style.display = 'inline-block';
    s.style.fontSize = '100px';
    const size = (100 * s.parentElement!.clientWidth) / s.offsetWidth;
    s.style.display = '';
    s.style.fontSize = `${size}px`;
  }
}

// ── The line ─────────────────────────────────────────────────────────────────
interface Part { ink: Ink; from: number; to: number; at: number }
let parts: Part[] = [];
let marks: Ink[] = [];
let total = 1;

const PENS: Record<string, { width: number; color: string; seed: number }> = {
  chalk: { width: 29, color: '#f4f7ea', seed: 4 },
  fountain: { width: 38, color: '#1c35ae', seed: 4 },
  brush: { width: 44, color: '#3a0716', seed: 9 },
  pencil: { width: 23, color: '#1d2023', seed: 4 },
  marker: { width: 29, color: '#d4001a', seed: 4 },
};

function lines() {
  parts.forEach((p) => p.ink.remove());
  const stage = $('#stage');
  const [W, H] = [stage.clientWidth, stage.clientHeight];
  const tall = innerWidth <= innerHeight;
  const u = tall ? Math.min(innerWidth / 390, innerHeight / 720) : Math.min(innerWidth / 1440, innerHeight / 900);
  const w = word({ W, H, u, tall });
  total = w.length;
  const k = tall ? Math.min(u, H / 728) * 0.5 : u;
  parts = $$('.ink').map((el, i) => {
    const look = PENS[el.dataset.pen!];
    const reach = look.width * k * 11 + 60;
    const cut = w.cut(i, tall ? 0 : W * 0.05, reach, el.dataset.pen == 'brush' ? 40 * k : reach);
    // No tremor of the pen's own: each piece would shake differently, and they must meet at the borders.
    return { from: cut.from, to: cut.to, at: -1, ink: sketch(el, cut.d, { pen: el.dataset.pen as PenTool, color: look.color, seed: look.seed, width: look.width * k, roughness: 0, draw: 'manual' }) };
  });
}
function seek(p: number) {
  const s = p * total;
  for (const q of parts) {
    const t = Math.min(1, Math.max(0, (s - q.from) / (q.to - q.from)));
    if (t !== q.at) q.ink.seek((q.at = t));
  }
}

const wide = () => innerWidth > innerHeight;
function small() {
  marks.forEach((m) => m.remove());
  if (!wide()) return void (marks = []);
  const u = Math.min(innerWidth / 1440, innerHeight / 900);
  marks = [
    underline('#pie', { pen: 'chalk', color: '#ffc9b0', width: 5 * u, draw: 'manual' }),
    write('#addr', { pen: 'fountain', draw: 'manual' }),
    circle('#nine', { pen: 'brush', color: '#3a0716', width: 6 * u, draw: 'manual' }),
    write('#cat', { pen: 'pencil', color: '#1d2023', draw: 'manual' }),
    circle('#four', { pen: 'marker', color: '#d4001a', width: 5 * u, draw: 'manual' }),
  ];
}
const markTo = (t: number) => marks.forEach((m, i) => m.seek(Math.min(1, Math.max(0, (t - i * 0.1) / 0.5))));

await Promise.all(['100px Caprasimo', '100px Anton', '30px "La Belle Aurore"', '30px "Long Cang"', '20px "Alegreya Variable"', 'italic 300 100px "Newsreader Variable"', '20px "Newsreader Variable"', '20px "Familjen Grotesk Variable"', '900 90px "Archivo Variable"', '20px "Hanken Grotesk Variable"', '500 16px "Spline Sans Mono"'].map((f) => document.fonts.load(f)));
fit();
lines();
small();

let done = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finish = () => { done = true; seek(1); markTo(1); };
if (done) finish();
else {
  const [T, M] = [2150, 520];
  let t0 = 0;
  const ease = (t: number) => t + Math.sin(2 * Math.PI * t) * -0.07;
  const tick = (now: number) => {
    if (done) return;
    t0 ||= now;
    const t = now - t0 - 120;
    seek(ease(Math.min(1, Math.max(0, t / T))));
    if (t > T) markTo((t - T) / M);
    if (t > T + M) return finish();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

let wait = 0;
let was = `${innerWidth} ${innerHeight}`;
addEventListener('resize', () => {
  clearTimeout(wait);
  wait = window.setTimeout(() => {
    if (was == (was = `${innerWidth} ${innerHeight}`)) return;
    fit();
    lines();
    small();
    finish();
  }, 60);
});

// ── Copy ─────────────────────────────────────────────────────────────────────
const copy = $<HTMLButtonElement>('#copy');
let back = 0;
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText('npm i human-ink');
    copy.textContent = 'Copied';
    $('#said').textContent = 'Install command copied';
  } catch {
    getSelection()?.selectAllChildren($('.get code'));
    copy.textContent = 'Press Ctrl C';
  }
  clearTimeout(back);
  back = window.setTimeout(() => { copy.textContent = 'Copy'; $('#said').textContent = ''; }, 1600);
});
