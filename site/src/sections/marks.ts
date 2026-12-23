/*
 * An invitation with a customer's corrections: every mark of the library, each
 * where a careful reader would really use it. Press one and it is drawn again.
 */
import { arrow, box, bracket, circle, cross, highlight, note, strike, underline, write, type Ink } from 'human-ink';
import { $, $$, fonts, inkOn, still } from '../page';

const PEN = `{ pen: 'fountain' }`;
const CODE: Record<string, string> = {
  circle: `circle('.name', ${PEN})`,
  underline: `underline('.late', ${PEN})`,
  box: `box('.date', ${PEN})`,
  strike: `strike('.hour', ${PEN})`,
  write: `write('.new-hour', ${PEN})`,
  bracket: `bracket('.menu', ${PEN})`,
  arrow: `arrow('.fork', '.left', ${PEN})`,
  cross: `cross('.dress', ${PEN})`,
  highlight: `highlight('.reply')`,
  note: `note('.name', 'Marsh, with an s', ${PEN})`,
};
/** These work from the HTML alone. */
const ATTR = /circle|underline|box|strike|bracket|cross|highlight/;

const root = () => $('#marks');
let inks: Record<string, Ink[]> = {};

/** `--u`, in pixels: what every size in the piece is made of. */
const measure = () => {
  const portrait = matchMedia('(max-aspect-ratio: 1/1)').matches;
  const { offsetWidth } = $('.proof', root());
  return { portrait, u: offsetWidth / (portrait ? 350 : 1344) };
};

function choose(kind: string) {
  $('#marks-code').textContent = CODE[kind];
  const attr = $('#marks .attr');
  attr.hidden = !ATTR.test(kind);
  $('.kind', attr).textContent = `data-ink="${kind}"`;
  $('.pen', attr).hidden = kind == 'highlight';
}

function press(kind: string) {
  choose(kind);
  if (!still() && inkOn()) inks[kind].forEach((i) => i.replay());
}

function draw() {
  Object.values(inks).flat().forEach((i) => i.remove());
  const { u, portrait } = measure();
  const at = (kind: string) => $(`[data-mark="${kind}"]`, root());
  const pen = 'fountain' as const;
  // Side by side on one line, but a hand makes them one after the other.
  const first = { start: 'top 86%', end: 'top 66%' };
  const then = { start: 'top 66%', end: 'top 50%' };
  const name = at('circle');
  inks = {
    circle: [circle(name, { pen, ...first, padding: (portrait ? [14, 17] : [23, 34]).map((n) => n * u) as [number, number] })],
    note: [note(name, portrait ? 'Marsh, with an s' : 'Marsh,\nwith an s', { pen, ...then, size: (portrait ? 29 : 40) * u, side: portrait ? 'top' : 'left', distance: (portrait ? 46 : 64) * u, shift: portrait ? -4 * u : 0, gap: 5, tilt: -4, maxWidth: 400 * u })],
    underline: [underline(at('underline'), { pen })],
    box: [box(at('box'), { pen, ...first })],
    strike: [strike(at('strike'), { pen, start: 'top 72%', end: 'top 60%' })],
    write: [write($('span', at('write')), { pen, start: 'top 60%', end: 'top 48%' }), write($('.wear', root()), { pen, start: 'top 72%', end: 'top 55%' })],
    bracket: [bracket(at('bracket'), { pen })],
    arrow: [
      arrow(at('arrow'), $('.spot', root()), { pen, fromSide: 'top', toSide: 'top', bend: -0.05, end: 'top 62%' }),
      note(at('arrow'), 'fork on the left', { pen, arrow: false, start: 'top 62%', end: 'top 48%', size: (portrait ? 29 : 44) * u, side: portrait ? 'bottom' : 'right', distance: (portrait ? 34 : 60) * u, shift: (portrait ? -62 : -110) * u, tilt: -3, maxWidth: 400 * u }),
    ],
    cross: [cross(at('cross'), { pen })],
    highlight: [highlight(at('highlight'))],
  };
  // The notes can be pressed like the other marks: this one for itself, the fork's with its arrow.
  const [n, forks] = $$('.human-ink-note', root());
  forks.style.pointerEvents = 'auto';
  forks.dataset.mark = 'arrow';
  n.setAttribute('role', 'button');
  n.setAttribute('aria-label', 'Note, by the name: Marsh, with an s');
  n.tabIndex = 0;
  n.style.pointerEvents = 'auto';
  n.dataset.mark = 'note';
}

export async function init() {
  await fonts('66px "Newsreader Variable"', 'italic 300 258px "Newsreader Variable"', '44px "La Belle Aurore"');
  draw();
  const on = (type: string, fn: (kind: string, e: Event) => void) => root().addEventListener(type, (e) => {
    const kind = (e.target as Element).closest<HTMLElement>('[data-mark]')?.dataset.mark;
    if (kind) fn(kind, e);
  });
  on('click', press);
  on('focusin', choose);
  on('pointerover', (kind, e) => (e as PointerEvent).pointerType == 'mouse' && choose(kind));
  on('keydown', (kind, e) => {
    if (kind != 'note' || !['Enter', ' '].includes((e as KeyboardEvent).key)) return;
    e.preventDefault();
    press(kind);
  });
  // Sizes given to the pens are in pixels, so a new screen size means new marks.
  let was = JSON.stringify(measure());
  let timer = 0;
  addEventListener('resize', () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => was != (was = JSON.stringify(measure())) && draw(), 200);
  });
}
