'use client';
/**
 * human-ink/react
 *
 *   <Ink type="circle">$12</Ink>
 *   <Ink type="underline" note="really" side="right">once</Ink>
 *   <Arrow from={a} to={b} />
 *   <Write>back in five minutes</Write>
 *
 * The children are rendered by React as they are, on the server too; the ink
 * is added after mount and taken away on unmount.
 */
import { createElement, useEffect, useRef, type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import {
  arrow, mark, note as addNote, write,
  type ArrowOptions, type Ink as Handle, type MarkOptions, type MarkType, type NoteOptions,
} from './index';

export { setInk, isInkOn } from './index';
export type { ArrowOptions, MarkOptions, MarkType, NoteOptions } from './index';

/** Draw after mount; draw again when an option really changes, not on every render. */
function useInk(draw: () => (Handle | undefined)[], options: unknown): void {
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    const made = latest.current();
    return () => made.forEach((i) => i?.remove());
  }, [JSON.stringify(options)]);
}

type Html = Omit<HTMLAttributes<HTMLElement>, 'color' | 'children'>;

export interface InkProps extends MarkOptions, Html {
  /** The mark. Leave it out for a note alone. */
  type?: MarkType;
  /** A handwritten note beside it. */
  note?: string;
  side?: NoteOptions['side'];
  /** More for the note: `shift`, `distance`, `loop`, … */
  noteOptions?: NoteOptions;
  /** The element rendered around the children. Default `'span'`. */
  as?: string;
  children?: ReactNode;
}

/** A pen mark on its children, a note beside them, or both. */
export function Ink({
  type, note, side, noteOptions, as = 'span', children,
  color, width, roughness, seed, pen, padding, passes, brackets, multiline, draw, start, end, once, duration, delay,
  ...rest
}: InkProps) {
  const ref = useRef<HTMLElement>(null);
  const o: MarkOptions = { color, width, roughness, seed, pen, padding, passes, brackets, multiline, draw, start, end, once, duration, delay };
  const n: NoteOptions = { pen, color: type == 'highlight' ? undefined : color, draw, start, end, once, side, ...noteOptions };
  useInk(
    () => [type && mark(ref.current, type, o), note ? addNote(ref.current, note, n) : undefined].map((i) => i || undefined),
    [type, note, o, n],
  );
  return createElement(as, { ref, ...rest }, children);
}

export interface ArrowProps extends Omit<ArrowOptions, 'within'> {
  from: RefObject<Element | null>;
  to: RefObject<Element | null>;
}

/** An arrow between two refs. Renders nothing itself. */
export function Arrow({ from, to, ...o }: ArrowProps) {
  useInk(() => [arrow(from.current, to.current, o)], o);
  return null;
}

export interface WriteProps extends Html, Omit<NonNullable<Parameters<typeof write>[1]>, never> {
  /** Text only; a line break in it starts a new line. */
  children: string;
  as?: string;
}

/** Its own text, written by hand where it stands. */
export function Write({ children, as = 'span', color, width, roughness, seed, pen, font, size, draw, start, end, once, duration, delay, ...rest }: WriteProps) {
  const ref = useRef<HTMLElement>(null);
  const o = { pen, color, font, size, draw, start, end, once, duration, delay };
  useInk(() => [write(ref.current, o)], [children, o]);
  // The text is rewritten into lines after mount: a new key gives React a fresh element when it changes.
  return createElement(as, { key: children, ref, ...rest }, children);
}
