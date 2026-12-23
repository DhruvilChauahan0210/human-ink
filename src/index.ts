/**
 * human-ink: pen marks for web pages, drawn as the page scrolls.
 *
 *   import { circle, underline, arrow, note } from 'human-ink';
 *
 *   circle('#price');
 *   note('#price', 'no monthly fee', { side: 'right' });
 *
 * The scroll engine that moves the pen is svg-scroll-draw's; the pen, the
 * marks, the arrow and the handwritten note are here (./pen is the geometry).
 *
 * No DOM at import. On a server, or when the element is missing, every
 * function returns an `Ink` that does nothing.
 */
import { lay, reach as cover, TOOLS, type PenTool } from './tools';
import { drive, NOTHING, type DrawOptions, type Ink } from './drive';
import {
  flatten, type Point,
  arrowLines, letters, loopShape, markLines, outline, pen, random, split,
  type ArrowShape, type Box, type Line, type MarkShape, type MarkType, type Side, type Stroke,
} from './pen';

export { setInk, isInkOn, type DrawMode, type DrawOptions, type Ink } from './drive';
export type { ArrowShape, MarkType, Side } from './pen';
export type { PenTool } from './tools';

export type Target = string | Element | null | undefined;

export interface PenLook {
  /**
   * What the hand is holding: `ink` (default), `fountain`, `pencil`, `marker`, `brush` or `chalk`.
   * It sets the line, its texture, a colour and the handwriting of a note; each can still be given.
   */
  pen?: PenTool;
  /** Any CSS colour. Default `var(--ink, #e0321c)`; a highlight's is `var(--ink-highlight, #ffe14d)`. */
  color?: string;
  /** Ink width in pixels. Default: from the size of the text. */
  width?: number;
  /** How unsteady the hand is: 0 is a ruler, 1 a person, 3 a person on a bus. Default 1. */
  roughness?: number;
  /** The same seed always draws the same mark. Default: from the text, so a reload draws it the same. */
  seed?: number;
}

export interface MarkOptions extends PenLook, DrawOptions {
  /** Space between the text and the mark: one number, or `[top & bottom, sides]`. */
  padding?: number | [number, number];
  /** How many times the pen goes over it. Default 1. */
  passes?: number;
  /** For `bracket`: which sides. Default `['left', 'right']`. */
  brackets?: Side | Side[];
  /** Mark each line of wrapped text. Default true for lines (underline, highlight, strike-through). */
  multiline?: boolean;
}

export interface ArrowOptions extends PenLook, DrawOptions, ArrowShape {
  /** Put the arrow in this element. Default: the closest one holding both ends. */
  within?: Element;
}

export interface NoteOptions extends PenLook, DrawOptions, Pick<ArrowShape, 'bend' | 'loop' | 'gap' | 'head'> {
  /** Where the note goes. It moves to another side when there is no room. Default `'right'`. */
  side?: Side;
  /** Draw an arrow from the note to the target. Default true. */
  arrow?: boolean;
  /** Pixels between the note and the target. Default 64 (12 without an arrow). */
  distance?: number;
  /** Slide the note along the target's side, in pixels: down for left and right, right for top and bottom. */
  shift?: number;
  /** Degrees. Default: a few, from the seed. */
  tilt?: number;
  /** Text size in pixels. Default: 40% of the target's, between 26 and 44. */
  size?: number;
  /** Any font stack. Default `var(--ink-font, …)`, a handwriting face; see `human-ink/hand.css`. */
  font?: string;
  /** Wrap the note at this width in pixels. Default 220. `\n` always breaks a line. */
  maxWidth?: number;
  /** Hide the note from screen readers: only for one that says nothing new. Default false. */
  decorative?: boolean;
}

const NS = 'http://www.w3.org/2000/svg';
const RED = 'var(--ink, #e0321c)';
const FONT = 'var(--ink-font, "Human Ink Hand", "Segoe Print", "Bradley Hand", "Chalkboard SE", cursive)';

