/** jsdom has no layout: give elements a place by hand. Everything else measures 0. */
import { vi } from 'vitest';

const places = new Map<Element, [x: number, y: number, w: number, h: number]>();
export const place = (el: Element, x: number, y: number, w: number, h: number) => places.set(el, [x, y, w, h]);
export const motion = { reduced: false };

export function page(html: string) {
  places.clear();
  document.body.innerHTML = html;
  return (s: string) => document.querySelector<HTMLElement>(s)!;
}

export function layout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const [x, y, w, h] = places.get(this) ?? [0, 0, 0, 0];
    return { x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, toJSON() {} };
  });
  Object.defineProperty(document.documentElement, 'clientWidth', { value: 1000, configurable: true });
  Object.defineProperty(document.documentElement, 'scrollHeight', { value: 5000, configurable: true });
  Object.assign(window, { innerHeight: 800, innerWidth: 1000 });
  // Nor a canvas: the baseline falls back to its usual share.
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  window.matchMedia = ((q: string) => ({ matches: motion.reduced && q.includes('reduce'), addEventListener() {}, removeEventListener() {} })) as never;
}

export const inks = () => Array.from(document.querySelectorAll('svg.human-ink'));
export const drawn = (root: ParentNode = document) => Array.from(root.querySelectorAll('svg.human-ink path')).filter((p) => p.getAttribute('d')).length;
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
