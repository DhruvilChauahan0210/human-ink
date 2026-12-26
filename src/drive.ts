/*
 * What moves the pen: the scroll, or a short run of its own for a mark that is
 * already on screen when the page opens. One place also knows whether ink is
 * switched off, and whether the visitor asked for less motion.
 */
import { scrollProgress } from 'svg-scroll-draw/progress';

export type DrawMode = 'auto' | 'scroll' | 'view' | 'manual';

export interface DrawOptions {
  /**
   * `auto` (default): drawn by the scroll, or at once by itself when it is on the first screen.
   * `scroll`: always by the scroll. `view`: by itself when it comes into view. `manual`: by `seek()`.
   */
  draw?: DrawMode;
  /** Where scroll drawing starts: element edge, then viewport position. Default `'top 88%'`. */
  start?: string;
  /** Where it ends. Default `'top 55%'`. */
  end?: string;
  /** Stay drawn when the page scrolls back. Default true. */
  once?: boolean;
  /** Milliseconds, when it draws by itself. Default 900. */
  duration?: number;
  /** Milliseconds to wait before drawing by itself. Default 0. */
  delay?: number;
  /**
   * Called once, when it is first drawn to its end, whatever moves the pen: with scroll drawing that is when the
   * scroll first gets there, with less motion right away. Not when it is removed before that, and not again by `replay()`.
   * An element that is not displayed counts as drawn when its time comes. In React, a changed option makes a new mark, which calls it again.
   */
  onDone?: () => void;
}