const toolOf = (p?: PenTool) => (p && p != 'ink' ? TOOLS[p] : undefined);
const handOf = (p?: PenTool) => (toolOf(p) ? `var(--ink-font, ${toolOf(p)!.font})` : FONT);
const toolColor = (p?: PenTool) => (toolOf(p) ? `var(--ink, ${toolOf(p)!.color})` : RED);

const find = (t: Target): HTMLElement | null =>
  typeof document == 'undefined' || !t ? null : ((typeof t == 'string' ? document.querySelector(t) : t) as HTMLElement | null);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 1;
}

function layer(z = ''): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'human-ink');
  svg.setAttribute('aria-hidden', 'true');
  // 100px wide, to measure the scale it is shown at (see origin()).
  svg.style.cssText = `position:absolute;top:0;left:0;margin:0;width:100px;height:100px;max-width:none;overflow:visible;pointer-events:none${z}`;
  return svg;
}

/** Strokes on an svg: `set` puts new ones there, `paint` draws them up to `p`. */
let filters = 0;
function sheet(svg: SVGSVGElement, o: PenLook, flat = false, blend = 'normal') {
  const tool = !flat && o.pen && o.pen != 'ink' ? TOOLS[o.pen] : undefined;
  const color = o.color ?? (flat ? 'var(--ink-highlight, #ffe14d)' : tool ? `var(--ink, ${tool.color})` : RED);
  const id = tool?.grain ? `human-ink-grain-${++filters}` : '';
  let strokes: Stroke[] = [];
  let paths: SVGPathElement[][] = [];
  /** A tool's strands are laid once; the pen uncovers them, by growing a clip along the line. */
  let clips: { path: SVGPathElement; group: Element; reach: Stroke; was: number }[] = [];
  const path = (more = '') => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('data-ink-stroke', '');
    p.style.cssText = `fill:${color};stroke:none;${more}`;
    return p;
  };
  return {
    /** The plain pen's width, as this tool's; and a line laid down with it. */
    line(points: Point[], width: number, rnd: () => number): Stroke {
      const roughness = o.roughness ?? 1;
      if (!tool) return pen(points, { width, roughness, flat }, rnd);
      const w = o.width ?? width * tool.width;
      const strands = lay(points, o.pen as Exclude<PenTool, 'ink'>, w, roughness, rnd);
      // What uncovers the strands stands for the stroke; the grain wants the pen's own width.
      return { ...cover(strands), strands, half: [w * 0.6] };
    },
    set(next: Stroke[]) {
      strokes = next;
      paths = next.map((s) => (s.strands ? s.strands.map((q) => path(`opacity:${q.opacity}`)) : [path(`mix-blend-mode:${blend}`)]));
      if (!tool) return svg.replaceChildren(...paths.flat());
      const defs = document.createElementNS(NS, 'defs');
      const w = Math.max(1, ...next.flatMap((s) => s.half)) * 2;
      if (tool.grain && next.length)
        defs.innerHTML = `<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">${tool.grain((o.seed ?? 3) % 97, w)}</filter>`;
      clips = [];
      const groups = next.map((q, i) => {
        const g = document.createElementNS(NS, 'g');
        if (tool.grain) g.setAttribute('filter', `url(#${id})`);
        if (tool.blend && blend == 'multiply') g.style.mixBlendMode = tool.blend;
        g.append(...paths[i]);
        const clip = document.createElementNS(NS, 'clipPath');
        clip.id = `human-ink-clip-${++filters}`;
        const shape = document.createElementNS(NS, 'path');
        clip.append(shape);
        defs.append(clip);
        clips.push({ path: shape, group: g, reach: { ...q, half: cover(q.strands!).half, strands: undefined }, was: 0 });
        return g;
      });
      svg.replaceChildren(defs, ...groups);
    },
    paint(p: number) {
      const drawn = split(strokes.map((s) => s.length), p, flat ? 30 : 14);
      strokes.forEach((s, i) => {
        if (!s.strands) return paths[i][0].setAttribute('d', outline(s, drawn[i]));
        const c = clips[i];
        const share = s.length ? Math.min(1, drawn[i] / s.length) : 0;
        if (share == c.was) return;
        if (!share || !c.was) paths[i].forEach((q, k) => q.setAttribute('d', share ? outline(s.strands![k]) : ''));
        if (share < 1) {
          c.path.setAttribute('d', outline(c.reach, c.reach.length * share));
          c.group.setAttribute('clip-path', `url(#${(c.path.parentNode as Element).id})`);
        } else c.group.removeAttribute('clip-path');
        c.was = share;
      });
    },
  };
}

