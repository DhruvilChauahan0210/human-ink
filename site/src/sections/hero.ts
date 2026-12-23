import { arrow, circle, cross, highlight, strike, underline, write, type Ink } from 'human-ink';
import { lettering } from '../lettering';

export function init() {
  const hero = document.querySelector<HTMLElement>('.hero')!;
  const track = hero.querySelector<HTMLElement>('.hero-track')!;
  hero.classList.add('hero-ready');

  lettering(hero.querySelector('.hero-lettering')!, { duration: 1300 });

  // The first correction makes itself, so the idea lands before anyone scrolls.
  const [one, two] = hero.querySelectorAll('.mock-old');
  const width = parseFloat(getComputedStyle(one).fontSize) * 0.105;
  const first = [
    strike(one, { draw: 'manual', delay: 400, duration: 420, width }),
    strike(two, { draw: 'manual', delay: 850, duration: 320, width }),
    write('.mock-new', { draw: 'manual', delay: 1200, duration: 800 }),
  ];
  const seen = new IntersectionObserver((e) => {
    if (!e.some((x) => x.isIntersecting)) return;
    seen.disconnect();
    first.forEach((ink) => ink.replay());
  });
  seen.observe(two);

  // The rest follows the scroll, in the order a person would go down the page. Each: from, to, mark.
  const draw = 'manual';
  const steps: [number, number, Ink][] = [
    [0.03, 0.15, highlight('.mock-useful', { draw })],
    [0.18, 0.28, write('.mock-timed', { draw })],
    [0.28, 0.38, arrow('.mock-timed', '.mock-start', { draw, fromSide: 'left', toSide: 'bottom', bend: 0.03 })],
    [0.42, 0.46, underline('.mock-10x', { draw })],
    [0.46, 0.53, write('.mock-what', { draw })],
    [0.56, 0.66, cross('.mock-empty', { draw, width: 4, padding: -10, roughness: 1.8 })],
    [0.66, 0.73, write('.mock-nobody', { draw })],
    [0.76, 0.85, circle('.mock-12', { draw })],
    [0.85, 0.93, write('.mock-cancel', { draw })],
  ];

  // Side by side the whole section is pinned; stacked, only the mock is.
  const stacked = matchMedia('(max-width:1000px)');
  let was = -1;
  const paint = () => {
    const pinned = stacked.matches ? track : hero;
    const r = pinned.getBoundingClientRect();
    const bar = parseFloat(getComputedStyle(hero).getPropertyValue('--bar'));
    const p = Math.min(1, Math.max(0, (bar - r.top) / Math.max(1, r.height - innerHeight + bar)));
    if (p === was) return;
    was = p;
    for (const [from, to, ink] of steps) ink.seek((p - from) / (to - from));
  };
  addEventListener('scroll', paint, { passive: true });
  addEventListener('resize', paint, { passive: true });
  paint();
}
