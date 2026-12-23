import { box, bracket, circle, cross, highlight, isInkOn, note, strike, underline, type Ink } from 'human-ink';

/** What each number of marks says about whoever made the page. */
const VERDICTS = [
  'Nobody was here.',
  'Somebody glanced at it.',
  'Somebody read it.',
  'Someone cares about this page.',
  'Someone had a second coffee.',
  'Someone has opinions.',
  'Someone has a free afternoon.',
  'Someone is shouting.',
  'Someone is arguing with a jumper.',
  'The page is losing.',
  'Please put the pen down.',
  'Who gave them another pen?',
  'Call someone.',
];

export function init() {
  const range = document.querySelector<HTMLInputElement>('#restraint-range')!;
  const slider = range.parentElement!;
  const count = document.querySelector('.restraint-count')!;
  const verdict = document.querySelector('.restraint-verdict')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const small = innerWidth < 640;
  const m = { draw: 'manual' } as const;
  // The joke notes are for the eye: the verdict says it all to a screen reader.
  const n = { ...m, decorative: true } as const;

  // In the order a hand would add them. Each step may be more than one stroke of the pen.
  const steps: Ink[][] = [
    [underline('#ri-moth', m)],
    [circle('#ri-price', m)],
    [note('.restraint-price', 'postage both ways', { ...n, side: 'right', distance: small ? 42 : 78, size: small ? 25 : 32, tilt: -3 })],
    [highlight('#ri-match', m)],
    [box('#ri-button', { ...m, padding: 9 })],
    [note('#ri-button', 'press this', { ...n, side: 'right', distance: small ? 50 : 90, shift: small ? 14 : 24, size: small ? 28 : 36, tilt: 4 })],
    [
      bracket('#ri-body', { ...m, padding: [6, 12], width: 4 }),
      note('#ri-moth', 'BOO!', { ...n, side: 'right', distance: small ? 18 : 60, shift: small ? -58 : -44, arrow: !small, size: small ? 40 : 64, tilt: -9 }),
    ],
    [strike('#ri-weeks', { ...m, passes: 2, width: 4 }), note('#ri-weeks', 'TWO if you beg', { ...n, side: 'bottom', distance: 26, shift: small ? 60 : 150, size: small ? 26 : 34, tilt: -5 })],
    [cross('#ri-nav', { ...m, width: 5, padding: 6 }), note('#ri-nav', 'nobody asked', { ...n, side: 'bottom', distance: small ? 12 : 30, shift: small ? -110 : -30, size: small ? 24 : 32, tilt: 6 })],
    [
      circle('#ri-shop', { ...m, passes: 3, roughness: 2, width: 4 }),
      note('#ri-shop', 'WHICH SON??', { ...n, side: small ? 'bottom' : 'right', distance: small ? 14 : 70, arrow: !small, size: small ? 28 : 38, tilt: -4 }),
    ],
    [
      circle('#ri-button', { ...m, passes: 4, roughness: 2.5, width: 5, padding: [24, 34] }),
      note('#ri-small', 'THE BUTTON!!!', { ...n, side: 'right', distance: small ? 4 : 50, shift: 6, arrow: false, size: small ? 38 : 68, tilt: -8, maxWidth: 420 }),
    ],
    [
      cross('.restraint-sheet h3', { ...m, width: small ? 8 : 13, roughness: 2.5 }),
      circle('#ri-body', { ...m, passes: 4, roughness: 2.5, width: 6, padding: [20, 26] }),
      note('#ri-body', 'WOOL!', { ...n, side: 'top', distance: small ? -96 : -130, arrow: false, size: small ? 100 : 190, tilt: -13, maxWidth: 700 }),
    ],
  ];

  const pens = steps.map((inks) => ({ inks, p: 0, to: -1, raf: 0 }));
  const go = (pen: (typeof pens)[number], to: number, wait: number) => {
    if (pen.to === to) return;
    pen.to = to;
    cancelAnimationFrame(pen.raf);
    const from = pen.p;
    // Rubbing out is quicker than drawing.
    const ms = reduced.matches ? 0 : to ? 420 : 160;
    const t0 = performance.now() + (reduced.matches ? 0 : wait);
    if (to) pen.inks.forEach((i) => i.show());
    const tick = (now: number) => {
      const t = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1;
      pen.p = from + (to - from) * (1 - (1 - t) ** 2);
      pen.inks.forEach((i) => i.seek(pen.p));
      if (t < 1) pen.raf = requestAnimationFrame(tick);
      // Hidden as well as at 0: with reduced motion a mark is only ever whole or hidden.
      else if (!to) pen.inks.forEach((i) => i.hide());
    };
    tick(performance.now());
  };

  let was = 0;
  const update = () => {
    const v = +range.value;
    slider.style.setProperty('--p', String(v / 12));
    pens.forEach((pen, i) => go(pen, i < v ? 1 : 0, i < v ? Math.max(0, i - was) * 70 : 0));
    was = v;
    const say = isInkOn() ? VERDICTS[v] : 'The ink is switched off, up in the corner.';
    count.textContent = String(v);
    verdict.textContent = say;
    range.setAttribute('aria-valuetext', `${v} ${v == 1 ? 'mark' : 'marks'}. ${say}`);
  };
  range.addEventListener('input', update);
  // After the switch's own listener has run.
  document.querySelector('#ink-switch')?.addEventListener('change', () => queueMicrotask(update));
  update();
}