/** Run `fn` when an element may have moved: sizes, text, window, fonts, transitions. At most once a frame. */
function follow(els: Element[], fn: () => void): () => void {
  let raf = 0;
  const later = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(fn);
  };
  const ro = typeof ResizeObserver == 'undefined' ? undefined : new ResizeObserver(later);
  const mo = typeof MutationObserver == 'undefined' ? undefined : new MutationObserver(later);
  // What stands beside an element, or beside what holds it, can move it.
  const seen = new Set<Element>([document.body]);
  for (const el of els) {
    for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
      Array.from(n.parentElement?.children ?? [n]).forEach((s) => seen.add(s));
    }
    // Text in the same block can change without any box changing size.
    mo?.observe(el.parentElement ?? el, { childList: true, characterData: true, subtree: true });
  }
  seen.forEach((n) => ro?.observe(n));
  const moves = ['transitionend', 'animationend', 'load', 'toggle'];
  addEventListener('resize', later, { passive: true });
  moves.forEach((e) => document.addEventListener(e, later, true));
  document.fonts?.addEventListener?.('loadingdone', later);
  return () => {
    ro?.disconnect();
    mo?.disconnect();
    cancelAnimationFrame(raf);
    removeEventListener('resize', later);
    moves.forEach((e) => document.removeEventListener(e, later, true));
    document.fonts?.removeEventListener?.('loadingdone', later);
  };
}

// ── Measuring ────────────────────────────────────────────────────────────────

/** Turns a rectangle on screen into the layer's own pixels, also inside something scaled. */
type Local = (q: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>) => Box;
function origin(svg: Element): Local {
  const o = svg.getBoundingClientRect();
  const k = o.width / 100 || 1;
  return (q) => ({ x: (q.left - o.left) / k, y: (q.top - o.top) / k, w: q.width / k, h: q.height / k });
}

const fontSize = (el: Element) => parseFloat(getComputedStyle(el).fontSize) || 16;

/** The lines an element's text is set in, as the reader sees them. */
/** A pen's own width beside type of this size: it keeps growing, slowly, for headlines a screen wide. */
const penWidth = (size: number) => (size > 120 ? 9 + (size - 120) * 0.04 : Math.max(2, Math.min(9, size * 0.075)));

const baselines = new Map<string, number>();
let pad: CanvasRenderingContext2D | null | undefined;

/** How far down its text box a font's baseline sits, 0 to 1. Four fifths, near enough, where it cannot be measured. */
function baseline(el: Element): number {
  const { fontStyle, fontWeight, fontFamily } = getComputedStyle(el);
  const font = `${fontStyle} ${fontWeight} 100px ${fontFamily}`;
  // A web font that is still loading measures as its fallback, so keep the answer only once fonts are in.
  const known = baselines.get(font);
  if (known) return known;
  let at = 0.8;
  try {
    pad ??= document.createElement('canvas').getContext('2d');
    if (pad) {
      pad.font = font;
      const m = pad.measureText('x');
      const share = m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
      if (share > 0.4 && share < 1) at = share;
    }
  } catch {
    // No canvas here: the usual share will do.
  }
  if (document.fonts?.status == 'loaded') baselines.set(font, at);
  return at;
}