export interface Ink {
  /** Draw to `p`, 0 to 1. Takes over from the scroll. */
  seek(p: number): void;
  /** Draw it again from the start, by itself. */
  replay(): void;
  hide(): void;
  show(): void;
  /** Take the ink off the page for good. */
  remove(): void;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const all = new Set<{ power(on: boolean, ms: number): void }>();
let inkOn = true;

/** For a server, or an element that is not there: does nothing. */
export const NOTHING: Ink = { seek() {}, replay() {}, hide() {}, show() {}, remove() {} };

/** Every mark on the page, off or on: a before and after switch. `ms` is how long the pen takes. */
export function setInk(on: boolean, ms = 450): void {
  inkOn = on;
  all.forEach((d) => d.power(on, ms));
}
export const isInkOn = () => inkOn;

export interface Driver extends Ink {
  /** Paint again where it is, after a layout change. */
  repaint(): void;
}

/** `paint(p)` draws the mark up to `p`; `watch` is the element whose place on screen counts. */
export function drive(watch: Element, o: DrawOptions, paint: (p: number) => void, cleanup: () => void): Driver {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  /** Where the scroll (or the run, or seek) has the pen; and how far the off switch lets it go. */
  const panel = scroller(watch);
  let p = 0;
  let power = inkOn ? 1 : 0;
  let shown = true;
  let printing = false;
  let gone = false;
  let done = false;
  const frames: Record<'run' | 'power', number> = { run: 0, power: 0 };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let scroll: { destroy(): void } | undefined;
  let io: IntersectionObserver | undefined;
  let ro: ResizeObserver | undefined;

  const repaint = () => {
    if (gone) return;
    const to = !shown ? 0 : printing || reduced?.matches ? +(power > 0 && (printing || o.draw != 'manual' || p > 0)) : Math.min(p, power);
    paint(to);
    if (to < 1 || printing || done) return;
    done = true;
    // Not inside this call: with less motion the caller does not have its `Ink` yet.
    queueMicrotask(() => gone || o.onDone?.());
  };
  const animate = (slot: 'run' | 'power', ms: number, step: (t: number) => void) => {
    cancelAnimationFrame(frames[slot]);
    if (reduced?.matches || ms <= 0) {
      step(1);
      return repaint();
    }
    let t0: number | undefined;
    const tick = (now: number) => {
      const t = clamp((now - (t0 ??= now)) / ms);
      step(ease(t));
      repaint();
      if (t < 1) frames[slot] = requestAnimationFrame(tick);
    };
    frames[slot] = requestAnimationFrame(tick);
  };
  const unscroll = () => {
    scroll?.destroy();
    ro?.disconnect();
    scroll = ro = undefined;
  };
  const stop = () => {
    unscroll();
    io?.disconnect();
    clearTimeout(timer);
    cancelAnimationFrame(frames.run);
    io = undefined;
  };
  const run = () => {
    if (gone) return;
    clearTimeout(timer);
    p = 0;
    repaint();
    timer = setTimeout(() => animate('run', o.duration ?? 900, (t) => (p = t)), reduced?.matches ? 0 : o.delay ?? 0);
  };

  const byScroll = () => {
    const once = o.once ?? true;
    let was = '';
    const aim = () => {
      const trigger = reachable(watch, o.start ?? 'top 88%', o.end ?? 'top 55%', panel);
      if (was == (was = trigger.start + trigger.end)) return;
      scroll?.destroy();
      scroll = scrollProgress(watch, {
        variable: '--ink-drawn',
        easedVariable: null,
        trigger,
        scrollContainer: panel,
        onProgress(raw) {
          p = once ? Math.max(p, raw) : raw;
          repaint();
          // Drawn for good: stop listening to the scroll.
          if (once && p >= 1) queueMicrotask(() => p >= 1 && unscroll());
        },
      });
    };
    aim();
    // A page that gets shorter or longer moves the point the scroll can reach.
    if (typeof ResizeObserver != 'undefined') (ro = new ResizeObserver(() => requestAnimationFrame(() => ro && aim()))).observe(document.body);
  };
  const byView = () => {
    if (typeof IntersectionObserver == 'undefined') return run();
    io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      io?.disconnect();
      run();
    }, { rootMargin: `0px 0px ${highest(watch, panel) > 88 ? 0 : -12}% 0px` });
    io.observe(watch);
  };

  const self: Driver = {
    repaint,
    seek(to) {
      stop();
      p = clamp(to);
      repaint();
    },
    replay() {
      stop();
      run();
    },
    hide() {
      shown = false;
      repaint();
    },
    show() {
      shown = true;
      repaint();
    },
    remove() {
      if (gone) return;
      gone = true;
      stop();
      cancelAnimationFrame(frames.power);
      reduced?.removeEventListener?.('change', repaint);
      removeEventListener('beforeprint', print);
      removeEventListener('afterprint', print);
      all.delete(switchable);
      cleanup();
    },
  };
  const switchable = {
    power(on: boolean, ms: number) {
      const from = power;
      animate('power', ms, (t) => (power = t < 1 ? from + (+on - from) * t : +on));
    },
  };
  all.add(switchable);
  reduced?.addEventListener?.('change', repaint);
  // On paper there is no scrolling: print it finished.
  const print = (e: Event) => {
    printing = e.type == 'beforeprint';
    repaint();
  };
  addEventListener('beforeprint', print);
  addEventListener('afterprint', print);

  let mode = o.draw ?? 'auto';
  // In a scrolling panel of a page that scrolls too, neither scroll alone says when it is seen.
  if (mode == 'auto' && panel && scrollable(document.documentElement)) mode = 'view';
  const onFirstScreen = () => {
    const top = watch.getBoundingClientRect().top;
    return panel
      ? top - panel.getBoundingClientRect().top + panel.scrollTop < panel.clientHeight * 0.88
      : top + scrollY < innerHeight * 0.88;
  };
  if (mode == 'scroll' || (mode == 'auto' && !onFirstScreen())) byScroll();
  else if (mode == 'view') byView();
  else if (mode == 'auto') run();
  repaint();
  return self;
}

const scrollable = (e: Element) => e.scrollHeight > e.clientHeight + 1;

/** The panel an element scrolls in, when that is not the page itself. */
function scroller(el: Element): Element | undefined {
  for (let n = el.parentElement; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
    if (/auto|scroll|overlay/.test(getComputedStyle(n).overflowY) && scrollable(n)) return n;
  }
}

const pageHeight = () => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0);

/** The highest the element's top ever gets as the page scrolls: 0 is the top of the screen, 100 its foot. */
function highest(el: Element, panel?: Element): number {
  const view = panel ? panel.clientHeight : innerHeight;
  if (!view) return 0;
  const top = el.getBoundingClientRect().top + (panel ? panel.scrollTop - panel.getBoundingClientRect().top : scrollY);
  return ((top - ((panel ? panel.scrollHeight : pageHeight()) - view)) / view) * 100;
}

/**
 * Near the foot of a page the scroll runs out before `end` comes. Then end
 * where the page does, and start before that, so no mark is left half drawn.
 */
export function reachable(el: Element, start: string, end: string, panel?: Element): { start: string; end: string } {
  const share = (s: string) => +(/^top (\d+(?:\.\d+)?)%$/.exec(s)?.[1] ?? NaN);
  const top = Math.round(highest(el, panel) + 4);
  if (!(top > share(end))) return { start, end };
  return { start: share(start) < top + 14 ? `top ${top + 14}%` : start, end: `top ${top}%` };
}
