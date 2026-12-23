/*
 * What the sections share: one ink switch, one copy button, one motion setting,
 * and the size helpers. Sections import from here and never from each other.
 */
import { setInk } from 'human-ink';

export const $ = <T extends Element = HTMLElement>(s: string, from: ParentNode = document) => from.querySelector<T>(s)!;
export const $$ = <T extends Element = HTMLElement>(s: string, from: ParentNode = document) => Array.from(from.querySelectorAll<T>(s));

const motion = matchMedia('(prefers-reduced-motion: reduce)');
export const still = () => motion.matches;

/** Fonts a section measures. Never holds the page up for more than 1.5 s. */
export const fonts = (...f: string[]) =>
  Promise.race([Promise.all(f.map((x) => document.fonts.load(x))), new Promise((r) => setTimeout(r, 1500))]);

/** Runs once, the first time `el` is at least `share` on screen (default a third). */
export function seen(el: Element, fn: () => void, share = 0.33) {
  const io = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    fn();
  }, { threshold: Math.min(share, (innerHeight * 0.6) / Math.max(1, (el as HTMLElement).offsetHeight || 1)) });
  io.observe(el);
}

/** For a screen reader: a short, polite sentence. */
export function say(text: string) {
  const p = $('#say');
  p.textContent = '';
  requestAnimationFrame(() => (p.textContent = text));
}

// ── The ink switch ───────────────────────────────────────────────────────────
let on = true;
const listeners = new Set<(on: boolean) => void>();
export const inkOn = () => on;
/** Called after every flip, with the new state. */
export const onInk = (fn: (on: boolean) => void) => void listeners.add(fn);
/** All the ink on the page, off or on. `ms` is how long the pens take. */
export function flip(to: boolean, ms = 450) {
  on = to;
  document.documentElement.toggleAttribute('data-ink-off', !to);
  setInk(to, still() ? 0 : ms);
  listeners.forEach((fn) => fn(to));
}

// ── Copy ─────────────────────────────────────────────────────────────────────
/** Any `<button data-copy="text">`, or `data-copy-from="#id"` for an element's text. */
export function copyButtons() {
  document.addEventListener('click', async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-copy],[data-copy-from]');
    if (!b) return;
    const text = b.dataset.copy ?? $(b.dataset.copyFrom!)?.textContent ?? '';
    const label = b.querySelector('[data-label]') ?? b;
    const was = (b.dataset.was ??= label.textContent!);
    try {
      await navigator.clipboard.writeText(text.trim());
      label.textContent = 'Copied';
      say('Copied');
    } catch {
      label.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => (label.textContent = was), 1600);
  });
}