function textLines(el: Element, local: Local): Line[] {
  const out: (Line & { y: number; h: number })[] = [];
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walk.nextNode()) {
    const n = walk.currentNode as Text;
    const by = n.parentElement!;
    if (!n.data.trim() || by.closest('.human-ink-note')) continue;
    range.selectNodeContents(n);
    const size = fontSize(by);
    const share = baseline(by);
    for (const rect of Array.from(range.getClientRects?.() ?? [])) {
      const q = local(rect);
      if (q.w < 0.5) continue;
      const base = q.y + q.h * share;
      const same = out.find((l) => Math.abs(l.base - base) < Math.max(size, l.size) * 0.5);
      if (!same) {
        out.push({ x: q.x, w: q.w, y: q.y, h: q.h, base, size });
        continue;
      }
      const right = Math.max(same.x + same.w, q.x + q.w);
      same.x = Math.min(same.x, q.x);
      same.w = right - same.x;
      if (size > same.size) Object.assign(same, { base, size });
    }
  }
  return out;
}

/** An element as a person sees it: its lines of text, and what they would draw round (the letters of plain text, the whole of anything with a shape). */
function look(el: Element, local: Local): { lines: Line[]; box: Box } {
  const whole = local(el.getBoundingClientRect());
  if (!whole.w && !whole.h) return { lines: [], box: whole };
  const found = textLines(el, local);
  if (!found.length) {
    return { lines: [{ x: whole.x, w: whole.w, base: whole.y + whole.h * 0.8, size: Math.min(fontSize(el), whole.h || 16) }], box: whole };
  }
  const cs = getComputedStyle(el);
  const px = (v: string) => parseFloat(v) || 0;
  const plain =
    px(cs.paddingLeft) + px(cs.paddingTop) + px(cs.borderLeftWidth) + px(cs.borderTopWidth) < 2 &&
    /^$|transparent|, 0\)$/.test(cs.backgroundColor) &&
    !el.querySelector('img,svg:not(.human-ink),video,canvas,input,button');
  return { lines: found, box: plain ? letters(found) : whole };
}

/** How far a circle or a box stands off its element, so an arrow stops outside it. */
const reach = new WeakMap<Element, [number, number]>();
function outside(el: Element, local: Local): Box {
  const { box: b } = look(el, local);
  const [v, h] = reach.get(el) ?? [0, 0];
  return b.w || b.h ? { x: b.x - h, y: b.y - v, w: b.w + 2 * h, h: b.h + 2 * v } : b;
}

const key = (bs: Box[]) => bs.map((q) => [q.x, q.y, q.w, q.h].map(Math.round)).join();

/** Our own nodes never go inside a drawing: the outermost one, or the element itself. */
function outer(el: Element): Element {
  let n = el;
  while (n.parentElement?.namespaceURI == NS) n = n.parentElement;
  return n;
}

/** No empty `style=""` left behind. */
const tidy = (el: Element) => void (el.getAttribute('style') === '' && el.removeAttribute('style'));

// ── Marks ────────────────────────────────────────────────────────────────────

/** Is there other text beside it on the line? */
function inText(el: Element): boolean {
  const inline = (n: Element) => /^inline/.test(getComputedStyle(n).display);
  const words = (dir: 'previousSibling' | 'nextSibling') => {
    let n = el[dir];
    while (n && (n.nodeType == 8 || !n.textContent!.trim() || (n as Element).classList?.contains('human-ink-note'))) n = n[dir];
    return !!n && (n.nodeType == 3 || inline(n as Element));
  };
  return inline(el) && (words('previousSibling') || words('nextSibling'));
}

/** Light text means a dark page, where a marker that multiplies would vanish. */
function lightText(el: Element): boolean {
  const c = getComputedStyle(el).color;
  const n = (c.match(/[\d.]+/g) || []).map(Number);
  if (/^ok/.test(c)) return n[0] > 0.7;
  if (/^l/.test(c)) return n[0] > 65;
  return /^rgb/.test(c) && n[0] * 0.3 + n[1] * 0.59 + n[2] * 0.11 > 160;
}

/** A highlight needs its text above it: `position` is borrowed, and given back after the last one. */
const lifted = new WeakMap<HTMLElement, { n: number; was: string }>();
function lift(el: HTMLElement): () => void {
  let l = lifted.get(el);
  if (!l) {
    if (!/^$|static/.test(getComputedStyle(el).position)) return () => {};
    lifted.set(el, (l = { n: 0, was: el.style.position }));
  }
  l.n++;
  el.style.position = 'relative';
  return () => {
    if (--l.n) return;
    lifted.delete(el);
    el.style.position = l.was;
  };
}

/** Mark an element: `mark('#price', 'circle')`. The functions below are this with the type filled in. */
export function mark(target: Target, type: MarkType, o: MarkOptions = {}): Ink {
  const el = find(target);
  if (!el?.parentElement) return NOTHING;
  const flat = type == 'highlight';
  const perLine = o.multiline ?? /^(underline|highlight|strike)/.test(type);
  const roughness = o.roughness ?? 1;
  const seed = o.seed ?? hash(type + el.textContent);

  const svg = layer();
  outer(el).insertAdjacentElement(flat ? 'beforebegin' : 'afterend', svg);
  const unlift = flat ? lift(el) : undefined;
  const ink = sheet(svg, o, flat, (flat || o.pen == 'marker') && !lightText(el) ? 'multiply' : undefined);

  let was = '';
  const place = (): boolean => {
    const { lines, box } = look(el, origin(svg));
    const now = key([box, ...lines.map((l) => ({ x: l.x, y: l.base, w: l.w, h: l.size }))]);
    if (now == was) return false;
    was = now;
    if (!lines.length) {
      ink.set([]);
      return true;
    }
    const size = Math.max(...lines.map((l) => l.size));
    const crowded = /circle|box|bracket/.test(type) && inText(el);
    const [v, h] =
      type == 'circle' ? (crowded ? [0.22, 0.3] : [0.28, 0.42])
      : type == 'box' ? [0.16, crowded ? 0.18 : 0.3]
      : type == 'bracket' ? [0.08, crowded ? 0.08 : 0.16]
      : [0, 0];
    // A fat pen stands farther off: half its line, and what its hairs and dust stray.
    const line = penWidth(size);
    const wide = o.width ?? line * (toolOf(o.pen)?.width ?? 1);
    const fat = toolOf(o.pen) && !flat && !/^(underline|strike)/.test(type) ? Math.max(0, wide - line) / 2 + wide * 0.22 + 1 : 0;
    // And underlines lower, by as much as it is thicker, and clear of the tails of g, j, p, q and y.
    const tails = /[gjpqyçşţ]/.test(el.textContent ?? '') ? size * 0.09 + wide * 0.5 + 1.5 : 0;
    const drop = toolOf(o.pen) && type == 'underline' ? Math.max(tails, Math.max(0, wide - line) / 2 + wide * 0.35) : 0;
    const pad: [number, number] = typeof o.padding == 'number' ? [o.padding, o.padding] : o.padding ?? [v * size + fat, h * size + fat];
    const shape: MarkShape = {
      pad, size, roughness,
      passes: Math.max(1, Math.round(o.passes ?? 1)),
      sides: ([] as Side[]).concat(o.brackets ?? ['left', 'right']),
      exact: o.padding != null,
      // A word space, and a little.
      room: crowded ? size * 0.36 : undefined,
    };
    if (type == 'circle') {
      const [rx, ry] = loopShape(box, pad, shape.room, shape.exact);
      reach.set(el, [ry - box.h / 2 + 2, rx - box.w / 2 + 2]);
    } else if (type == 'box') reach.set(el, [pad[0] + 2, pad[1] + 2]);
    const rnd = random(seed);
    const all = letters(lines);
    const parts: [Line, Box][] = perLine
      ? lines.map((l) => [l, letters([l])])
      : [[{ ...lines[lines.length - 1], x: all.x, w: all.w }, box]];
    ink.set(
      parts.flatMap(([l, b]) =>
        markLines(type, [{ ...l, base: l.base + drop }], b, shape, rnd).map((points) =>
          ink.line(points, o.pen && !flat ? penWidth(size) : o.width ?? (flat ? l.size * 0.86 : Math.min(7, Math.max(2, size * 0.075))), rnd),
        ),
      ),
    );
    return true;
  };
  place();
  const unfollow = follow([el], () => place() && d.repaint());
  const d = drive(el, o, ink.paint, () => {
    unfollow();
    svg.remove();
    if (type == 'circle' || type == 'box') reach.delete(el);
    unlift?.();
    tidy(el);
  });
  return d;
}

export const circle = (t: Target, o?: MarkOptions) => mark(t, 'circle', o);
export const underline = (t: Target, o?: MarkOptions) => mark(t, 'underline', o);
export const highlight = (t: Target, o?: MarkOptions) => mark(t, 'highlight', o);
export const box = (t: Target, o?: MarkOptions) => mark(t, 'box', o);
export const strike = (t: Target, o?: MarkOptions) => mark(t, 'strike', o);
export const cross = (t: Target, o?: MarkOptions) => mark(t, 'cross', o);
export const bracket = (t: Target, o?: MarkOptions) => mark(t, 'bracket', o);

// ── Arrow ────────────────────────────────────────────────────────────────────

/** The closest element that holds both. */
function around(a: Element, b: Element): Element {
  let n = outer(a).parentElement;
  while (n && !n.contains(b)) n = n.parentElement;
  return n && n !== document.documentElement ? n : document.body;
}

/** An arrow that knows its ends but not when to draw: shared by arrow() and note(). */
function shaft(from: Element, to: Element, svg: SVGSVGElement, o: ArrowOptions) {
  const ink = sheet(svg, o);
  const seed = o.seed ?? hash('arrow' + from.textContent + to.textContent);
  let was = '';
  return {
    paint: ink.paint,
    /** Measure again. True when the arrow changed. */
    place(): boolean {
      const local = origin(svg);
      const [a, b] = [outside(from, local), outside(to, local)];
      const now = key([a, b]);
      if (now == was) return false;
      was = now;
      // An end that is not displayed has no place to point at.
      if (!(a.w || a.h) || !(b.w || b.h)) {
        ink.set([]);
        return true;
      }
      const rnd = random(seed);
      ink.set(arrowLines(a, b, o, rnd).map((l) => ink.line(l, o.pen == 'ink' || !o.pen ? o.width ?? 2.6 : o.pen == 'fountain' || o.pen == 'pencil' ? 2.6 : 1.9, rnd)));
      return true;
    },
  };
}

/** Draw an arrow from one element to another. */
export function arrow(from: Target, to: Target, o: ArrowOptions = {}): Ink {
  const [a, b] = [find(from), find(to)];
  if (!a || !b || a === b) return NOTHING;
  const svg = layer(';z-index:1');
  (o.within ?? around(a, b)).append(svg);
  const s = shaft(a, b, svg, o);
  s.place();
  const unfollow = follow([a, b], () => s.place() && d.repaint());
  const d = drive(b, o, s.paint, () => {
    unfollow();
    svg.remove();
    tidy(b);
  });
  return d;
}

// ── Any line ─────────────────────────────────────────────────────────────────

export interface SketchOptions extends PenLook, DrawOptions {
  /** The box the path was drawn in. It is scaled to the element's width. Default: pixels from the element's corner. */
  viewBox?: [width: number, height: number];
}

/** Draw your own lines over an element: path data made of `M` and `C`, one per stroke, in the order the hand makes them. */
export function sketch(target: Target, strokes: string | string[], o: SketchOptions = {}): Ink {
  const el = find(target);
  if (!el) return NOTHING;
  const svg = layer();
  if (getComputedStyle(el).position == 'static') el.style.position = 'relative';
  el.append(svg);
  const ink = sheet(svg, o, false, o.pen == 'marker' && !lightText(el) ? 'multiply' : undefined);
  let was = '';
  const place = (): boolean => {
    const k = o.viewBox ? el.clientWidth / o.viewBox[0] : 1;
    if (String(k) == was) return false;
    was = String(k);
    const rnd = random(o.seed ?? 5);
    ink.set(([] as string[]).concat(strokes).map((d) => ink.line(flatten(d).map(([x, y]): Point => [x * k, y * k]), o.width ?? 4, rnd)));
    return true;
  };
  place();
  const unfollow = follow([el], () => place() && d.repaint());
  const d = drive(el, o, ink.paint, () => {
    unfollow();
    svg.remove();
  });
  return d;
}

// ── Handwriting ──────────────────────────────────────────────────────────────

/** Split an element's text into its lines, each uncovered in turn as if written; a line that wraps goes word by word. `\n` and `<br>` break a line. */
function script(el: HTMLElement) {
  const before = Array.from(el.childNodes);
  const text = before.map((n) => (n.nodeName == 'BR' ? '\n' : n.textContent)).join('').trim();
  const piece = (t: string) => {
    const s = document.createElement('span');
    s.textContent = t;
    s.style.cssText = 'display:inline-block;max-width:100%';
    return s;
  };
  const rows = text.split(/[ \t]*\n\s*/).map(piece);
  el.replaceChildren(...rows.flatMap((r, i) => (i ? [document.createElement('br'), '\n', r] : [r])));
  const range = document.createRange();
  const wraps = rows.map((r) => (range.selectNodeContents(r), (range.getClientRects?.().length ?? 1) > 1));
  const words = rows.flatMap((r, i) => {
    if (!wraps[i]) return [r];
    const ws = r.textContent!.split(/\s+/).map(piece);
    r.replaceWith(...ws.flatMap((w, j) => (j ? [' ', w] : [w])));
    return ws;
  });
  const lengths = words.map((s) => Math.max(1, s.textContent!.length));
  return {
    restore: () => el.replaceChildren(...before),
    paint(p: number) {
      const done = split(lengths, p, 0.7);
      words.forEach((s, i) => {
        const t = done[i] / lengths[i];
        // The edge leans like the writing does. Finished words carry no clip at all.
        const x = -6 + t * 118;
        s.style.clipPath = t >= 1 ? '' : t <= 0 ? 'inset(0 100% 0 0)' : `polygon(-6% -40%,${x + 6}% -40%,${x - 6}% 140%,-6% 140%)`;
      });
    },
  };
}

/** Write an element's own text by hand: for a note you have placed yourself. `\n` starts a new line. */
export function write(target: Target, o: Pick<NoteOptions, keyof PenLook | 'font' | 'size'> & DrawOptions = {}): Ink {
  const el = find(target);
  if (!el) return NOTHING;
  const before = el.getAttribute('style');
  el.style.whiteSpace = 'normal';
  el.style.fontFamily = o.font ?? handOf(o.pen);
  if (o.color) el.style.color = o.color;
  if (o.size) el.style.fontSize = o.size + 'px';
  const l = script(el);
  return drive(el, o, l.paint, () => {
    l.restore();
    if (before == null) el.removeAttribute('style');
    else el.setAttribute('style', before);
  });
}

const OTHER: Record<Side, Side[]> = {
  right: ['right', 'left', 'bottom', 'top'],
  left: ['left', 'right', 'bottom', 'top'],
  top: ['top', 'bottom', 'right', 'left'],
  bottom: ['bottom', 'top', 'right', 'left'],
};

/** Write a note beside an element, with an arrow to it. */
export function note(target: Target, text: string, o: NoteOptions = {}): Ink {
  const el = find(target);
  if (!el?.parentElement) return NOTHING;
  const seed = o.seed ?? hash(text);
  const rnd = random(seed);
  const n = document.createElement('span');
  n.className = 'human-ink-note';
  if (o.decorative) n.setAttribute('aria-hidden', 'true');
  else n.setAttribute('role', 'note');
  const tilt = o.tilt ?? -4 + rnd() * 5;
  const size = o.size ?? Math.min(44, Math.max(26, fontSize(el) * 0.4)) * (toolOf(o.pen)?.size ?? 1);
  n.style.cssText =
    `position:absolute;top:0;left:0;margin:0;width:max-content;max-width:${o.maxWidth ?? 220}px;pointer-events:none;white-space:normal;` +
    `font:400 ${size}px/1.05 sans-serif;letter-spacing:0;text-transform:none;text-align:left;color:${o.color ?? toolColor(o.pen)};z-index:1`;
  n.style.fontFamily = o.font ?? handOf(o.pen);
  n.textContent = text;
  // Beside the text, but not inside a heading, link or button: the note is not part of its name.
  let host = outer(el).parentElement!;
  for (let q; (q = host.closest('a,button,label,summary,h1,h2,h3,h4,h5,h6')?.parentElement); ) host = q;
  const svg = layer(';z-index:1');
  host.append(n, svg);
  const l = script(n);
  const withArrow = o.arrow ?? true;
  const s = withArrow ? shaft(n, el, svg, { gap: 7, ...o, seed: seed + 1 }) : undefined;

  const place = (): boolean => {
    const was = n.style.transform + n.style.visibility;
    const local = origin(svg);
    const t = outside(el, local);
    const there = !!(t.w || t.h);
    n.style.visibility = there ? '' : 'hidden';
    if (there) {
      const [w, h] = [n.offsetWidth, n.offsetHeight];
      const off = o.distance ?? (withArrow ? 64 : 12);
      const shift = o.shift ?? 0;
      const screen = local({ left: 0, top: -scrollY, width: document.documentElement.clientWidth, height: 0 });
      const spot = (side: Side): [number, number] =>
        side == 'right' ? [t.x + t.w + off, t.y + t.h / 2 - h / 2 + shift]
        : side == 'left' ? [t.x - off - w, t.y + t.h / 2 - h / 2 + shift]
        : side == 'top' ? [t.x + t.w / 2 - w / 2 + shift, t.y - off - h]
        : [t.x + t.w / 2 - w / 2 + shift, t.y + t.h + off];
      const fits = (side: Side) => {
        const [x, y] = spot(side);
        return side == 'bottom' || (side == 'top' ? y >= screen.y : x >= screen.x + 4 && x + w <= screen.x + screen.w - 4);
      };
      const side = OTHER[o.side ?? 'right'].find(fits)!;
      const [x, y] = spot(side);
      // Above or below, keep it on the screen sideways.
      const left = Math.max(screen.x + 8, Math.min(screen.x + screen.w - w - 8, x));
      n.dataset.side = side;
      n.style.transform = `translate(${Math.round(left)}px,${Math.round(y)}px) rotate(${tilt.toFixed(1)}deg)`;
    }
    const moved = s?.place();
    return !!moved || n.style.transform + n.style.visibility !== was;
  };
  place();

  const unfollow = follow([el, n], () => place() && d.repaint());
  // The words first, then the arrow, one hand doing both.
  const paint = (p: number) => {
    l.paint(withArrow ? Math.min(1, p / 0.62) : p);
    s?.paint(p >= 1 ? 1 : Math.max(0, (p - 0.62) / 0.38));
  };
  const d = drive(el, { duration: 1300, ...o }, paint, () => {
    unfollow();
    n.remove();
    svg.remove();
    tidy(el);
  });
  return d;
}

// ── Markup only ──────────────────────────────────────────────────────────────

const TYPES = ['circle', 'underline', 'highlight', 'box', 'bracket', 'strike', 'cross', 'strike-through', 'crossed-off'];
const inked = new WeakSet<Element>();

/**
 * Ink everything marked in the HTML, once:
 *
 *   <b data-ink="circle" data-ink-note="no monthly fee" data-ink-side="right">$12</b>
 */
export function inkAll(root: ParentNode | undefined = typeof document == 'undefined' ? undefined : document): Ink[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>('[data-ink],[data-ink-note]')).flatMap((el) => {
    if (inked.has(el)) return [];
    inked.add(el);
    const { ink: type, inkNote: text, inkSide: side, inkColor: color, inkSize, inkPen } = el.dataset;
    const pen = Object.keys(TOOLS).includes(inkPen!) ? (inkPen as PenTool) : undefined;
    const out: Ink[] = [];
    if (type && TYPES.includes(type)) out.push(mark(el, type as MarkType, { color, pen }));
    if (text) out.push(note(el, text, { side: side as Side | undefined, size: +(inkSize || 0) || undefined, pen, color: type == 'highlight' ? undefined : color }));
    return out;
  });
}
